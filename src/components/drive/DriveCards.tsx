'use client';

/** 기사 화면의 간단한 카드들 — 오늘 상태, 차량 QR, 어르신 댁 출근·댁 위치 등록, 사진 출근, 송영 담당 출근. */
import { useRef, useState } from 'react';
import { Badge } from '@astryxdesign/core/Badge';
import { Banner } from '@astryxdesign/core/Banner';
import { Button } from '@astryxdesign/core/Button';
import { Card } from '@astryxdesign/core/Card';
import { Heading } from '@astryxdesign/core/Heading';
import { Selector } from '@astryxdesign/core/Selector';
import { Text } from '@astryxdesign/core/Text';
import { methodLabel } from '@/lib/attendanceDisplay';
import { postDriveHome } from '@/lib/lab/transportAttendApi';
import { friendlyError, geoErrorSentence } from '@/lib/lab/transportAttendText';
import type { DriveMe } from '@/lib/lab/transportAttendTypes';
import { geoCode, getFix } from './geo';
import { preparePhoto } from './photoPrep';
import DriveResult, { type DriveNote } from './DriveResult';
import { modeOf } from './useDriveActions';
import styles from './drive.module.css';

type Check = (card: string, method: 'HOME' | 'PHOTO' | 'FREE' | 'VEHICLE_QR', extra?: Record<string, unknown>) => Promise<void>;

interface CommonProps {
  me: DriveMe;
  busy: string | null;
  note: DriveNote | null;
}

export function StatusCard({ me }: { me: DriveMe }) {
  const cell = (title: string, time: string | null, method: string | null) => (
    <div className={styles.statusCell}>
      <Text type="supporting" color="secondary">{title}</Text>
      <Text type="body" weight="semibold" hasTabularNumbers>{time ? time.slice(0, 5) : '아직'}</Text>
      {time && method && <Text type="supporting" color="secondary">{methodLabel(method) || '기록됨'}</Text>}
    </div>
  );
  return (
    <Card padding={4}>
      <div className={styles.stack}>
        <div className={styles.head}>
          <Heading level={2}>{me.name}님, 오늘 상태</Heading>
        </div>
        <div className={styles.statusGrid}>
          {cell('출근', me.checkInTime, me.checkInMethod)}
          {cell('퇴근', me.checkOutTime, me.checkOutMethod)}
        </div>
      </div>
    </Card>
  );
}

export function VehicleCard({ me, busy, note, check }: CommonProps & { check: Check }) {
  if (me.vehicleError) {
    return <Banner status="warning" title="이 QR은 쓸 수 없어요" description="차에 붙은 QR이 새로 바뀌었을 수 있어요. 관리자에게 새 QR을 받아 주세요." />;
  }
  if (!me.vehicle || !me.methods.vehicleQr) return null;
  const { label } = modeOf(me);
  return (
    <Card padding={4}>
      <div className={styles.stack}>
        <div className={styles.head}>
          <Heading level={3}>{me.vehicle.vehicleNo}</Heading>
          <Badge variant="blue" label="차량 QR" />
        </div>
        <Text type="supporting" color="secondary">이 차에서 {label}해요. 송영 구역(센터에서 {me.areaKm}km) 안에서만 돼요.</Text>
        <div className={styles.actions}>
          <Button label={`이 차에서 ${label}`} size="lg" variant="primary" onClick={() => void check('vehicle', 'VEHICLE_QR', { vehicleToken: tokenFromUrl() })} isLoading={busy === 'vehicle'} isDisabled={busy !== null && busy !== 'vehicle'} />
        </div>
        <DriveResult note={note} card="vehicle" />
      </div>
    </Card>
  );
}

/** 차량 QR 토큰은 주소의 ?v(또는 로그인 때 담아 둔 값)에서 온다 */
function tokenFromUrl(): string | undefined {
  try {
    return new URLSearchParams(window.location.search).get('v') ?? sessionStorage.getItem('carev.drive.v') ?? undefined;
  } catch {
    return undefined;
  }
}

