'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { Dialog, DialogHeader } from '@astryxdesign/core/Dialog';
import { Layout, LayoutContent } from '@astryxdesign/core/Layout';
import { Text } from '@astryxdesign/core/Text';
import { Avatar } from '@astryxdesign/core/Avatar';
import { Loading } from '@/components/Loading';

import { useBottomSheetDialog } from '@/hooks/useBottomSheetDialog';
import {
  takeChatTask, assignChatTask, completeChatTask, reopenChatTask, getChatMentionTargets,
} from '@/lib/apiService';
import {
  taskStripText, taskActions, orderAssignCandidates, type ChatTask, type AssignPerson, type TaskAction, type MentionTargets,
} from '@/lib/chatTask';
import { effectiveTeam } from '@/lib/memberTeam';

interface TaskMessage {
  id: number;
  chatRoomId: number;
  task?: ChatTask | null;
}

interface Props {
  message: TaskMessage;
  /** 내 말풍선(틸 바탕) 안인지 — 띠 색을 맞춘다 */
  isMine: boolean;
  /** 이 방의 참여자 — 전달 대상 */
  participants: AssignPerson[];
  myId: string;
  /** 서버가 돌려준 바뀐 메시지 — 부른 쪽이 메시지 목록에서 id로 갈아 끼운다 (TASK_UPDATED와 같은 처리) */
  onUpdated: (updated: never) => void;
  onError: (message: string) => void;
}

function formatClock(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

/**
 * 팀 호출(@요양팀)이 만든 업무 띠 — 말풍선 안쪽 폭에 맞춰 한 줄(좁으면 두 줄)로 그린다.
 *   OPEN      "요양팀 업무"            [내가 할게요] [전달]
 *   ASSIGNED  "담당 김OO"              [완료] [전달]
 *   DONE      "완료 · 김OO · 14:20"    [되돌리기]
 * 누르면 서버를 부르고, 돌아온 메시지로 바로 바꾼다. 같은 내용이 TASK_UPDATED로도 오므로 어느 쪽이 먼저여도 같다.
 */
export function ChatTaskStrip({ message, isMine, participants, myId, onUpdated, onError }: Props) {
  const task = message.task;
  const [busy, setBusy] = useState<TaskAction | null>(null);
  const [assignOpen, setAssignOpen] = useState(false);

  const run = useCallback(async (action: TaskAction, call: () => Promise<unknown>) => {
    if (busy) return;
    setBusy(action);
    try {
      const res = (await call()) as { message?: unknown } | undefined;
      const updated = (res && typeof res === 'object' && 'message' in res && res.message) ? res.message : res;
      if (updated && typeof updated === 'object') onUpdated(updated as never);
    } catch (e) {
      onError(e instanceof Error ? e.message : '업무를 바꾸지 못했어요');
    } finally {
      setBusy(null);
    }
  }, [busy, onUpdated, onError]);

  if (!task) return null;
  const actions = taskActions(task);
  const stop = (e: React.MouseEvent) => e.stopPropagation();

  return (
    <div className="carev-task-strip" data-status={task.status} data-mine={isMine} role="group" aria-label="팀 업무" onClick={stop}>
      <span className="carev-task-strip-label">{taskStripText(task, formatClock)}</span>
      {actions.includes('take') && (
        <button type="button" className="carev-task-btn" data-primary="true" disabled={!!busy}
          aria-label="이 업무 내가 할게요" onClick={() => run('take', () => takeChatTask(message.id))}>
          내가 할게요
        </button>
      )}
      {actions.includes('complete') && (
        <button type="button" className="carev-task-btn" data-primary="true" disabled={!!busy}
          aria-label="이 업무 완료로 표시" onClick={() => run('complete', () => completeChatTask(message.id))}>
          완료
        </button>
      )}
      {actions.includes('assign') && (
        <button type="button" className="carev-task-btn" disabled={!!busy}
          aria-label="이 업무를 다른 사람에게 전달" onClick={() => setAssignOpen(true)}>
          전달
        </button>
      )}
      {actions.includes('reopen') && (
        <button type="button" className="carev-task-btn" data-quiet="true" disabled={!!busy}
          aria-label="완료를 되돌리기" onClick={() => run('reopen', () => reopenChatTask(message.id))}>
          되돌리기
        </button>
      )}

      {assignOpen && (
        <AssignDialog
          roomId={message.chatRoomId}
          task={task}
          participants={participants}
          myId={myId}
          onClose={() => setAssignOpen(false)}
          onPick={(p) => {
            setAssignOpen(false);
            void run('assign', () => assignChatTask(message.id, p.userId, p.userName));
          }}
        />
      )}
    </div>
  );
}

function AssignDialog({
  roomId, task, participants, myId, onClose, onPick,
}: {
  roomId: number;
  task: ChatTask;
  participants: AssignPerson[];
  myId: string;
  onClose: () => void;
  onPick: (p: AssignPerson) => void;
}) {
  const sheetProps = useBottomSheetDialog();
  const [targets, setTargets] = useState<MentionTargets | null | undefined>(undefined);

  useEffect(() => {
    let alive = true;
    getChatMentionTargets(roomId)
      .then((t) => { if (alive) setTargets(t as MentionTargets); })
      .catch(() => { if (alive) setTargets(null); });
    return () => { alive = false; };
  }, [roomId]);

  const teamIds = useMemo(() => {
    const set = new Set<string>();
    const teams = new Set(task.teams ?? []);
    if (targets) {
      targets.teams.filter((t) => teams.has(t.name)).forEach((t) => t.members.forEach((m) => set.add(String(m.userId))));
    } else if (targets === null) {
      // 서버 목록을 못 받으면 직책으로 짐작한다
      participants.forEach((p) => {
        const t = effectiveTeam({ position: p.position }).name;
        if (t && teams.has(t)) set.add(p.userId);
      });
    }
    return set;
  }, [targets, task.teams, participants]);

  const ordered = useMemo(() => orderAssignCandidates(participants, teamIds, myId), [participants, teamIds, myId]);
  const teamLabel = (task.teams ?? []).join('·') || '팀';

  return (
    <Dialog isOpen onOpenChange={(o) => { if (!o) onClose(); }} purpose="form" width={380} {...sheetProps}>
      <Layout
        header={<DialogHeader title="업무 전달" onOpenChange={(o) => { if (!o) onClose(); }} />}
        content={
          <LayoutContent>
            {targets === undefined ? (
              <Loading size="inline" label="불러오는 중…" />
            ) : ordered.length === 0 ? (
              <Text type="supporting" color="secondary">전달할 수 있는 사람이 없어요</Text>
            ) : (
              <div role="list" style={{ display: 'flex', flexDirection: 'column', maxHeight: 360, overflowY: 'auto' }}>
                {ordered.map(({ person, inTeam }, i) => (
                  <div key={person.userId} role="listitem">
                    {(i === 0 && inTeam) && <div className="carev-mention-picker-head">{teamLabel}</div>}
                    {i > 0 && !inTeam && ordered[i - 1].inTeam && <div className="carev-mention-picker-head">그 밖의 참여자</div>}
                    <button type="button" className="carev-mention-picker-row" onClick={() => onPick(person)} aria-label={`${person.userName}에게 전달`}>
                      <Avatar name={person.userName} size="small" />
                      <Text type="body" weight="semibold">{person.userName}</Text>
                      {person.position && <Text type="supporting" color="secondary">{person.position}</Text>}
                    </button>
                  </div>
                ))}
              </div>
            )}
          </LayoutContent>
        }
      />
    </Dialog>
  );
}
