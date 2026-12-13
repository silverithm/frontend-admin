'use client';

import { useEffect, useMemo, useState } from 'react';
import { Dialog, DialogHeader } from '@astryxdesign/core/Dialog';
import { Layout, LayoutContent, LayoutFooter } from '@astryxdesign/core/Layout';
import { VStack, HStack } from '@astryxdesign/core/Stack';
import { Banner } from '@astryxdesign/core/Banner';
import { Button } from '@astryxdesign/core/Button';
import { Selector } from '@astryxdesign/core/Selector';
import { TextInput } from '@astryxdesign/core/TextInput';
import { DateInput } from '@astryxdesign/core/DateInput';
import type { ISODateString } from '@astryxdesign/core/Calendar';
import { Text } from '@astryxdesign/core/Text';
import { createApprovalDelegation, getActiveApprovalTemplates, getApprovalRequesterId, getApproverCandidates } from '@/lib/apiService';
import {
  MAX_REASON_LENGTH,
  delegationRange,
  splitKey,
  validateDelegation,
  type DelegationFormValue,
} from '@/lib/approvalDelegationForm';
import { resetReceivedDelegationsCache } from '@/lib/useReceivedDelegations';
import type { ApproverCandidate } from '@/types/approval';

interface DelegationDialogProps {
  /** ALL = 부재 중 대결(기간 동안 모든 결재), TEMPLATE = 양식별 위임전결 */
  scope: 'ALL' | 'TEMPLATE';
  /** 관리자는 다른 사람 대신 위임을 만들 수 있다 */
  isAdmin: boolean;
  onClose: () => void;
  onCreated: () => void;
}

const todayText = () => {
  const d = new Date();
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
};

const keyOf = (candidate: ApproverCandidate) => `${candidate.approverType}:${candidate.approverId}`;

/** 내 결재자 id(`admin_3` / `7`)를 선택기 값(`ADMIN:3` / `MEMBER:7`)으로 */
function selfKey(): string {
  const id = getApprovalRequesterId();
  return id.startsWith('admin_') ? `ADMIN:${id.slice('admin_'.length)}` : `MEMBER:${id}`;
}