export function HomeCard({ me, busy, note, check, onRegistered }: CommonProps & { check: Check; onRegistered: () => Promise<void> }) {
  const { label } = modeOf(me);
  const [open, setOpen] = useState(false);
  const [elder, setElder] = useState('');
  const [regNote, setRegNote] = useState<DriveNote | null>(null);
  const [regBusy, setRegBusy] = useState(false);
  const elders = [...me.elders].sort((a, b) => Number(a.hasHome) - Number(b.hasHome) || a.name.localeCompare(b.name, 'ko'));

  const register = async () => {
    const id = Number(elder);
    if (!id || regBusy) return;
    setRegBusy(true);
    setRegNote(null);
    try {
      const fix = await getFix();
      const row = await postDriveHome({ elderlyId: id, latitude: fix.latitude, longitude: fix.longitude, accuracyM: fix.accuracyM });
      setRegNote({ card: 'reg', ok: true, text: `${row.elderlyName} 어르신 댁 위치를 등록했어요` });
      setElder('');
      await onRegistered();
    } catch (e) {
      const code = geoCode(e);
      setRegNote({ card: 'reg', ok: false, text: code !== null && !(e instanceof Error) ? geoErrorSentence(code) : friendlyError(e instanceof Error ? e.message : null, '댁 위치를 등록하지 못했어요') });
    } finally {
      setRegBusy(false);
    }
  };

  return (
    <Card padding={4}>
      <div className={styles.stack}>
        <div className={styles.head}>
          <Heading level={3}>어르신 댁 근처에서 {label}</Heading>
        </div>
        <Text type="supporting" color="secondary">등록된 어르신 댁에서 {me.homeRadiusM}m 안에 있을 때 눌러요.</Text>
        <div className={styles.actions}>
          <Button label={`어르신 댁 근처에서 ${label}`} size="lg" variant="primary" onClick={() => void check('home', 'HOME')} isLoading={busy === 'home'} isDisabled={busy !== null && busy !== 'home'} />
        </div>
        <DriveResult note={note} card="home" />

        <div className={styles.actions}>
          <Button label={open ? '댁 위치 등록 닫기' : '댁 위치 등록'} variant="secondary" onClick={() => setOpen((v) => !v)} />
        </div>
        {open && (
          <div className={styles.stack}>
            <Text type="supporting" color="secondary">어르신 댁 앞에서 어르신을 고르고 누르면 지금 서 있는 자리가 그 댁 위치로 저장돼요. 이미 등록된 댁은 관리자에게 말씀해 주세요.</Text>
            <Selector
              label="어르신"
              placeholder="어르신 고르기"
              hasSearch
              searchPlaceholder="이름 찾기"
              options={elders.map((e) => ({ value: String(e.id), label: e.hasHome ? `${e.name} (등록됨)` : e.name, isDisabled: e.hasHome }))}
              value={elder}
              onChange={setElder}
            />
            <div className={styles.actions}>
              <Button label="여기가 이 어르신 댁이에요" variant="primary" onClick={() => void register()} isLoading={regBusy} isDisabled={!elder} />
            </div>
            <DriveResult note={regNote} card="reg" />
          </div>
        )}
      </div>
    </Card>
  );
}

export function PhotoCard({ me, busy, note, check }: CommonProps & { check: Check }) {
  const { label } = modeOf(me);
  const input = useRef<HTMLInputElement | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [localNote, setLocalNote] = useState<DriveNote | null>(null);

  const onFile = async (file: File | undefined) => {
    if (!file) return;
    setLocalNote(null);
    try {
      const p = await preparePhoto(file); // EXIF는 줄이기 전에 읽는다
      setPreview(p.previewUrl);
      const hasPhotoGps = p.meta.latitude !== undefined && p.meta.longitude !== undefined;
      await check('photo', 'PHOTO', {
        // 사진에 위치가 있으면 그것을 쓰고, 없으면 휴대폰 위치를 받아 함께 보낸다
        skipLocation: hasPhotoGps,
        photo: { dataBase64: p.dataBase64, latitude: p.meta.latitude, longitude: p.meta.longitude, takenAt: p.meta.takenAt },
      });
    } catch {
      setLocalNote({ card: 'photo', ok: false, text: '사진을 읽지 못했어요. 사진을 다시 찍어 보내 주세요' });
    } finally {
      if (input.current) input.current.value = '';
    }
  };

  return (
    <Card padding={4}>
      <div className={styles.stack}>
        <div className={styles.head}>
          <Heading level={3}>사진으로 {label}</Heading>
        </div>
        <Text type="supporting" color="secondary">지금 있는 곳을 사진으로 찍어 보내요. 사진에 위치가 담겨 있으면 그 위치를, 아니면 휴대폰 위치를 써요.</Text>
        <input ref={input} className={styles.hiddenInput} type="file" accept="image/*" capture="environment" aria-label="사진 찍기" tabIndex={-1} onChange={(e) => void onFile(e.target.files?.[0])} />
        <div className={styles.actions}>
          <Button label={`사진 찍고 ${label}`} size="lg" variant="primary" onClick={() => input.current?.click()} isLoading={busy === 'photo'} isDisabled={busy !== null && busy !== 'photo'} />
        </div>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        {preview && <img className={styles.thumb} src={preview} alt="방금 보낸 사진" />}
        <DriveResult note={localNote ?? note} card="photo" />
      </div>
    </Card>
  );
}

export function FreeCard({ me, busy, note, check }: CommonProps & { check: Check }) {
  const { label } = modeOf(me);
  return (
    <Card padding={4}>
      <div className={styles.stack}>
        <div className={styles.head}>
          <Heading level={3}>송영 담당 {label}</Heading>
          <Badge variant="neutral" label="위치 확인 안 함" />
        </div>
        <Text type="supporting" color="secondary">송영 담당으로 지정돼 있어서 위치와 상관없이 {label}할 수 있어요. 위치는 참고로만 남아요.</Text>
        <div className={styles.actions}>
          <Button label={label} size="lg" variant="primary" onClick={() => void check('free', 'FREE', { locationOptional: true })} isLoading={busy === 'free'} isDisabled={busy !== null && busy !== 'free'} />
        </div>
        <DriveResult note={note} card="free" />
      </div>
    </Card>
  );
}
