'use client';

/**
 * 송영 운행 카드 — 출발 전(등원/하원·차량·출근도 함께·출발)과 진행 중(경과 시간·기록한 점·태움·내림·되돌리기·퇴근도 함께·끝).
 * 위치 기록은 useTripTracker가 한다. 처음 출발할 때 위치 기록 안내를 한 번 보여 준다.
 */
import { useEffect, useState } from 'react';
import { Banner } from '@astryxdesign/core/Banner';
import { Button } from '@astryxdesign/core/Button';
import { Card } from '@astryxdesign/core/Card';
import { CheckboxInput } from '@astryxdesign/core/CheckboxInput';
import { Dialog, DialogHeader } from '@astryxdesign/core/Dialog';
import { Heading } from '@astryxdesign/core/Heading';
import { Layout, LayoutContent, LayoutFooter } from '@astryxdesign/core/Layout';
import { SegmentedControlItem } from '@astryxdesign/core/SegmentedControl';
import { Selector } from '@astryxdesign/core/Selector';
import { Text } from '@astryxdesign/core/Text';
import { SegmentedControl } from '@/components/ui/SlidingSegmentedControl';
import { deleteDriveTripStop, endDriveTrip, postDriveTripStop, startDriveTrip } from '@/lib/lab/transportAttendApi';
import { checkResultSentence, directionLabel, friendlyError, geoErrorSentence } from '@/lib/lab/transportAttendText';
import type { DriveMe } from '@/lib/lab/transportAttendTypes';
import { elapsedText } from '@/lib/lab/transportTrack';
import { geoCode, getFix } from './geo';
import { useTripTracker } from './useTripTracker';
import DriveResult, { type DriveNote } from './DriveResult';
import styles from './drive.module.css';

const NOTICE_KEY = 'carev.drive.locationNoticeSeen';
const CARD = 'trip';

function noticeSeen(): boolean {
  try {
    return localStorage.getItem(NOTICE_KEY) === '1';
  } catch {
    return false;
  }
}

export default function DriveTripCard({ me, reload, onNote, note }: { me: DriveMe; reload: () => Promise<void>; onNote: (n: DriveNote | null) => void; note: DriveNote | null }) {
  const trip = me.activeTrip;
  return trip ? <ActiveTrip me={me} reload={reload} onNote={onNote} note={note} /> : <StartTrip me={me} reload={reload} onNote={onNote} note={note} />;
}

interface Props {
  me: DriveMe;
  reload: () => Promise<void>;
  onNote: (n: DriveNote | null) => void;
  note: DriveNote | null;
}

