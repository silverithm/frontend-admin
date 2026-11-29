'use client';

import { useEffect, useMemo, useState } from 'react';
import { Dialog, DialogHeader } from '@astryxdesign/core/Dialog';
import { Layout, LayoutContent, LayoutFooter } from '@astryxdesign/core/Layout';
import { VStack, HStack } from '@astryxdesign/core/Stack';
import { Text } from '@astryxdesign/core/Text';
import { Button } from '@astryxdesign/core/Button';
import { TextInput } from '@astryxdesign/core/TextInput';
import { CheckboxInput } from '@astryxdesign/core/CheckboxInput';
import { FiSearch } from 'react-icons/fi';

import MemberAvatar from '@/components/MemberAvatar';
import { useBottomSheetDialog } from '@/hooks/useBottomSheetDialog';
import { buildPickerRows, type Team, type TeamPerson } from '@/lib/teams';

interface Props {
  /** 사람을 넣고 뺄 팀 (null이면 닫힘) */
  team: Team | null;
  teams: Team[];
  unassigned: TeamPerson[];
  isSaving: boolean;
  onClose: () => void;
  onSave: (team: Team, memberIds: number[]) => void;
}

/** 팀에 사람 넣기·빼기 — 이름·직책 검색 + 체크박스. 각자 속한 다른 팀은 회색으로 옆에 보인다. */
export function TeamMembersDialog({ team, teams, unassigned, isSaving, onClose, onSave }: Props) {
  const sheetProps = useBottomSheetDialog();
  const [query, setQuery] = useState('');
  const [picked, setPicked] = useState<Set<number>>(new Set());

  useEffect(() => {
    if (!team) return;
    setQuery('');
    setPicked(new Set(team.members.map((m) => m.memberId)));
    // 열릴 때(팀이 바뀔 때)만 현재 값으로 채운다
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [team?.id]);

  const rows = useMemo(
    () => buildPickerRows(teams, unassigned, team?.id ?? null, query),
    [teams, unassigned, team?.id, query],
  );

  if (!team) return null;

  const toggle = (id: number, on: boolean) => {
    setPicked((prev) => {
      const next = new Set(prev);
      if (on) next.add(id); else next.delete(id);
      return next;
    });
  };

  return (
    <Dialog isOpen onOpenChange={(o) => { if (!o) onClose(); }} purpose="form" width={440} {...sheetProps}>
      <Layout
        header={<DialogHeader title={`${team.name} 사람 넣기·빼기`} onOpenChange={(o) => { if (!o) onClose(); }} />}
        content={
          <LayoutContent>
            <VStack gap={3}>
              <TextInput
                label="직원 검색"
                isLabelHidden
                width="100%"
                placeholder="이름이나 직책으로 찾기"
                value={query}
                onChange={setQuery}
                startIcon={FiSearch}
                hasClear
              />
              {rows.length === 0 ? (
                <Text type="supporting" color="secondary">
                  {query.trim() ? '찾는 직원이 없어요' : '넣을 수 있는 직원이 없어요'}
                </Text>
              ) : (
                <div role="group" aria-label="직원" className="carev-team-picker">
                  {rows.map(({ person, otherTeams }) => (
                    <label key={person.memberId} className="carev-team-picker-row">
                      <CheckboxInput
                        label={`${person.name} 선택`}
                        isLabelHidden
                        value={picked.has(person.memberId)}
                        onChange={(on: boolean) => toggle(person.memberId, on)}
                      />
                      <MemberAvatar name={person.name} id={person.memberId} type="MEMBER" size="small" />
                      <Text type="body" weight="semibold">{person.name}</Text>
                      {person.position && <Text type="supporting" color="secondary">{person.position}</Text>}
                      {otherTeams.length > 0 && (
                        <Text type="supporting" color="disabled" style={{ marginLeft: 'auto' }}>
                          {otherTeams.join(' · ')}
                        </Text>
                      )}
                    </label>
                  ))}
                </div>
              )}
            </VStack>
          </LayoutContent>
        }
        footer={
          <LayoutFooter hasDivider>
            <HStack gap={2} hAlign="end" vAlign="center">
              <Text type="supporting" color="secondary" style={{ marginRight: 'auto' }}>{picked.size}명 선택</Text>
              <Button label="취소" variant="ghost" onClick={onClose} />
              <Button label="저장" variant="primary" isLoading={isSaving} isDisabled={isSaving} onClick={() => onSave(team, [...picked])} />
            </HStack>
          </LayoutFooter>
        }
      />
    </Dialog>
  );
}