export default function DelegationDialog({ scope, isAdmin, onClose, onCreated }: DelegationDialogProps) {
  const [form, setForm] = useState<DelegationFormValue>({
    scope, toKey: '', startDate: todayText(), endDate: todayText(), templateId: '', reason: '',
  });
  const [fromKey, setFromKey] = useState('');
  const [candidates, setCandidates] = useState<ApproverCandidate[]>([]);
  const [templates, setTemplates] = useState<{ value: string; label: string }[]>([]);
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState('');
  const me = selfKey();

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const response = await getApproverCandidates();
        if (!cancelled) setCandidates(Array.isArray(response?.candidates) ? response.candidates : []);
      } catch {
        if (!cancelled) setError('사람 목록을 불러오지 못했어요. 잠시 후 다시 시도해 주세요');
      }
      if (scope !== 'TEMPLATE') return;
      try {
        const response = await getActiveApprovalTemplates();
        const list = (response?.templates ?? []) as { id: string | number; name: string }[];
        if (!cancelled) setTemplates(list.map((t) => ({ value: String(t.id), label: t.name })));
      } catch {
        if (!cancelled) setError('양식 목록을 불러오지 못했어요. 잠시 후 다시 시도해 주세요');
      }
    })();
    return () => { cancelled = true; };
  }, [scope]);

  const personOptions = useMemo(
    () => candidates.map((c) => ({ value: keyOf(c), label: c.position ? `${c.name} (${c.position})` : c.name })),
    [candidates],
  );

  // 관리자가 다른 사람 대신 만들 때는 "맡기는 사람"이 나와 다를 수 있다 — 수임자는 맡기는 사람과 달라야 한다
  const effectiveFrom = isAdmin && fromKey ? fromKey : me;
  const validation = validateDelegation(form, effectiveFrom);

  const submit = async () => {
    const problem = validation;
    if (problem) { setError(problem); return; }
    const to = splitKey(form.toKey);
    if (!to) { setError('대신 결재할 사람을 골라 주세요'); return; }
    const from = isAdmin && fromKey ? splitKey(fromKey) : null;
    setIsSaving(true);
    setError('');
    try {
      await createApprovalDelegation({
        toType: to.type,
        toId: to.id,
        ...delegationRange(form.startDate, form.endDate),
        scope,
        ...(scope === 'TEMPLATE' ? { templateId: Number(form.templateId) } : {}),
        ...(form.reason.trim() ? { reason: form.reason.trim() } : {}),
        ...(from ? { fromType: from.type, fromId: from.id } : {}),
      });
      resetReceivedDelegationsCache();
      onCreated();
      onClose();
    } catch (e) {
      setError(e instanceof Error ? e.message : '저장하지 못했어요. 잠시 후 다시 시도해 주세요');
    } finally {
      setIsSaving(false);
    }
  };

  const title = scope === 'ALL' ? '부재 중 대결 맡기기' : '양식별 위임전결 만들기';

  return (
    <Dialog isOpen onOpenChange={(open) => { if (!open && !isSaving) onClose(); }} purpose="form" width={520}>
      <Layout
        header={<DialogHeader title={title} onOpenChange={(open) => { if (!open && !isSaving) onClose(); }} />}
        content={
          <LayoutContent>
            <VStack gap={4}>
              <Text type="supporting" color="secondary">
                {scope === 'ALL'
                  ? '정한 기간 동안 내게 오는 모든 결재를 다른 사람이 대신 처리해요. 결재선에는 내 이름이 남고, 대신 처리한 사람은 대결로 기록돼요.'
                  : '고른 양식의 결재만 정한 기간 동안 다른 사람이 대신 처리해요. 결재선에는 내 이름이 남고, 대신 처리한 사람은 전결로 기록돼요.'}
              </Text>
              {error && <Banner status="error" container="section" title={error} />}
              {isAdmin && (
                <Selector
                  label="맡기는 사람 (관리자는 다른 사람 대신 만들 수 있어요)"
                  placeholder="나"
                  value={fromKey}
                  options={personOptions}
                  hasClear
                  hasSearch
                  searchPlaceholder="이름 검색"
                  onChange={(value) => setFromKey(value || '')}
                />
              )}
              <Selector
                label="대신 결재할 사람"
                placeholder="사람을 골라 주세요"
                value={form.toKey}
                options={personOptions.filter((o) => o.value !== effectiveFrom)}
                hasSearch
                searchPlaceholder="이름 검색"
                onChange={(value) => setForm((prev) => ({ ...prev, toKey: value || '' }))}
              />
              {scope === 'TEMPLATE' && (
                <Selector
                  label="위임할 양식"
                  placeholder="양식을 골라 주세요"
                  value={form.templateId}
                  options={templates}
                  hasSearch={templates.length > 8}
                  searchPlaceholder="양식 이름 검색"
                  onChange={(value) => setForm((prev) => ({ ...prev, templateId: value || '' }))}
                />
              )}
              <HStack gap={3} wrap="wrap">
                <DateInput
                  label="시작일"
                  value={form.startDate as ISODateString}
                  onChange={(value) => setForm((prev) => ({ ...prev, startDate: value || '' }))}
                />
                <DateInput
                  label="종료일"
                  value={form.endDate as ISODateString}
                  onChange={(value) => setForm((prev) => ({ ...prev, endDate: value || '' }))}
                />
              </HStack>
              <TextInput
                label="사유 (선택)"
                value={form.reason}
                placeholder="예: 연차 휴가"
                onChange={(value) => setForm((prev) => ({ ...prev, reason: value.slice(0, MAX_REASON_LENGTH) }))}
              />
            </VStack>
          </LayoutContent>
        }
        footer={
          <LayoutFooter hasDivider>
            <HStack gap={2} hAlign="end">
              <Button label="취소" variant="ghost" isDisabled={isSaving} onClick={onClose} />
              <Button label="맡기기" variant="primary" isDisabled={isSaving || !!validation} onClick={submit} />
            </HStack>
          </LayoutFooter>
        }
      />
    </Dialog>
  );
}
