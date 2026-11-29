'use client';

import { useEffect, useState } from 'react';
import { Dialog, DialogHeader } from '@astryxdesign/core/Dialog';
import { Layout, LayoutContent, LayoutFooter } from '@astryxdesign/core/Layout';
import { VStack, HStack } from '@astryxdesign/core/Stack';
import { Text } from '@astryxdesign/core/Text';
import { Button } from '@astryxdesign/core/Button';
import { CheckboxInput } from '@astryxdesign/core/CheckboxInput';

import MemberAvatar from '@/components/MemberAvatar';
import { useBottomSheetDialog } from '@/hooks/useBottomSheetDialog';
import type { Team } from '@/lib/teams';

export interface TeamTarget {
  /** 직원(members) id */
  id: string;
  name: string;
  position?: string | null;
}

interface Props {
  target: TeamTarget | null;
  /** 기관의 모든 팀 */
  teams: Team[];
  isSaving: boolean;
  onClose: () => void;
  onSave: (target: TeamTarget, teamIds: number[]) => void;
}

/**
 * 한 사람의 팀 정하기 — 기관의 팀을 체크박스로 고른다(여러 팀 가능).
 * 팀 자체는 회원 관리 > 팀 탭에서 만든다. @팀 호출이 이 값으로 사람을 찾는다.
 */
export function MemberTeamDialog({ target, teams, isSaving, onClose, onSave }: Props) {
  const sheetProps = useBottomSheetDialog();
  const [picked, setPicked] = useState<Set<number>>(new Set());

  useEffect(() => {
    if (!target) return;
    const id = Number(target.id);
    setPicked(new Set(teams.filter((t) => t.members.some((m) => m.memberId === id)).map((t) => t.id)));
    // 열릴 때(대상이 바뀔 때)만 현재 값으로 채운다 — 저장 뒤 teams가 바뀌어도 고르던 값을 덮지 않는다
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [target]);

  if (!target) return null;

  const toggle = (id: number, on: boolean) => {
    setPicked((prev) => {
      const next = new Set(prev);
      if (on) next.add(id); else next.delete(id);
      return next;
    });
  };

  return (
    <Dialog isOpen onOpenChange={(o) => { if (!o) onClose(); }} purpose="form" width={420} {...sheetProps}>
      <Layout
        header={<DialogHeader title="팀 정하기" onOpenChange={(o) => { if (!o) onClose(); }} />}
        content={
          <LayoutContent>
            <VStack gap={3}>
              <HStack gap={2} vAlign="center">
                <MemberAvatar name={target.name} id={target.id} type="MEMBER" size={32} />
                <Text type="body" color="secondary">
                  <Text as="span" weight="bold" color="primary">{target.name}</Text>님{target.position ? ` · ${target.position}` : ''}
                </Text>
              </HStack>
              {teams.length === 0 ? (
                <Text type="supporting" color="secondary">
                  아직 팀이 없어요. 회원 관리의 ‘팀’ 탭에서 먼저 팀을 만들어 주세요.
                </Text>
              ) : (
                <VStack gap={2} role="group" aria-label="팀">
                  {teams.map((t) => (
                    <CheckboxInput
                      key={t.id}
                      label={t.name}
                      value={picked.has(t.id)}
                      onChange={(on: boolean) => toggle(t.id, on)}
                    />
                  ))}
                </VStack>
              )}
              <Text type="supporting" color="secondary">
                {picked.size > 0
                  ? '채팅에서 팀 이름으로 부르면 이 사람에게도 알림이 가요.'
                  : '팀이 없으면 @팀 호출을 받지 않아요.'}
              </Text>
            </VStack>
          </LayoutContent>
        }
        footer={
          <LayoutFooter hasDivider>
            <HStack gap={2} hAlign="end">
              <Button label="취소" variant="ghost" onClick={onClose} />
              <Button
                label="저장"
                variant="primary"
                isLoading={isSaving}
                isDisabled={isSaving || teams.length === 0}
                onClick={() => onSave(target, [...picked])}
              />
            </HStack>
          </LayoutFooter>
        }
      />
    </Dialog>
  );
}
