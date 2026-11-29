'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { Dialog, DialogHeader } from '@astryxdesign/core/Dialog';
import { Layout, LayoutContent } from '@astryxdesign/core/Layout';
import { Text } from '@astryxdesign/core/Text';
import { Avatar } from '@astryxdesign/core/Avatar';
import { Loading } from '@/components/Loading';

import { useBottomSheetDialog } from '@/hooks/useBottomSheetDialog';
import {
  takeChatTask, assignChatTask, completeChatTask, reopenChatTask, dismissChatTask, getChatMentionTargets,
} from '@/lib/apiService';
import {
  taskStripText, taskActions, orderAssignCandidates, myTeamNames, taskErrorText, type ChatTask, type AssignPerson, type TaskAction, type MentionTargets,
} from '@/lib/chatTask';
import { isAdminSession } from '@/lib/chatIdentity';

interface TaskMessage {
  id: number;
  chatRoomId: number;
  /** 메시지를 보낸 사람 = 업무를 요청한 사람 */
  senderId?: string;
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

// 방마다 한 번만 받아 둔다 — 말풍선마다 호출 후보를 부르면 안 된다
const TARGETS_TTL_MS = 60_000;
const targetsCache = new Map<number, { at: number; promise: Promise<MentionTargets | null> }>();
function loadTargets(roomId: number): Promise<MentionTargets | null> {
  const hit = targetsCache.get(roomId);
  if (hit && Date.now() - hit.at < TARGETS_TTL_MS) return hit.promise;
  const promise = getChatMentionTargets(roomId).then((t) => t as MentionTargets).catch(() => null);
  targetsCache.set(roomId, { at: Date.now(), promise });
  return promise;
}

/** 내가 든 팀들 — 열린 업무를 끝낼 수 있는지(B1)를 정하는 데만 쓴다. 필요 없으면 부르지 않는다. */
function useMyTeams(roomId: number, enabled: boolean, myId: string): string[] {
  const [teams, setTeams] = useState<string[]>([]);
  useEffect(() => {
    if (!enabled || !myId) return;
    let alive = true;
    loadTargets(roomId).then((t) => { if (alive) setTeams(myTeamNames(t, myId)); });
    return () => { alive = false; };
  }, [roomId, enabled, myId]);
  return teams;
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
  const [confirmDismiss, setConfirmDismiss] = useState(false);
  const isAdmin = isAdminSession();
  const isRequester = !!myId && String(message.senderId ?? '') === myId;
  // 팀 사람인지는 관리자·요청한 사람이 아닐 때, 열린 업무에서만 필요하다
  const myTeams = useMyTeams(message.chatRoomId, task?.status === 'OPEN' && !isAdmin && !isRequester, myId);

  const run = useCallback(async (action: TaskAction, call: () => Promise<unknown>) => {
    if (busy) return;
    setBusy(action);
    try {
      const res = (await call()) as { message?: unknown } | undefined;
      const updated = (res && typeof res === 'object' && 'message' in res && res.message) ? res.message : res;
      if (updated && typeof updated === 'object') onUpdated(updated as never);
    } catch (e) {
      onError(taskErrorText(e));
    } finally {
      setBusy(null);
    }
  }, [busy, onUpdated, onError]);

  // 업무 아님으로 뺀 것은 띠를 그리지 않는다 (메시지는 그대로)
  if (!task || task.status === 'DISMISSED') return null;
  const actions = taskActions(task, { myId, isAdmin, requesterId: message.senderId, myTeams });
  // 누를 수 있는 게 없어도 상태 글은 보인다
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
        <button type="button" className="carev-task-btn" data-primary={task.status === 'ASSIGNED' ? 'true' : undefined} disabled={!!busy}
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
      {actions.includes('dismiss') && !confirmDismiss && (
        <button type="button" className="carev-task-btn" data-quiet="true" disabled={!!busy}
          aria-label="이 메시지는 업무가 아니에요" onClick={() => setConfirmDismiss(true)}>
          업무 아님
        </button>
      )}
      {actions.includes('dismiss') && confirmDismiss && (
        <span className="carev-task-confirm" role="group" aria-label="업무 아님 확인">
          <span>업무에서 뺄까요?</span>
          <button type="button" className="carev-task-btn" data-primary="true" disabled={!!busy}
            onClick={() => { setConfirmDismiss(false); void run('dismiss', () => dismissChatTask(message.id)); }}>
            빼기
          </button>
          <button type="button" className="carev-task-btn" data-quiet="true" disabled={!!busy} onClick={() => setConfirmDismiss(false)}>
            취소
          </button>
        </span>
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
    }
    // 서버 목록을 못 받으면 팀을 짐작하지 않고 참여자를 이름순으로만 보여 준다
    return set;
  }, [targets, task.teams]);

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
