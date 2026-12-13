'use client';

/** 어르신 댁 위치 — 목록(이름·주소·상태 배지)과 지도. 목록에서 고른 뒤 지도를 누르거나 주소를 찾아 위치를 정한다. */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Card } from '@astryxdesign/core/Card';
import { VStack, HStack } from '@astryxdesign/core/Stack';
import { Text } from '@astryxdesign/core/Text';
import { Heading } from '@astryxdesign/core/Heading';
import { Button } from '@astryxdesign/core/Button';
import { Banner } from '@astryxdesign/core/Banner';

import { Loading } from '@/components/Loading';
import { useConfirm } from '@/components/ConfirmDialog';
import MapLegend from '@/components/map/MapLegend';
import TransportMapLazy from '@/components/map/TransportMapLazy';
import type { MapHome } from '@/components/map/mapTypes';
import { HomeLocationList } from '@/components/attendance/HomeLocationList';
import { AddressSearchBox } from '@/components/attendance/AddressSearchBox';
import { ElderAddressImportDialog } from '@/components/attendance/ElderAddressImportDialog';
import {
  getHomeLocations, setHomeLocation, deleteHomeLocation, geocodeHomeLocations, getAttendanceSite,
  type HomeLocations, type HomeLocationRow, type AttendanceSite,
} from '@/lib/apiService';
import {
  homeCountText, hasHomeLocation, filterHomes, geocodeResultText, homeAddressText, homeAddressPlain, homeSetLine, kakaoMapLink,
  type HomeFilter,
} from '@/lib/attendanceHome';
import { formatListDateTime } from '@/lib/formatDate';
import styles from './AttendanceHome.module.css';

interface Props {
  onNotification: (message: string, type: 'success' | 'error' | 'info') => void;
}

/** 저장 뒤 '되돌리기'에 쓰는 이전 자리 */
interface LastChange { elderlyId: number; name: string; prev: { lat: number; lng: number } | null }

const UNDO_MS = 20_000;

