'use client';

import { useState } from 'react';
import { Card } from '@astryxdesign/core/Card';
import { VStack, HStack, StackItem } from '@astryxdesign/core/Stack';
import { Text } from '@astryxdesign/core/Text';
import { Button } from '@astryxdesign/core/Button';
import { Badge } from '@astryxdesign/core/Badge';
import { TextInput } from '@astryxdesign/core/TextInput';
import { EmptyState } from '@astryxdesign/core/EmptyState';
import { Icon } from '@astryxdesign/core/Icon';
import { FiPlus, FiChevronUp, FiChevronDown, FiUsers } from 'react-icons/fi';

import { ConfirmDialog } from '@/components/ConfirmDialog';
import MemberAvatar from '@/components/MemberAvatar';
import { OutlineDangerButton } from '@/components/ui/OutlineDangerButton';
import { TeamMembersDialog } from '@/components/members/TeamMembersDialog';
import {
  TEAM_DELETE_NOTE, TEAM_NAME_MAX, isDuplicateTeamName, moveTeamId, validateTeamName,
  type Team, type TeamPerson, type TeamsOverview,
} from '@/lib/teams';
import { createTeam, renameTeam, deleteTeam, setTeamMembers, reorderTeams } from '@/lib/apiService';

interface Props {
  data: TeamsOverview;
  /** 팀을 만들고·지우고·사람을 바꿀 수 있는지 (관리자 또는 회원관리 권한). 아니면 읽기만 */
  canManage: boolean;
  /** 서버에서 다시 받아 오기 */
  onReload: () => Promise<void>;
  onNotification: (message: string, type: 'success' | 'error' | 'info') => void;
  /** 팀이 없는 직원 칩을 누르면 — 한 사람의 팀 정하기 */
  onPickUnassigned: (p: TeamPerson) => void;
}

function PersonChip({ p, onClick }: { p: TeamPerson; onClick?: () => void }) {
  const body = (
    <>
      <MemberAvatar name={p.name} id={p.memberId} type="MEMBER" size="small" />
      <span className="carev-team-chip2-name">{p.name}</span>
      {p.position && <span className="carev-team-chip2-pos">{p.position}</span>}
    </>
  );
  return onClick ? (
    <button type="button" className="carev-team-chip2" data-action="true" onClick={onClick} aria-label={`${p.name} 팀 정하기`}>{body}</button>
  ) : (
    <span className="carev-team-chip2">{body}</span>
  );
}

/** 이름 입력 한 줄 — 새 팀·이름 바꾸기가 같이 쓴다. 규칙을 치는 즉시 보여 준다. */
function NameForm({
  initial, submitLabel, isBusy, existing, exceptId, onSubmit, onCancel,
}: {
  initial: string; submitLabel: string; isBusy: boolean; existing: Team[]; exceptId?: number;
  onSubmit: (name: string) => void; onCancel: () => void;
}) {
  const [value, setValue] = useState(initial);
  const [touched, setTouched] = useState(false);
  const rule = validateTeamName(value);
  const dup = !rule && isDuplicateTeamName(existing, value, exceptId);
  const error = rule ?? (dup ? '이미 있는 팀 이름이에요' : null);
  const shown = (touched || value.length > 0) ? error : null;
  const submit = () => { setTouched(true); if (!error) onSubmit(value.trim()); };
  return (
    <form onSubmit={(e) => { e.preventDefault(); submit(); }} style={{ width: '100%' }}>
      <HStack gap={2} vAlign="start" wrap="wrap">
        <StackItem size="fill">
          <TextInput
            label="팀 이름"
            isLabelHidden
            width="100%"
            value={value}
            onChange={(v) => { setValue(v); setTouched(true); }}
            placeholder={`팀 이름 (띄어쓰기 없이 ${TEAM_NAME_MAX}자까지)`}
            hasAutoFocus
            status={shown ? { type: 'error', message: shown } : undefined}
          />
        </StackItem>
        <Button label={submitLabel} variant="primary" type="submit" isLoading={isBusy} isDisabled={isBusy || !!error} />
        <Button label="취소" variant="ghost" onClick={onCancel} isDisabled={isBusy} />
      </HStack>
    </form>
  );
}

/**
 * 회원 관리 > 팀 — 팀마다 한 장: 이름·인원, 위·아래, 사람 넣기·빼기, 이름 바꾸기, 삭제, 그리고 사람 칩.
 * 맨 아래 '팀이 없는 직원' 칩을 누르면 그 사람의 팀 정하기가 열린다.
 */
