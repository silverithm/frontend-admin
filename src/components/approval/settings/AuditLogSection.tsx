'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { Card } from '@astryxdesign/core/Card';
import { VStack, HStack } from '@astryxdesign/core/Stack';
import { Text } from '@astryxdesign/core/Text';
import { Banner } from '@astryxdesign/core/Banner';
import { Button } from '@astryxdesign/core/Button';
import { Switch } from '@astryxdesign/core/Switch';
import { Selector } from '@astryxdesign/core/Selector';
import { DateInput } from '@astryxdesign/core/DateInput';
import type { ISODateString } from '@astryxdesign/core/Calendar';
import { EmptyState } from '@astryxdesign/core/EmptyState';
import { Loading } from '@/components/Loading';
import SectionHeader from '@/components/SectionHeader';
import { downloadApprovalAuditCsv, getApprovalAuditLogs, getApprovalFlowSettings, updateApprovalFlowSettings } from '@/lib/apiService';
import { AUDIT_ACTIONS, auditActionLabel } from '@/lib/approvalAuditText';
import type { ApprovalAuditAction, ApprovalAuditLog } from '@/types/approval';
import AuditLogTable from './AuditLogTable';

const PAGE_SIZE = 50;

/** 관리자 — 열람·처리 기록 켜기와 조회. 켜기 전에는 서버가 아무것도 남기지 않는다 */
export default function AuditLogSection() {
  const [enabled, setEnabled] = useState<boolean | null>(null);
  const [isToggling, setIsToggling] = useState(false);
  const [action, setAction] = useState<ApprovalAuditAction | ''>('');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [page, setPage] = useState(0);
  const [logs, setLogs] = useState<ApprovalAuditLog[]>([]);
  const [total, setTotal] = useState(0);
  const [isLoading, setIsLoading] = useState(false);
  const [isExporting, setIsExporting] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    let cancelled = false;
    getApprovalFlowSettings()
      .then((settings) => { if (!cancelled) setEnabled(settings.auditEnabled); })
      .catch((e) => { if (!cancelled) setError(e instanceof Error ? e.message : '설정을 불러오지 못했어요'); });
    return () => { cancelled = true; };
  }, []);

  // 필터를 빨리 바꿀 때 늦게 온 이전 응답이 최신 결과를 덮지 않게 한다
  const loadSeq = useRef(0);
  const load = useCallback(async () => {
    const mine = ++loadSeq.current;
    setIsLoading(true);
    setError('');
    try {
      const result = await getApprovalAuditLogs({ action, from, to, page, size: PAGE_SIZE });
      if (loadSeq.current !== mine) return;
      setLogs(result.logs);
      setTotal(result.total);
    } catch (e) {
      if (loadSeq.current === mine) setError(e instanceof Error ? e.message : '기록을 불러오지 못했어요');
    } finally {
      if (loadSeq.current === mine) setIsLoading(false);
    }
  }, [action, from, to, page]);

  useEffect(() => { load(); }, [load]);

  const toggle = async (next: boolean) => {
    setIsToggling(true);
    setError('');
    try {
      await updateApprovalFlowSettings({ auditEnabled: next });
      setEnabled(next);
    } catch (e) {
      setError(e instanceof Error ? e.message : '설정을 바꾸지 못했어요');
    } finally {
      setIsToggling(false);
    }
  };

  const exportCsv = async () => {
    setIsExporting(true);
    setError('');
    try {
      await downloadApprovalAuditCsv({ action, from, to });
    } catch (e) {
      setError(e instanceof Error ? e.message : '내려받지 못했어요');
    } finally {
      setIsExporting(false);
    }
  };

  const lastPage = Math.max(0, Math.ceil(total / PAGE_SIZE) - 1);

  return (
    <Card padding={4}>
      <VStack gap={3}>
        <SectionHeader
          level={4}
          title="열람·처리 기록"
          description="누가 어떤 결재 문서를 보고, 승인하고, 인쇄했는지 남겨요. 기록은 고치거나 지울 수 없어요."
          action={<Button label="CSV 내려받기" variant="secondary" size="sm" isDisabled={isExporting || total === 0} onClick={exportCsv} />}
        />
        {error && <Banner status="error" container="section" title={error} />}
        <Switch
          label="열람·처리 기록 남기기"
          value={enabled === true}
          isDisabled={enabled === null || isToggling}
          onChange={toggle}
        />
        {enabled === false && (
          <Text type="supporting" color="secondary">
            지금은 꺼져 있어요. 켜면 그 이후의 열람·처리부터 기록돼요.
          </Text>
        )}
        <HStack gap={3} wrap="wrap" vAlign="end">
          <div style={{ width: 160 }}>
            <Selector
              label="행동"
              placeholder="전체"
              value={action}
              options={AUDIT_ACTIONS.map((a) => ({ value: a, label: auditActionLabel(a) }))}
              hasClear
              onChange={(value) => { setAction((value || '') as ApprovalAuditAction | ''); setPage(0); }}
            />
          </div>
          <DateInput label="시작일" value={from as ISODateString} onChange={(value) => { setFrom(value || ''); setPage(0); }} />
          <DateInput label="종료일" value={to as ISODateString} onChange={(value) => { setTo(value || ''); setPage(0); }} />
        </HStack>
        {isLoading ? <Loading size="inline" label="기록을 불러오는 중..." /> : logs.length === 0 ? (
          <EmptyState title="기록이 없어요" description={enabled ? '조건에 맞는 기록이 아직 없어요.' : '기록을 켜면 여기에 쌓여요.'} />
        ) : (
          <VStack gap={2}>
            <AuditLogTable logs={logs} />
            <HStack gap={2} hAlign="between" vAlign="center">
              <Text type="supporting" color="secondary">전체 {total.toLocaleString()}건 · {page + 1} / {lastPage + 1}쪽</Text>
              <HStack gap={2}>
                <Button label="이전" variant="ghost" size="sm" isDisabled={page === 0} onClick={() => setPage((p) => Math.max(0, p - 1))} />
                <Button label="다음" variant="ghost" size="sm" isDisabled={page >= lastPage} onClick={() => setPage((p) => p + 1)} />
              </HStack>
            </HStack>
          </VStack>
        )}
      </VStack>
    </Card>
  );
}
