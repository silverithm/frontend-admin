'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Card } from '@astryxdesign/core/Card';
import { VStack, HStack } from '@astryxdesign/core/Stack';
import { Text } from '@astryxdesign/core/Text';
import { Badge } from '@astryxdesign/core/Badge';
import { Banner } from '@astryxdesign/core/Banner';
import { Button } from '@astryxdesign/core/Button';
import { EmptyState } from '@astryxdesign/core/EmptyState';
import { Loading } from '@/components/Loading';
import MemberAvatar from '@/components/MemberAvatar';
import SectionHeader from '@/components/SectionHeader';
import { SegmentedControlItem } from '@astryxdesign/core/SegmentedControl';
import { SegmentedControl } from '@/components/ui/SlidingSegmentedControl';
import { useConfirm } from '@/components/ConfirmDialog';
import { getApprovalDelegations, revokeApprovalDelegation } from '@/lib/apiService';
import { canRevoke, formatDelegationPeriod } from '@/lib/approvalDelegationForm';
import { resetReceivedDelegationsCache } from '@/lib/useReceivedDelegations';
import type { ApprovalDelegation } from '@/types/approval';
import DelegationDialog from './DelegationDialog';

const STATUS_VARIANT: Record<string, 'teal' | 'neutral' | 'yellow'> = {
  '진행 중': 'teal',
  '예정': 'yellow',
  '끝남': 'neutral',
  '철회': 'neutral',
};

interface DelegationSectionProps {
  isAdmin: boolean;
}

/**
 * 대결(부재 기간 전체)과 위임전결(양식별) — 같은 표를 쓰는 두 종류를 나눠 보여 준다.
 * '전결'이라는 말은 여기서만 쓴다(관리자 강제 승인은 '직권 승인').
 */
export default function DelegationSection({ isAdmin }: DelegationSectionProps) {
  const [mine, setMine] = useState(true);
  const [list, setList] = useState<ApprovalDelegation[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState('');
  const [creating, setCreating] = useState<'ALL' | 'TEMPLATE' | null>(null);
  const { confirm, ConfirmContainer } = useConfirm();

  // 탭을 빨리 바꿀 때 늦게 온 이전 응답이 최신 목록을 덮지 않게 한다
  const loadSeq = useRef(0);
  const load = useCallback(async () => {
    const seq = ++loadSeq.current;
    setIsLoading(true);
    setError('');
    try {
      const result = await getApprovalDelegations(!isAdmin || mine);
      if (loadSeq.current === seq) setList(result);
    } catch (e) {
      if (loadSeq.current === seq) setError(e instanceof Error ? e.message : '대결 목록을 불러오지 못했어요');
    } finally {
      if (loadSeq.current === seq) setIsLoading(false);
    }
  }, [isAdmin, mine]);

  useEffect(() => { load(); }, [load]);

  const revoke = async (delegation: ApprovalDelegation) => {
    const ok = await confirm({
      title: delegation.scope === 'ALL' ? '대결 철회' : '위임전결 철회',
      message: `${delegation.fromName}님이 ${delegation.toName}님에게 맡긴 ${delegation.scope === 'ALL' ? '대결' : '위임전결'}을 철회할까요?\n이미 처리된 결재는 그대로 남고, 앞으로 오는 결재부터 원래 결재자에게 와요.`,
      confirmText: '철회',
      type: 'warning',
    });
    if (!ok) return;
    try {
      await revokeApprovalDelegation(delegation.id);
      resetReceivedDelegationsCache();
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : '철회하지 못했어요');
    }
  };

  const absences = useMemo(() => list.filter((d) => d.scope === 'ALL'), [list]);
  const byTemplate = useMemo(() => list.filter((d) => d.scope === 'TEMPLATE'), [list]);

  const renderRow = (delegation: ApprovalDelegation) => (
    <div key={delegation.id} className="carev-line-card">
      <div className="carev-line-row">
        <div className="carev-line-who">
          <MemberAvatar name={delegation.fromName} id={delegation.fromId} type={delegation.fromType} size={24} />
          <Text weight="medium">{delegation.fromName}</Text>
          <Text type="supporting" color="secondary">→</Text>
          <MemberAvatar name={delegation.toName} id={delegation.toId} type={delegation.toType} size={24} />
          <Text weight="medium">{delegation.toName}</Text>
          <Badge variant={STATUS_VARIANT[delegation.status] ?? 'neutral'} label={delegation.status} />
        </div>
        <div className="carev-line-actions">
          <Text type="supporting" color="secondary">{formatDelegationPeriod(delegation.startAt, delegation.endAt)}</Text>
          {canRevoke(delegation.status) && (
            <Button label="철회" variant="ghost" size="sm" onClick={() => revoke(delegation)} />
          )}
        </div>
      </div>
      {(delegation.scope === 'TEMPLATE' || delegation.reason) && (
        <Text type="supporting" color="secondary">
          {[delegation.scope === 'TEMPLATE' ? `양식: ${delegation.templateName ?? `#${delegation.templateId}`}` : null, delegation.reason]
            .filter(Boolean).join(' · ')}
        </Text>
      )}
    </div>
  );

  return (
    <VStack gap={4}>
      {error && <Banner status="error" container="section" title={error} />}
      {isAdmin && (
        <SegmentedControl label="보기" value={mine ? 'mine' : 'all'} onChange={(value) => setMine(value === 'mine')}>
          <SegmentedControlItem value="mine" label="내 대결" />
          <SegmentedControlItem value="all" label="기관 전체" />
        </SegmentedControl>
      )}

      <Card padding={4}>
        <VStack gap={3}>
          <SectionHeader
            level={4}
            title="부재 중 대결"
            description="휴가·출장 기간 동안 내게 오는 모든 결재를 다른 사람이 대신 처리해요."
            action={<Button label="대결 맡기기" variant="secondary" size="sm" onClick={() => setCreating('ALL')} />}
          />
          {isLoading ? <Loading size="inline" label="불러오는 중..." /> : absences.length === 0 ? (
            <EmptyState title="맡긴 대결이 없어요" description="부재 기간이 정해지면 미리 맡겨 두세요." />
          ) : <VStack gap={1}>{absences.map(renderRow)}</VStack>}
        </VStack>
      </Card>

      <Card padding={4}>
        <VStack gap={3}>
          <SectionHeader
            level={4}
            title="양식별 위임전결"
            description="정해 둔 양식의 결재만 다른 사람이 대신 처리해요."
            action={<Button label="위임전결 만들기" variant="secondary" size="sm" onClick={() => setCreating('TEMPLATE')} />}
          />
          {isLoading ? <Loading size="inline" label="불러오는 중..." /> : byTemplate.length === 0 ? (
            <EmptyState title="만든 위임전결이 없어요" description="자주 반복되는 양식은 담당자에게 위임해 둘 수 있어요." />
          ) : <VStack gap={1}>{byTemplate.map(renderRow)}</VStack>}
        </VStack>
      </Card>

      {creating && (
        <DelegationDialog
          scope={creating}
          isAdmin={isAdmin}
          onClose={() => setCreating(null)}
          onCreated={load}
        />
      )}
      <ConfirmContainer />
    </VStack>
  );
}