export function TeamsPanel({ data, canManage, onReload, onNotification, onPickUnassigned }: Props) {
  const { teams, unassigned } = data;
  const [busy, setBusy] = useState(false);
  const [creating, setCreating] = useState(false);
  const [renamingId, setRenamingId] = useState<number | null>(null);
  const [membersTeam, setMembersTeam] = useState<Team | null>(null);
  const [deleting, setDeleting] = useState<Team | null>(null);

  const run = async (job: () => Promise<unknown>, okMessage: string | null, after?: () => void) => {
    setBusy(true);
    try {
      await job();
      await onReload();
      after?.();
      if (okMessage) onNotification(okMessage, 'success');
    } catch (e) {
      onNotification(e instanceof Error && e.message ? e.message : '팀을 바꾸지 못했어요', 'error');
    } finally {
      setBusy(false);
    }
  };

  return (
    <VStack gap={4}>
      <HStack gap={2} vAlign="center">
        <StackItem size="fill">
          <Text type="supporting" color="secondary">
            채팅에서 팀 이름으로 부르면(@요양팀) 팀에 든 사람에게 알림이 가고, 업무로 남아요.
          </Text>
        </StackItem>
        {canManage && !creating && (
          <Button label="새 팀" variant="primary" icon={<Icon icon={FiPlus} size="sm" />} onClick={() => { setCreating(true); setRenamingId(null); }} />
        )}
      </HStack>

      {creating && (
        <Card padding={4}>
          <NameForm
            initial="" submitLabel="만들기" isBusy={busy} existing={teams}
            onCancel={() => setCreating(false)}
            onSubmit={(name) => run(() => createTeam(name), `${name} 팀을 만들었어요`, () => setCreating(false))}
          />
        </Card>
      )}

      {teams.length === 0 && !creating ? (
        <EmptyState
          isCompact
          icon={<Icon icon={FiUsers} size="lg" />}
          title="아직 팀이 없어요"
          description={canManage ? '‘새 팀’으로 팀을 만들고 직원을 넣어 보세요.' : '관리자가 팀을 만들면 여기에 보여요.'}
        />
      ) : (
        teams.map((t) => (
          <Card key={t.id} padding={4}>
            <VStack gap={3}>
              {renamingId === t.id ? (
                <NameForm
                  initial={t.name} submitLabel="저장" isBusy={busy} existing={teams} exceptId={t.id}
                  onCancel={() => setRenamingId(null)}
                  onSubmit={(name) => run(() => renameTeam(t.id, name), `팀 이름을 ${name}(으)로 바꿨어요`, () => setRenamingId(null))}
                />
              ) : (
                <HStack gap={2} vAlign="center" wrap="wrap">
                  <StackItem size="fill">
                    <HStack gap={2} vAlign="center">
                      <Text type="large" weight="bold">{t.name}</Text>
                      <Badge variant="neutral" label={`${t.members.length}명`} />
                    </HStack>
                  </StackItem>
                  {canManage && (
                    <HStack gap={1} vAlign="center" wrap="wrap">
                      <Button label={`${t.name} 위로`} isIconOnly variant="ghost" size="sm" icon={<Icon icon={FiChevronUp} size="sm" />}
                        isDisabled={busy || moveTeamId(teams, t.id, -1) === null}
                        onClick={() => { const ids = moveTeamId(teams, t.id, -1); if (ids) void run(() => reorderTeams(ids), null); }} />
                      <Button label={`${t.name} 아래로`} isIconOnly variant="ghost" size="sm" icon={<Icon icon={FiChevronDown} size="sm" />}
                        isDisabled={busy || moveTeamId(teams, t.id, 1) === null}
                        onClick={() => { const ids = moveTeamId(teams, t.id, 1); if (ids) void run(() => reorderTeams(ids), null); }} />
                      <Button label="사람 넣기·빼기" variant="secondary" size="sm" isDisabled={busy} onClick={() => setMembersTeam(t)} />
                      <Button label="이름 바꾸기" variant="secondary" size="sm" isDisabled={busy} onClick={() => { setRenamingId(t.id); setCreating(false); }} />
                      <OutlineDangerButton label="삭제" size="sm" isDisabled={busy} onClick={() => setDeleting(t)} />
                    </HStack>
                  )}
                </HStack>
              )}
              {t.members.length === 0 ? (
                <Text type="supporting" color="disabled">아직 사람이 없어요</Text>
              ) : (
                <div className="carev-team-chips2">
                  {t.members.map((m) => <PersonChip key={m.memberId} p={m} />)}
                </div>
              )}
            </VStack>
          </Card>
        ))
      )}

      {unassigned.length > 0 && (
        <Card padding={4}>
          <VStack gap={3}>
            <HStack gap={2} vAlign="center">
              <Text type="large" weight="bold">팀이 없는 직원 {unassigned.length}명</Text>
            </HStack>
            <Text type="supporting" color="secondary">
              {canManage ? '이름을 누르면 팀을 정할 수 있어요. 팀이 없으면 @팀 호출을 받지 않아요.' : '팀이 없으면 @팀 호출을 받지 않아요.'}
            </Text>
            <div className="carev-team-chips2">
              {unassigned.map((p) => <PersonChip key={p.memberId} p={p} onClick={canManage ? () => onPickUnassigned(p) : undefined} />)}
            </div>
          </VStack>
        </Card>
      )}

      <TeamMembersDialog
        team={membersTeam}
        teams={teams}
        unassigned={unassigned}
        isSaving={busy}
        onClose={() => setMembersTeam(null)}
        onSave={(team, ids) => run(() => setTeamMembers(team.id, ids), `${team.name} 사람을 바꿨어요`, () => setMembersTeam(null))}
      />

      <ConfirmDialog
        isOpen={!!deleting}
        type="danger"
        title="팀 삭제"
        message={deleting ? `${deleting.name} 팀을 삭제할까요?\n${TEAM_DELETE_NOTE}` : ''}
        confirmText="삭제"
        onCancel={() => setDeleting(null)}
        onConfirm={() => {
          const t = deleting;
          setDeleting(null);
          if (t) void run(() => deleteTeam(t.id), `${t.name} 팀을 지웠어요`);
        }}
      />
    </VStack>
  );
}
