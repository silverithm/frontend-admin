'use client';

import { useEffect, useState } from 'react';
import { Dialog, DialogHeader } from '@astryxdesign/core/Dialog';
import { Layout, LayoutContent, LayoutFooter } from '@astryxdesign/core/Layout';
import { VStack, HStack } from '@astryxdesign/core/Stack';
import { Banner } from '@astryxdesign/core/Banner';
import { Button } from '@astryxdesign/core/Button';
import { EmptyState } from '@astryxdesign/core/EmptyState';
import { Loading } from '@/components/Loading';
import { getApprovalAuditLogs } from '@/lib/apiService';
import type { ApprovalAuditLog } from '@/types/approval';
import AuditLogTable from './AuditLogTable';

interface ApprovalAuditDialogProps {
  requestId: string | number;
  title: string;
  onClose: () => void;
}

/** 결재 문서 한 건의 열람·처리 기록 (관리자) */
export default function ApprovalAuditDialog({ requestId, title, onClose }: ApprovalAuditDialogProps) {
  const [logs, setLogs] = useState<ApprovalAuditLog[]>([]);
  const [total, setTotal] = useState(0);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let cancelled = false;
    getApprovalAuditLogs({ requestId: String(requestId), page: 0, size: 200 })
      .then((result) => { if (!cancelled) { setLogs(result.logs); setTotal(result.total); } })
      .catch((e) => { if (!cancelled) setError(e instanceof Error ? e.message : '기록을 불러오지 못했어요'); })
      .finally(() => { if (!cancelled) setIsLoading(false); });
    return () => { cancelled = true; };
  }, [requestId]);

  return (
    <Dialog isOpen onOpenChange={(open) => { if (!open) onClose(); }} purpose="form" width={640} maxHeight="86vh">
      <Layout
        header={<DialogHeader title="열람·처리 기록" subtitle={title} onOpenChange={(open) => { if (!open) onClose(); }} />}
        content={
          <LayoutContent>
            <VStack gap={3}>
              {error && <Banner status="error" container="section" title={error} />}
              {isLoading ? <Loading size="inline" label="기록을 불러오는 중..." /> : logs.length === 0 && !error ? (
                <EmptyState title="남은 기록이 없어요" description="열람·처리 기록이 꺼져 있었거나, 기록을 켠 뒤로 아직 아무도 열어 보지 않았어요." />
              ) : (
                <AuditLogTable logs={logs} showDocument={false} />
              )}
              {total > logs.length && (
                <Banner status="info" container="section" title={`최근 ${logs.length}건만 보여 드려요. 전체는 결재 설정의 열람·처리 기록에서 볼 수 있어요.`} />
              )}
            </VStack>
          </LayoutContent>
        }
        footer={<LayoutFooter hasDivider><HStack hAlign="end"><Button label="닫기" variant="primary" onClick={onClose} /></HStack></LayoutFooter>}
      />
    </Dialog>
  );
}
