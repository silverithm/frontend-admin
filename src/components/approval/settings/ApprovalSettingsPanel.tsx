'use client';

import { VStack } from '@astryxdesign/core/Stack';
import PageHeader from '@/components/PageHeader';
import DelegationSection from './DelegationSection';
import AuditLogSection from './AuditLogSection';
import RemindSection from './RemindSection';

interface ApprovalSettingsPanelProps {
  isAdmin: boolean;
}

/** 전자결재 > 결재 설정 — 대결·위임전결, (관리자) 열람·처리 기록, 미결재 알림 */
export default function ApprovalSettingsPanel({ isAdmin }: ApprovalSettingsPanelProps) {
  return (
    <VStack gap={4}>
      <PageHeader
        title="결재 설정"
        description={isAdmin ? "대결·위임전결, 열람·처리 기록, 미결재 알림을 정해요." : "부재 중에도 결재가 멈추지 않게 대결·위임전결을 정해 둘 수 있어요."}
      />
      <DelegationSection isAdmin={isAdmin} />
      {isAdmin && <RemindSection />}
      {isAdmin && <AuditLogSection />}
    </VStack>
  );
}