function StartTrip({ me, reload, onNote, note }: Props) {
  const [direction, setDirection] = useState<'PICKUP' | 'DROPOFF'>('PICKUP');
  const [vehicleId, setVehicleId] = useState<string>(me.vehicle ? String(me.vehicle.id) : '');
  const [withCheckIn, setWithCheckIn] = useState(!me.checkInTime);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState(false);

  useEffect(() => {
    if (me.vehicle) setVehicleId(String(me.vehicle.id));
  }, [me.vehicle]);
  useEffect(() => {
    setWithCheckIn(!me.checkInTime);
  }, [me.checkInTime]);

  const start = async () => {
    setNotice(false);
    setBusy(true);
    onNote(null);
    try {
      const fix = await getFix();
      const r = await startDriveTrip({
        direction,
        vehicleId: vehicleId ? Number(vehicleId) : undefined,
        latitude: fix.latitude,
        longitude: fix.longitude,
        accuracyM: fix.accuracyM,
        checkIn: me.tripAttendance && withCheckIn && !me.checkInTime,
      });
      const att = r.attendance ? checkResultSentence(r.attendance, { homeRadiusM: me.homeRadiusM, areaKm: me.areaKm }).text : null;
      onNote({ card: CARD, ok: true, text: `${directionLabel(direction)} 송영을 시작했어요${att ? `. ${att}` : ''}` });
      await reload();
    } catch (e) {
      const code = geoCode(e);
      onNote({ card: CARD, ok: false, text: code !== null && !(e instanceof Error) ? geoErrorSentence(code) : friendlyError(e instanceof Error ? e.message : null, '송영을 시작하지 못했어요') });
    } finally {
      setBusy(false);
    }
  };

  const onPressStart = () => {
    if (noticeSeen()) void start();
    else setNotice(true);
  };
  const acceptNotice = () => {
    try {
      localStorage.setItem(NOTICE_KEY, '1');
    } catch {
      // 저장이 막혀도 이번에는 진행한다
    }
    void start();
  };

  return (
    <Card padding={4}>
      <div className={styles.stack}>
        <div className={styles.head}>
          <Heading level={3}>송영 출발</Heading>
        </div>
        <SegmentedControl label="방향" layout="fill" value={direction} onChange={(v) => v && setDirection(v as 'PICKUP' | 'DROPOFF')}>
          <SegmentedControlItem value="PICKUP" label="등원" />
          <SegmentedControlItem value="DROPOFF" label="하원" />
        </SegmentedControl>
        {me.vehicles.length > 0 && (
          <Selector
            label="차량"
            placeholder="차량 고르기 (선택)"
            options={me.vehicles.map((v) => ({ value: String(v.id), label: v.label ? `${v.vehicleNo} · ${v.label}` : v.vehicleNo }))}
            value={vehicleId}
            onChange={setVehicleId}
          />
        )}
        {me.tripAttendance && !me.checkInTime && <CheckboxInput label="출근도 함께" value={withCheckIn} onChange={setWithCheckIn} />}
        <div className={styles.actions}>
          <Button label={`${directionLabel(direction)} 출발`} size="lg" variant="primary" onClick={onPressStart} isLoading={busy} />
        </div>
        <DriveResult note={note} card={CARD} />
        <Text type="supporting" color="secondary">출발하면 송영 중에만 위치를 지도에 선으로 남겨요.</Text>
      </div>

      {notice && (
        <Dialog isOpen onOpenChange={(open) => !open && setNotice(false)} purpose="info" width="min(420px, calc(100vw - 24px))">
          <Layout
            header={<DialogHeader title="위치를 기록해요" onOpenChange={(open) => !open && setNotice(false)} />}
            content={
              <LayoutContent>
                <div className={styles.stack}>
                  <Text type="body">송영 중에만 휴대폰 위치를 기록해요. 끝을 누르면 기록이 멈춰요. 기록은 관리자만 볼 수 있어요.</Text>
                  <Text type="supporting" color="secondary">송영 중에는 화면을 켜 두세요. 화면이 꺼지면 위치가 끊겨요.</Text>
                </div>
              </LayoutContent>
            }
            footer={
              <LayoutFooter>
                <div className={styles.actions} style={{ width: '100%' }}>
                  <Button label="알겠어요, 출발" size="lg" variant="primary" onClick={acceptNotice} />
                  <Button label="취소" variant="ghost" onClick={() => setNotice(false)} />
                </div>
              </LayoutFooter>
            }
          />
        </Dialog>
      )}
    </Card>
  );
}

