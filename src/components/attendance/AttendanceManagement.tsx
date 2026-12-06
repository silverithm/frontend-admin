'use client';

import { useState } from 'react';
import { VStack } from '@astryxdesign/core/Stack';
import { SegmentedControlItem } from '@astryxdesign/core/SegmentedControl';
import { SegmentedControl } from '@/components/ui/SlidingSegmentedControl';

import PageHeader from '@/components/PageHeader';
import { AttendanceToday } from '@/components/attendance/AttendanceToday';
import { AttendanceMonthly } from '@/components/attendance/AttendanceMonthly';
import { AttendanceSiteSettings } from '@/components/attendance/AttendanceSiteSettings';
import { AttendanceHomeSettings } from '@/components/attendance/AttendanceHomeSettings';
import { AttendanceHomeLocations } from '@/components/attendance/AttendanceHomeLocations';

type View = 'today' | 'monthly' | 'site' | 'transport' | 'homes';

/**
 * 송영 담당·어르신 댁 설정을 둘 자리 — 시안 비교용 한 줄 스위치(고른 뒤 나머지는 지운다).
 *  C1: 새 탭 '송영 담당' — 위에 설정 카드, 아래에 어르신 댁 위치
 *  C2: 'QR·위치 설정' 탭 아래에 설정 카드를 붙이고, 어르신 댁 위치는 새 탭 '어르신 댁 위치'
 */
export const ATTEND_HOME_VARIANT: 'C1' | 'C2' = 'C1';

interface Props {
  orgName?: string | null;
  onNotification: (message: string, type: 'success' | 'error' | 'info') => void;
}

/** 출퇴근 — 관리자 탭. 오늘 현황 · 월별 기록 · QR·위치 설정 */
export function AttendanceManagement({ orgName, onNotification }: Props) {
  const [view, setView] = useState<View>('today');

  return (
    <VStack gap={4}>
      <PageHeader
        title="출퇴근"
        description="직원이 QR을 찍어 남긴 출퇴근을 확인하고, 센터 위치와 QR을 관리해요"
      />
      <SegmentedControl label="출퇴근 보기" value={view} onChange={(v) => setView(v as View)}>
        <SegmentedControlItem value="today" label="오늘 현황" />
        <SegmentedControlItem value="monthly" label="월별 기록" />
        <SegmentedControlItem value="site" label="QR·위치 설정" />
        {ATTEND_HOME_VARIANT === 'C1'
          ? <SegmentedControlItem value="transport" label="송영 담당" />
          : <SegmentedControlItem value="homes" label="어르신 댁 위치" />}
      </SegmentedControl>
      {view === 'today' && <AttendanceToday onNotification={onNotification} />}
      {view === 'monthly' && <AttendanceMonthly onNotification={onNotification} />}
      {view === 'site' && (
        <VStack gap={4}>
          <AttendanceSiteSettings orgName={orgName} onNotification={onNotification} />
          {ATTEND_HOME_VARIANT === 'C2' && <AttendanceHomeSettings onNotification={onNotification} />}
        </VStack>
      )}
      {view === 'transport' && ATTEND_HOME_VARIANT === 'C1' && (
        <VStack gap={4}>
          <AttendanceHomeSettings onNotification={onNotification} />
          <AttendanceHomeLocations onNotification={onNotification} />
        </VStack>
      )}
      {view === 'homes' && ATTEND_HOME_VARIANT === 'C2' && <AttendanceHomeLocations onNotification={onNotification} />}
    </VStack>
  );
}

export default AttendanceManagement;
