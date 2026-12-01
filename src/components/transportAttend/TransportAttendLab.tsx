'use client';

/**
 * 송영 출퇴근 — 송영 기사가 센터에 먼저 오지 않고 집·어르신 댁에서 하루를 시작할 때 출퇴근을 어떻게 받을지 실험하는 도구.
 * 보기 넷: 오늘(지도·기록·운행), 방식(다섯 방식 켜고 끄기), 어르신 댁(위치 모으기), 차량 QR.
 * 기사는 휴대폰으로 carev.kr/drive를 연다(src/app/drive). 이 화면은 관리자가 설정하고 결과를 본다.
 */
import { useCallback, useState } from 'react';
import { SegmentedControlItem } from '@astryxdesign/core/SegmentedControl';
import { SegmentedControl } from '@/components/ui/SlidingSegmentedControl';
import { ErrorBanner } from '@/components/lab/LabUi';
import { Loading } from '@/components/Loading';
import { getAttendSettings } from '@/lib/lab/labApi';
import { useRecordsLoader } from '@/components/labRecords/useRecordsLoader';
import AttendTodayView from './AttendTodayView';
import AttendMethodsView from './AttendMethodsView';
import AttendHomesView from './AttendHomesView';
import AttendVehicleQrView from './AttendVehicleQrView';
import styles from './TransportAttend.module.css';

type View = 'TODAY' | 'METHODS' | 'HOMES' | 'QR';

export default function TransportAttendLab() {
  const [view, setView] = useState<View>('TODAY');
  const load = useCallback(() => getAttendSettings(), []);
  const settings = useRecordsLoader(load, '송영 출퇴근 설정을 불러오지 못했어요', null);

  return (
    <div className={styles.stack}>
      <div>
        <SegmentedControl label="보기" value={view} onChange={(v) => v && setView(v as View)}>
          <SegmentedControlItem value="TODAY" label="오늘" />
          <SegmentedControlItem value="METHODS" label="방식" />
          <SegmentedControlItem value="HOMES" label="어르신 댁" />
          <SegmentedControlItem value="QR" label="차량 QR" />
        </SegmentedControl>
      </div>
      {settings.error && <ErrorBanner message={settings.error} onRetry={() => void settings.reload()} />}
      {settings.isLoading && !settings.data ? (
        <Loading size="inline" label="설정을 불러오는 중..." />
      ) : settings.data ? (
        <>
          {view === 'TODAY' && <AttendTodayView settings={settings.data} />}
          {view === 'METHODS' && <AttendMethodsView settings={settings.data} onSaved={() => void settings.reload()} />}
          {view === 'HOMES' && <AttendHomesView settings={settings.data} onChanged={() => void settings.reload()} />}
          {view === 'QR' && <AttendVehicleQrView settings={settings.data} />}
        </>
      ) : null}
    </div>
  );
}