function ActiveTrip({ me, reload, onNote, note }: Props) {
  const trip = me.activeTrip!;
  const tracker = useTripTracker(trip.id, trip.pointCount);
  const [now, setNow] = useState(() => Date.now());
  const [elder, setElder] = useState('');
  const [busy, setBusy] = useState<string | null>(null);
  const [withCheckOut, setWithCheckOut] = useState(trip.direction === 'DROPOFF');
  const kind = trip.direction === 'PICKUP' ? 'BOARD' : 'ALIGHT';
  const verb = kind === 'BOARD' ? '태웠어요' : '내렸어요';

  useEffect(() => {
    const t = window.setInterval(() => setNow(Date.now()), 20_000);
    return () => window.clearInterval(t);
  }, []);

  // 시작 시각(HH:mm)을 오늘 날짜의 시각으로 바꿔 경과 시간을 만든다
  const startedMs = (() => {
    const m = /(\d{1,2}):(\d{2})/.exec(trip.startedAt);
    if (!m) return now;
    const d = new Date();
    d.setHours(Number(m[1]), Number(m[2]), 0, 0);
    return d.getTime() > now ? d.getTime() - 86_400_000 : d.getTime();
  })();

  const stop = async () => {
    const id = Number(elder);
    if (!id || busy) return;
    setBusy('stop');
    onNote(null);
    try {
      const fix = tracker.recentFix() ?? (await getFix().catch(() => null));
      const r = await postDriveTripStop(trip.id, { elderlyId: id, kind, ...(fix ? { latitude: fix.latitude, longitude: fix.longitude, accuracyM: fix.accuracyM } : {}) });
      onNote({ card: CARD, ok: true, text: `${r.stop.elderlyName} 어르신을 ${verb}${r.homeLearned ? '. 이 자리를 어르신 댁 위치로 배웠어요' : ''}` });
      setElder('');
      await reload();
    } catch (e) {
      onNote({ card: CARD, ok: false, text: friendlyError(e instanceof Error ? e.message : null, '기록하지 못했어요. 다시 눌러 주세요') });
    } finally {
      setBusy(null);
    }
  };

  const undo = async (stopId: number) => {
    if (busy) return;
    setBusy(`undo${stopId}`);
    try {
      await deleteDriveTripStop(trip.id, stopId);
      onNote({ card: CARD, ok: true, text: '되돌렸어요' });
      await reload();
    } catch (e) {
      onNote({ card: CARD, ok: false, text: friendlyError(e instanceof Error ? e.message : null, '되돌리지 못했어요') });
    } finally {
      setBusy(null);
    }
  };

  const end = async () => {
    if (busy) return;
    setBusy('end');
    onNote(null);
    try {
      await tracker.flushAll(); // 남은 점을 먼저 보낸다
      const fix = tracker.recentFix() ?? (await getFix(8_000).catch(() => null));
      const r = await endDriveTrip(trip.id, { ...(fix ? { latitude: fix.latitude, longitude: fix.longitude, accuracyM: fix.accuracyM } : {}), checkOut: me.tripAttendance && withCheckOut });
      tracker.clear();
      const att = r.attendance ? checkResultSentence(r.attendance, { homeRadiusM: me.homeRadiusM, areaKm: me.areaKm }).text : null;
      onNote({ card: CARD, ok: true, text: `${directionLabel(trip.direction)} 송영을 끝냈어요${att ? `. ${att}` : ''}` });
      await reload();
    } catch (e) {
      const code = geoCode(e);
      onNote({ card: CARD, ok: false, text: code !== null && !(e instanceof Error) ? geoErrorSentence(code) : friendlyError(e instanceof Error ? e.message : null, '송영을 끝내지 못했어요. 다시 눌러 주세요') });
    } finally {
      setBusy(null);
    }
  };

  const doneIds = new Set(me.activeStops.map((s) => s.elderlyId));
  const choices = me.elders.filter((e) => !doneIds.has(e.id));

  return (
    <Card padding={4}>
      <div className={styles.stack}>
        <div className={styles.head}>
          <Heading level={3}>{directionLabel(trip.direction)} 송영 중</Heading>
        </div>
        <Text type="body" hasTabularNumbers>
          {trip.startedAt} 출발 · {elapsedText(startedMs, now)} · 기록한 점 {tracker.pointCount}개{tracker.queued > 0 ? ` (${tracker.queued}개는 아직 못 보냈어요)` : ''}
        </Text>
        {tracker.geoError !== null && <Banner status="warning" title={geoErrorSentence(tracker.geoError)} />}
        <Text type="supporting" color="secondary">
          화면이 꺼지면 위치가 끊겨요. 송영 중에는 화면을 켜 두세요.{tracker.wakeLock === 'on' ? ' (화면 꺼짐 방지 켜짐)' : tracker.wakeLock === 'unsupported' ? ' 이 브라우저는 화면 꺼짐 방지를 못 해요.' : ''}
        </Text>

        <Selector
          label={kind === 'BOARD' ? '태운 어르신' : '내려 드린 어르신'}
          placeholder="어르신 고르기"
          hasSearch
          searchPlaceholder="이름 찾기"
          options={choices.map((e) => ({ value: String(e.id), label: e.name }))}
          value={elder}
          onChange={setElder}
        />
        <div className={styles.actions}>
          <Button label={verb} size="lg" variant="secondary" onClick={() => void stop()} isLoading={busy === 'stop'} isDisabled={!elder || (busy !== null && busy !== 'stop')} />
        </div>

        {me.activeStops.length > 0 && (
          <ul className={styles.stopList} aria-label={kind === 'BOARD' ? '태운 어르신' : '내려 드린 어르신'}>
            {me.activeStops.map((s) => (
              <li key={s.id} className={styles.stopItem}>
                <span className={styles.stopText}>
                  <Text type="label">{s.elderlyName}</Text>{' '}
                  <Text type="supporting" color="secondary" hasTabularNumbers>{s.at.slice(0, 5)}</Text>
                </span>
                <Button label="되돌리기" size="sm" variant="ghost" onClick={() => void undo(s.id)} isLoading={busy === `undo${s.id}`} isDisabled={busy !== null && busy !== `undo${s.id}`} />
              </li>
            ))}
          </ul>
        )}

        {me.tripAttendance && <CheckboxInput label="퇴근도 함께" value={withCheckOut} onChange={setWithCheckOut} />}
        <div className={styles.actions}>
          <Button label={`${directionLabel(trip.direction)} 끝`} size="lg" variant="primary" onClick={() => void end()} isLoading={busy === 'end'} isDisabled={busy !== null && busy !== 'end'} />
        </div>
        <DriveResult note={note} card={CARD} />
      </div>
    </Card>
  );
}
