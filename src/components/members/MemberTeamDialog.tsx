'use client';

import { useEffect, useState } from 'react';
import { Dialog, DialogHeader } from '@astryxdesign/core/Dialog';
import { Layout, LayoutContent, LayoutFooter } from '@astryxdesign/core/Layout';
import { VStack, HStack } from '@astryxdesign/core/Stack';
import { Text } from '@astryxdesign/core/Text';
import { Button } from '@astryxdesign/core/Button';
import { TextInput } from '@astryxdesign/core/TextInput';

import { useBottomSheetDialog } from '@/hooks/useBottomSheetDialog';
import { TEAM_PRESETS, effectiveTeam, teamFromPosition, departmentPayload } from '@/lib/memberTeam';

export interface TeamTarget {
  id: string;
  name: string;
  position?: string | null;
  /** 지금 직접 지정된 팀 (없으면 직책 기준) */
  department?: string | null;
}

interface Props {
  target: TeamTarget | null;
  isSaving: boolean;
  onClose: () => void;
  /** department: 빈 문자열이면 직책 기준(자동) */
  onSave: (target: TeamTarget, department: string) => void;
}

const AUTO = '__auto__';

/**
 * 직원 팀 정하기 — 사무팀·간호팀·요양팀·지원팀 중에서 고르거나 직접 적는다.
 * '직책 기준(자동)'은 직접 지정을 지우고 직책에서 팀을 따라가게 한다. @팀 호출이 이 값으로 사람을 찾는다.
 */
export function MemberTeamDialog({ target, isSaving, onClose, onSave }: Props) {
  const sheetProps = useBottomSheetDialog();
  // 선택: 프리셋 이름 | AUTO | 'custom'
  const [choice, setChoice] = useState<string>(AUTO);
  const [custom, setCustom] = useState('');

  useEffect(() => {
    if (!target) return;
    const dept = (target.department ?? '').trim();
    if (!dept) { setChoice(AUTO); setCustom(''); }
    else if ((TEAM_PRESETS as readonly string[]).includes(dept)) { setChoice(dept); setCustom(''); }
    else { setChoice('custom'); setCustom(dept); }
  }, [target]);

  if (!target) return null;

  const auto = teamFromPosition(target.position);
  const value = choice === AUTO ? '' : choice === 'custom' ? custom : choice;
  const customEmpty = choice === 'custom' && !custom.trim();
  const preview = choice === AUTO
    ? effectiveTeam({ position: target.position })
    : { name: departmentPayload(value) || null, derived: false };

  const chip = (key: string, label: string, hint?: string) => (
    <button
      key={key}
      type="button"
      role="radio"
      aria-checked={choice === key}
      onClick={() => setChoice(key)}
      className="carev-team-chip"
      data-selected={choice === key}
    >
      <span>{label}</span>
      {hint && <span className="carev-team-chip-hint">{hint}</span>}
    </button>
  );

  return (
    <Dialog isOpen onOpenChange={(o) => { if (!o) onClose(); }} purpose="form" width={440} {...sheetProps}>
      <Layout
        header={<DialogHeader title="팀 정하기" onOpenChange={(o) => { if (!o) onClose(); }} />}
        content={
          <LayoutContent>
            <VStack gap={3}>
              <Text type="body" color="secondary">
                <Text as="span" weight="bold" color="primary">{target.name}</Text>님{target.position ? ` · ${target.position}` : ''}
              </Text>
              <div role="radiogroup" aria-label="팀" className="carev-team-chips">
                {chip(AUTO, '직책 기준(자동)', auto ? `지금은 ${auto}` : '직책에 맞는 팀이 없어요')}
                {TEAM_PRESETS.map((t) => chip(t, t))}
                {chip('custom', '직접 입력')}
              </div>
              {choice === 'custom' && (
                <TextInput label="팀 이름" value={custom} onChange={setCustom} placeholder="예: 방문팀" hasAutoFocus />
              )}
              <Text type="supporting" color="secondary">
                {preview.name
                  ? `채팅에서 @${preview.name} 으로 부르면 이 팀 사람들에게 알림이 가요.`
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
                isDisabled={customEmpty || isSaving}
                onClick={() => onSave(target, departmentPayload(value))}
              />
            </HStack>
          </LayoutFooter>
        }
      />
    </Dialog>
  );
}