export function AttendanceHomeLocations({ onNotification }: Props) {
  const { confirm, ConfirmContainer } = useConfirm();
  const [data, setData] = useState<HomeLocations | null>(null);
  const [site, setSite] = useState<AttendanceSite | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<HomeFilter>('ALL');
  const [selected, setSelected] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  // 탭을 바꿔 떠난 뒤에 끝난 저장이 상태·알림을 건드리지 않게
  const alive = useRef(true);
  useEffect(() => { alive.current = true; return () => { alive.current = false; }; }, []);
  const notify: Props['onNotification'] = useCallback((m, t) => { if (alive.current) onNotification(m, t); }, [onNotification]);
  const [bulkBusy, setBulkBusy] = useState(false);
  const [focus, setFocus] = useState<{ at: [number, number] } | null>(null);
  const [importOpen, setImportOpen] = useState(false);
  // 지도를 눌러 고른 자리 — '이 자리로 저장'을 눌러야 저장된다
  const [pending, setPending] = useState<{ lat: number; lng: number } | null>(null);
  const [fitTick, setFitTick] = useState(0);
  const [lastChange, setLastChange] = useState<LastChange | null>(null);

  const load = useCallback(async () => {
    try {
      setData(await getHomeLocations());
      setError(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : '어르신 댁 목록을 불러오지 못했어요');
    }
  }, []);

  useEffect(() => { void load(); }, [load]);
  // 센터 위치는 지도에 같이 보여 줄 뿐이라 못 받아도 괜찮다
  useEffect(() => {
    let alive = true;
    getAttendanceSite().then((s) => { if (alive) setSite(s); }).catch(() => undefined);
    return () => { alive = false; };
  }, []);

  // '되돌리기'는 잠깐만 보인다
  useEffect(() => {
    if (!lastChange) return;
    const t = window.setTimeout(() => setLastChange(null), UNDO_MS);
    return () => window.clearTimeout(t);
  }, [lastChange]);

  const rows = useMemo(() => data?.rows ?? [], [data]);
  const current = rows.find((r) => r.elderlyId === selected) ?? null;
  const shown = useMemo(() => filterHomes(rows, query, filter), [rows, query, filter]);
  const located = data?.located ?? rows.filter(hasHomeLocation).length;
  const missingNames = useMemo(() => rows.filter((r) => !hasHomeLocation(r)).map((r) => r.name), [rows]);
  const total = data?.total ?? rows.length;

  const mapHomes: MapHome[] = useMemo(
    () => rows.filter(hasHomeLocation).map((r) => ({
      id: r.elderlyId,
      at: [r.latitude as number, r.longitude as number] as [number, number],
      label: `${r.name} 댁`,
      name: r.name,
      address: homeAddressPlain(r) || null,
      selected: r.elderlyId === selected,
    })),
    [rows, selected],
  );

  // 기관 이름 — 로그인 때 저장된 값, 없으면 '센터'
  const orgName = useMemo(() => { try { return window.localStorage.getItem('companyName') || '센터'; } catch { return '센터'; } }, []);

  const center = site?.configured && site.latitude != null && site.longitude != null
    ? { at: [site.latitude, site.longitude] as [number, number], radiusM: site.radiusM, label: orgName }
    : null;

  const choose = (r: HomeLocationRow) => {
    if (busy) return; // 저장 중에 다른 어르신을 고르면 끝난 저장이 새 임시 핀을 지운다
    setPending(null);
    setSelected((cur) => (cur === r.elderlyId ? null : r.elderlyId));
    if (hasHomeLocation(r) && selected !== r.elderlyId) setFocus({ at: [r.latitude as number, r.longitude as number] });
  };

  // 지도의 점을 눌러 그 어르신을 고른다 — 목록에서 거른 탓에 줄이 안 보이면 거르기를 푼다
  const chooseOnMap = useCallback((id: number) => {
    if (busy) return;
    setPending(null);
    setSelected(id);
    setFilter('ALL');
    setQuery('');
  }, [busy]);

  const place = useCallback(async (lat: number, lng: number) => {
    if (selected === null || busy || !current) return;
    const prev = hasHomeLocation(current) ? { lat: current.latitude as number, lng: current.longitude as number } : null;
    setBusy(true);
    try {
      await setHomeLocation(selected, Number(lat.toFixed(7)), Number(lng.toFixed(7)));
      if (alive.current) { setPending(null); }
      if (alive.current) setLastChange({ elderlyId: selected, name: current.name, prev });
      notify(`${current.name} 댁 위치를 저장했어요`, 'success');
      await load();
    } catch (e) {
      notify(e instanceof Error ? e.message : '댁 위치를 저장하지 못했어요', 'error');
    } finally {
      if (alive.current) setBusy(false);
    }
  }, [selected, busy, current, load, notify]);

  const undo = async () => {
    if (!lastChange || busy) return;
    const change = lastChange;
    setBusy(true);
    try {
      if (change.prev) await setHomeLocation(change.elderlyId, change.prev.lat, change.prev.lng);
      else await deleteHomeLocation(change.elderlyId);
      if (alive.current) setLastChange(null);
      notify(`${change.name} 댁 위치를 되돌렸어요`, 'success');
      await load();
    } catch (e) {
      notify(e instanceof Error ? e.message : '되돌리지 못했어요', 'error');
    } finally {
      if (alive.current) setBusy(false);
    }
  };

  const remove = async () => {
    if (selected === null || busy || !current) return;
    const ok = await confirm({
      title: `${current.name} 어르신 댁 위치를 지울까요?`,
      message: '지워도 다시 정하거나 직원이 댁 앞에서 새로 등록할 수 있어요.',
      confirmText: '지우기',
      type: 'warning',
    });
    if (!ok) return;
    setBusy(true);
    try {
      await deleteHomeLocation(selected);
      if (alive.current) setLastChange(null);
      notify('댁 위치를 지웠어요', 'success');
      await load();
    } catch (e) {
      notify(e instanceof Error ? e.message : '댁 위치를 지우지 못했어요', 'error');
    } finally {
      if (alive.current) setBusy(false);
    }
  };

  const geocodeAll = async () => {
    setBulkBusy(true);
    try {
      const r = await geocodeHomeLocations();
      onNotification(geocodeResultText(r), r.found > 0 ? 'success' : 'info');
      await load();
    } catch (e) {
      onNotification(e instanceof Error ? e.message : '주소로 위치를 찾지 못했어요', 'error');
    } finally {
      setBulkBusy(false);
    }
  };

  if (error && !data) return <Banner status="error" title="어르신 댁 위치를 불러오지 못했어요" description={error} container="section" />;
  if (!data) return <Loading size="section" label="어르신 댁 목록을 불러오는 중…" />;

  return (
    <VStack gap={3}>
      <HStack hAlign="between" vAlign="center" wrap="wrap" gap={2}>
        <VStack gap={0}>
          <Heading level={3}>어르신 댁 위치</Heading>
          <Text type="supporting" color="secondary">
            {homeCountText(total, located)} · 어르신 주소를 넣으면 위치를 자동으로 찾아요
          </Text>
        </VStack>
        <HStack gap={2} wrap="wrap">
          <Button label="엑셀로 주소 넣기" variant="secondary" size="sm" onClick={() => setImportOpen(true)} />
          <Button label="주소로 한꺼번에 찾기" variant="secondary" size="sm" onClick={geocodeAll} isLoading={bulkBusy} />
        </HStack>
      </HStack>

      <div className={styles.homesGrid}>
        <HomeLocationList
          rows={shown}
          total={total}
          located={located}
          query={query}
          onQuery={setQuery}
          filter={filter}
          onFilter={setFilter}
          selected={selected}
          onChoose={choose}
        />

        <Card padding={0} height="100%">
          <div className={styles.mapCol}>
            <div className={styles.mapHead}>
              <HStack hAlign="between" vAlign="start" gap={2} wrap="wrap">
                <VStack gap={0}>
                  <Heading level={3}>{current ? `${current.name} 댁` : '지도'}</Heading>
                  {current ? (
                    <>
                      <Text type="supporting" color="secondary">{homeAddressText(current)}</Text>
                      {hasHomeLocation(current) && (
                        <Text type="supporting" color="secondary">
                          {homeSetLine(current, current.setAt ? formatListDateTime(current.setAt) : '')}
                        </Text>
                      )}
                    </>
                  ) : (
                    <Text type="supporting" color="secondary">목록이나 지도의 점을 눌러 어르신을 골라 주세요.</Text>
                  )}
                </VStack>
                {current && hasHomeLocation(current) && (
                  <HStack gap={2} wrap="wrap">
                    <Button
                      label="카카오맵에서 보기"
                      variant="secondary"
                      size="sm"
                      onClick={() => window.open(kakaoMapLink(current.name, current.latitude as number, current.longitude as number), '_blank', 'noopener,noreferrer')}
                    />
                    <Button label="위치 지우기" size="sm" variant="secondary" isDisabled={busy} onClick={remove} />
                  </HStack>
                )}
              </HStack>
              {current && (
                <>
                  <Text type="supporting" color="secondary">
                    {hasHomeLocation(current) ? '지도를 누르면 다른 자리로 옮길 수 있어요.' : '지도를 누르거나 주소를 찾아 위치를 정해요.'}
                  </Text>
                  <AddressSearchBox
                    key={selected}
                    isDisabled={busy}
                    onPick={(r) => {
                      setFocus({ at: [r.latitude, r.longitude] });
                      setPending({ lat: r.latitude, lng: r.longitude });
                    }}
                  />
                </>
              )}
            </div>

            <div className={styles.mapWrap}>
              <TransportMapLazy
                center={center}
                focus={focus}
                homes={mapHomes}
                homeLabels
                onHomeClick={chooseOnMap}
                pending={pending && current ? { at: [pending.lat, pending.lng], label: '여기로 정할까요?' } : null}
                fitKey={`homes:${fitTick}`}
                onMapClick={selected !== null && !busy ? (lat, lng) => setPending({ lat, lng }) : undefined}
                ariaLabel="어르신 댁 지도"
                height="100%"
              />
              <div className={styles.mapTools}>
                <Button label="전체 보기" size="sm" variant="secondary" onClick={() => setFitTick((n) => n + 1)} />
              </div>
              {lastChange && !pending && (
                <div className={styles.undoBar} role="status">
                  <Text type="label">{lastChange.name} 댁 위치를 저장했어요</Text>
                  <Button label="되돌리기" size="sm" variant="secondary" isDisabled={busy} onClick={undo} />
                </div>
              )}
              {pending && current && (
                <div className={styles.pendingBar} role="group" aria-label="위치 저장 확인">
                  <Text type="label">{current.name} 댁을 이 자리로 정할까요?</Text>
                  <HStack gap={2}>
                    <Button label="취소" size="sm" variant="secondary" isDisabled={busy} onClick={() => setPending(null)} />
                    <Button label="이 자리로 저장" size="sm" variant="primary" isLoading={busy} onClick={() => void place(pending.lat, pending.lng)} />
                  </HStack>
                </div>
              )}
            </div>
            <div className={styles.mapFoot}>
              <MapLegend items={center ? ['center', 'home', 'selectedHome'] : ['home', 'selectedHome']} />
            </div>
          </div>
        </Card>
      </div>
      <ConfirmContainer />
      <ElderAddressImportDialog
        isOpen={importOpen}
        onClose={() => setImportOpen(false)}
        missingNames={missingNames}
        onSaved={load}
        onNotification={onNotification}
      />
    </VStack>
  );
}

export default AttendanceHomeLocations;
