'use client';

/**
 * 송영 기사 화면 — 휴대폰으로 carev.kr/drive를 열어 출퇴근과 송영 운행을 기록한다.
 * 로그인이 없으면 차량 QR 토큰(?v)을 sessionStorage에 담고 로그인으로 보낸다(로그인 뒤 같은 주소로 돌아온다).
 * 위에서부터: 오늘 상태 → 차량 QR → 송영 운행 → 어르신 댁 → 사진 → 송영 담당.
 */
import { useCallback, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import Image from 'next/image';
import { Button } from '@astryxdesign/core/Button';
import { Card } from '@astryxdesign/core/Card';
import { EmptyState } from '@astryxdesign/core/EmptyState';
import { Heading } from '@astryxdesign/core/Heading';
import { Text } from '@astryxdesign/core/Text';
import { Loading } from '@/components/Loading';
import { loginPathFor } from '@/lib/authState';
import { getDriveMe } from '@/lib/lab/transportAttendApi';
import { friendlyError } from '@/lib/lab/transportAttendText';
import type { DriveMe } from '@/lib/lab/transportAttendTypes';
import { FreeCard, HomeCard, PhotoCard, StatusCard, VehicleCard } from './DriveCards';
import DriveTripCard from './DriveTripCard';
import { useDriveActions } from './useDriveActions';
import styles from './drive.module.css';

const V_KEY = 'carev.drive.v';

function readToken(): string | null {
  try {
    const fromUrl = new URLSearchParams(window.location.search).get('v');
    if (fromUrl) return fromUrl;
    return sessionStorage.getItem(V_KEY);
  } catch {
    return null;
  }
}

export default function DrivePage() {
  const router = useRouter();
  const [me, setMe] = useState<DriveMe | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [ready, setReady] = useState(false);

  const load = useCallback(async () => {
    try {
      const data = await getDriveMe(readToken());
      setMe(data);
      setError(null);
    } catch (e) {
      setError(friendlyError(e instanceof Error ? e.message : null, '오늘 상태를 불러오지 못했어요. 잠시 뒤에 다시 해 주세요'));
    }
  }, []);

  useEffect(() => {
    let token: string | null = null;
    try {
      token = localStorage.getItem('authToken');
    } catch {
      token = null;
    }
    if (!token) {
      // 차량 QR로 들어왔다면 로그인하는 동안 토큰을 잃지 않게 담아 둔다
      try {
        const v = new URLSearchParams(window.location.search).get('v');
        if (v) sessionStorage.setItem(V_KEY, v);
      } catch {
        // 저장이 막혀도 로그인은 보낸다
      }
      router.replace(loginPathFor('/drive'));
      return;
    }
    setReady(true);
    void load();
  }, [router, load]);

  const { busy, note, setNote, check } = useDriveActions(me, load);

  if (!ready) return <main className={styles.page}><Loading size="inline" label="불러오는 중..." /></main>;

  const anyMethod = me ? me.methods.home || me.methods.photo || me.methods.free || me.methods.trip || (me.methods.vehicleQr && !!me.vehicle) : false;

  return (
    <main className={styles.page}>
      <div className={styles.wrap}>
        <div className={styles.head}>
          <Image src="/images/carev-favicon.png" alt="케어브이" width={32} height={32} style={{ borderRadius: 'var(--radius-inner)' }} />
          <Heading level={1}>송영 출퇴근</Heading>
        </div>

        {error && (
          <Card padding={4}>
            <div className={styles.stack}>
              <Text type="body">{error}</Text>
              <div className={styles.actions}>
                <Button label="다시 불러오기" variant="secondary" onClick={() => void load()} />
              </div>
            </div>
          </Card>
        )}

        {!me && !error && <Loading size="inline" label="오늘 상태를 불러오는 중..." />}

        {me && (
          <>
            <StatusCard me={me} />
            <VehicleCard me={me} busy={busy} note={note} check={check} />
            {me.methods.trip && <DriveTripCard me={me} reload={load} onNote={setNote} note={note} />}
            {me.methods.home && <HomeCard me={me} busy={busy} note={note} check={check} onRegistered={load} />}
            {me.methods.photo && <PhotoCard me={me} busy={busy} note={note} check={check} />}
            {me.methods.free && <FreeCard me={me} busy={busy} note={note} check={check} />}
            {!anyMethod && (
              <Card padding={4}>
                <EmptyState isCompact title="지금 쓸 수 있는 방식이 없어요" description="관리자에게 송영 출퇴근 방식을 켜 달라고 말씀해 주세요." />
              </Card>
            )}
          </>
        )}
      </div>
    </main>
  );
}
