'use client';

import { useState } from 'react';
import { VStack } from '@astryxdesign/core/Stack';
import { SegmentedControlItem } from '@astryxdesign/core/SegmentedControl';
import { SegmentedControl } from '@/components/ui/SlidingSegmentedControl';

import PageHeader from '@/components/PageHeader';
import { AttendanceToday } from '@/components/attendance/AttendanceToday';
import { AttendanceMonthly } from '@/components/attendance/AttendanceMonthly';
import { AttendanceSiteSettings } from '@/components/attendance/AttendanceSiteSettings';
import { AttendanceRulesSettings } from '@/components/attendance/AttendanceRulesSettings';
import { AttendanceHomeSettings } from '@/components/attendance/AttendanceHomeSettings';
import { AttendanceHomeLocations } from '@/components/attendance/AttendanceHomeLocations';

type View = 'today' | 'monthly' | 'site' | 'rules' | 'homes';

interface Props {
  orgName?: string | null;
  onNotification: (message: string, type: 'success' | 'error' | 'info') => void;
}

/** 출퇴근 — 관리자 탭. 하루 현황 · 월별 기록 · QR·위치 설정 */
export function AttendanceManagement({ orgName, onNotification }: Props) {
  const [view, setView] = useState<View>('today');

  return (
    <VStack gap={4}>
      <PageHeader
        title="출퇴근"
        description="직원이 QR을 찍어 남긴 출퇴근을 확인하고, 센터 위치와 QR을 관리해요"
      />
      <SegmentedControl label="출퇴근 보기" value={view} onChange={(v) => setView(v as View)}>
        <SegmentedControlItem value="today" label="하루 현황" />
        <SegmentedControlItem value="monthly" label="월별 기록" />
        <SegmentedControlItem value="site" label="QR·위치 설정" />
        <SegmentedControlItem value="rules" label="근무 설정" />
        <SegmentedControlItem value="homes" label="어르신 댁" />
      </SegmentedControl>
      {view === 'today' && <AttendanceToday onNotification={onNotification} />}
      {view === 'monthly' && <AttendanceMonthly orgName={orgName} onNotification={onNotification} />}
      {view === 'site' && <AttendanceSiteSettings orgName={orgName} onNotification={onNotification} />}
      {view === 'rules' && <AttendanceRulesSettings onNotification={onNotification} />}
      {view === 'homes' && (
        <VStack gap={4}>
          <AttendanceHomeSettings onNotification={onNotification} />
          <AttendanceHomeLocations onNotification={onNotification} />
        </VStack>
      )}
    </VStack>
  );
}

export default AttendanceManagement;
