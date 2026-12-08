'use client';

/** 어르신 댁 위치 — 목록(이름·주소·상태 배지)과 지도. 목록에서 고른 뒤 지도를 누르거나 주소를 찾아 위치를 정한다. */
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Card } from '@astryxdesign/core/Card';
import { VStack, HStack } from '@astryxdesign/core/Stack';
import { Text } from '@astryxdesign/core/Text';
import { Heading } from '@astryxdesign/core/Heading';
import { Button } from '@astryxdesign/core/Button';
import { Badge } from '@astryxdesign/core/Badge';
import { Banner } from '@astryxdesign/core/Banner';
import { EmptyState } from '@astryxdesign/core/EmptyState';
import { TextInput } from '@astryxdesign/core/TextInput';
import { SegmentedControlItem } from '@astryxdesign/core/SegmentedControl';
import { SegmentedControl } from '@/components/ui/SlidingSegmentedControl';

import { Loading } from '@/components/Loading';
import { useConfirm } from '@/components/ConfirmDialog';
import MapLegend from '@/components/map/MapLegend';
import TransportMapLazy from '@/components/map/TransportMapLazy';
import type { MapHome } from '@/components/map/mapTypes';
import { AddressSearchBox } from '@/components/attendance/AddressSearchBox';
import { ElderAddressImportDialog } from '@/components/attendance/ElderAddressImportDialog';
import {
  getHomeLocations, setHomeLocation, deleteHomeLocation, geocodeHomeLocations, getAttendanceSite,
  type HomeLocations, type HomeLocationRow, type AttendanceSite,
} from '@/lib/apiService';
import {
  homeCountText, homeSourceLabel, homeSourceVariant, hasHomeLocation, filterHomes, geocodeResultText, type HomeFilter,
} from '@/lib/attendanceHome';
import { formatListDateTime } from '@/lib/formatDate';
import styles from './AttendanceHome.module.css';

interface Props {
  onNotification: (message: string, type: 'success' | 'error' | 'info') => void;
}

function whenText(r: HomeLocationRow): string {
  if (!hasHomeLocation(r)) return r.address ? r.address : '주소도 위치도 없어요';
  const by = [r.setBy, r.setAt ? formatListDateTime(r.setAt) : ''].filter(Boolean).join(' · ');
  return [r.address, by].filter(Boolean).join(' · ') || '위치가 있어요';
}

export function AttendanceHomeLocations({ onNotification }: Props) {
  const { confirm, ConfirmContainer } = useConfirm();
  const [data, setData] = useState<HomeLocations | null>(null);
  const [site, setSite] = useState<AttendanceSite | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<HomeFilter>('ALL');
  const [selected, setSelected] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const [bulkBusy, setBulkBusy] = useState(false);
  const [focus, setFocus] = useState<{ at: [number, number] } | null>(null);
  const [importOpen, setImportOpen] = useState(false);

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
      selected: r.elderlyId === selected,
    })),
    [rows, selected],
  );

  const center = site?.configured && site.latitude != null && site.longitude != null
    ? { at: [site.latitude, site.longitude] as [number, number], radiusM: site.radiusM, label: site.addressLabel }
    : null;

  const choose = (r: HomeLocationRow) => {
    setSelected((cur) => (cur === r.elderlyId ? null : r.elderlyId));
    if (hasHomeLocation(r) && selected !== r.elderlyId) setFocus({ at: [r.latitude as number, r.longitude as number] });
  };

  const place = useCallback(async (lat: number, lng: number) => {
    if (selected === null || busy) return;
    setBusy(true);
    try {
      await setHomeLocation(selected, Number(lat.toFixed(7)), Number(lng.toFixed(7)));
      onNotification(`${current?.name ?? '어르신'} 댁 위치를 저장했어요`, 'success');
      await load();
    } catch (e) {
      onNotification(e instanceof Error ? e.message : '댁 위치를 저장하지 못했어요', 'error');
    } finally {
      setBusy(false);
    }
  }, [selected, busy, current, load, onNotification]);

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
      onNotification('댁 위치를 지웠어요', 'success');
      await load();
    } catch (e) {
      onNotification(e instanceof Error ? e.message : '댁 위치를 지우지 못했어요', 'error');
    } finally {
      setBusy(false);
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
        <Card padding={0} height="100%">
          <div className={styles.listCol}>
            <div className={styles.listHead}>
              {/* 찾기 칸은 줄을 꽉 채운다 */}
              <TextInput
                label="어르신 찾기"
                isLabelHidden
                placeholder="이름이나 주소로 찾기"
                value={query}
                onChange={setQuery}
                
              />
              <SegmentedControl label="위치 상태" value={filter} onChange={(v) => v && setFilter(v as HomeFilter)}>
                <SegmentedControlItem value="ALL" label="전체" />
                <SegmentedControlItem value="NONE" label={`위치 없음 ${total - located}`} />
                <SegmentedControlItem value="HAS" label={`위치 있음 ${located}`} />
              </SegmentedControl>
            </div>
            {shown.length === 0 ? (
              <div style={{ padding: 'var(--spacing-4)' }}>
                <EmptyState isCompact title="맞는 어르신이 없어요" description="이름이나 위치 상태를 바꿔 보세요." />
              </div>
            ) : (
              <div className={styles.listScroll}>
                {shown.map((r) => {
                  const has = hasHomeLocation(r);
                  return (
                    <button key={r.elderlyId} type="button" className={styles.homeRow} aria-pressed={selected === r.elderlyId} onClick={() => choose(r)}>
                      <span className={styles.homeMain}>
                        <Text type="label">{r.name}</Text>
                        <Text type="supporting" color="secondary" maxLines={1}>{whenText(r)}</Text>
                      </span>
                      <Badge variant={homeSourceVariant(r.source, has)} label={homeSourceLabel(r.source, has)} />
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        </Card>

        <Card padding={4}>
          <VStack gap={3}>
            <HStack hAlign="between" vAlign="center" gap={2}>
              <Heading level={3}>{current ? `${current.name} 댁` : '지도'}</Heading>
              {current && hasHomeLocation(current) && (
                <Button label="위치 지우기" size="sm" variant="secondary" isDisabled={busy} onClick={remove} />
              )}
            </HStack>
            <Text type="supporting" color="secondary">
              {current
                ? hasHomeLocation(current) ? '지도에서 다른 자리를 누르면 위치가 바뀌어요.' : '지도에서 댁 자리를 누르거나 아래에서 주소를 찾아 주세요.'
                : '목록에서 어르신을 먼저 골라 주세요.'}
            </Text>
            {current && (
              <AddressSearchBox
                key={selected}
                isDisabled={busy}
                onPick={(r) => {
                  setFocus({ at: [r.latitude, r.longitude] });
                  void place(r.latitude, r.longitude);
                }}
              />
            )}
            <TransportMapLazy
              center={center}
              focus={focus}
              homes={mapHomes}
              fitKey={`homes:${selected ?? 'none'}:${mapHomes.length}`}
              onMapClick={selected !== null ? (lat, lng) => void place(lat, lng) : undefined}
              ariaLabel="어르신 댁 지도"
              height={420}
            />
            <MapLegend items={center ? ['center', 'home', 'selectedHome'] : ['home', 'selectedHome']} />
          </VStack>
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
