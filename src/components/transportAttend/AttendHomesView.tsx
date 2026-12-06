'use client';

/** 어르신 댁 보기 — 위치 등록 목록(검색·등록됨/아직)과 지도. 목록에서 고른 뒤 지도를 누르면 그 자리로 저장한다. */
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Button } from '@astryxdesign/core/Button';
import { Card } from '@astryxdesign/core/Card';
import { EmptyState } from '@astryxdesign/core/EmptyState';
import { Heading } from '@astryxdesign/core/Heading';
import { SegmentedControlItem } from '@astryxdesign/core/SegmentedControl';
import { Text } from '@astryxdesign/core/Text';
import { TextInput } from '@astryxdesign/core/TextInput';
import { SegmentedControl } from '@/components/ui/SlidingSegmentedControl';
import { Chip, ErrorBanner, LabConfirm, useNotify } from '@/components/lab/LabUi';
import { Loading } from '@/components/Loading';
import { errorText } from '@/components/lab/labFormat';
import { useRecordsLoader } from '@/components/labRecords/useRecordsLoader';
import { deleteAttendHome, geocodeReady, listAttendHomes, setAttendHome } from '@/lib/lab/labApi';
import type { AttendSettings, HomeRow } from '@/lib/lab/transportAttendTypes';
import MapLegend from '@/components/map/MapLegend';
import TransportMapLazy from '@/components/map/TransportMapLazy';
import AddressSearch from './AddressSearch';
import type { MapHome } from '@/components/map/mapTypes';
import styles from './TransportAttend.module.css';

type Filter = 'ALL' | 'DONE' | 'TODO';
const SOURCE_LABEL = { DRIVER: '기사가 등록', TRIP: '송영 중 배움', ADMIN: '관리자가 찍음' } as const;

function whenText(h: HomeRow): string {
  if (!h.registered) return '아직 위치가 없어요';
  const at = h.setAt ? h.setAt.replace('T', ' ').slice(5, 16).replace('-', '/') : '';
  return [h.setByName, at, h.source ? SOURCE_LABEL[h.source] : null].filter(Boolean).join(' · ');
}

export default function AttendHomesView({ settings, onChanged }: { settings: AttendSettings; onChanged: () => void }) {
  const notify = useNotify();
  const load = useCallback(() => listAttendHomes(), []);
  const homes = useRecordsLoader(load, '어르신 댁 목록을 불러오지 못했어요', [] as HomeRow[]);
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<Filter>('ALL');
  const [selected, setSelected] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  // 주소 찾기는 서버에 카카오 키가 있을 때만 보인다
  const [canSearch, setCanSearch] = useState(false);
  const [focus, setFocus] = useState<{ at: [number, number] } | null>(null);
  useEffect(() => {
    let alive = true;
    void geocodeReady().then((ok) => alive && setCanSearch(ok));
    return () => {
      alive = false;
    };
  }, []);

  const rows = homes.data;
  const current = rows.find((r) => r.elderlyId === selected) ?? null;
  const shown = useMemo(() => {
    const t = query.trim();
    return rows.filter((r) => (filter === 'ALL' || (filter === 'DONE') === r.registered) && (!t || r.elderlyName.includes(t)));
  }, [rows, query, filter]);
  const done = rows.filter((r) => r.registered).length;

  const mapHomes: MapHome[] = useMemo(
    () => rows.filter((r) => r.registered && r.latitude != null && r.longitude != null).map((r) => ({ id: r.elderlyId, at: [r.latitude as number, r.longitude as number], label: `${r.elderlyName} 댁`, selected: r.elderlyId === selected })),
    [rows, selected],
  );

  const place = useCallback(
    async (lat: number, lng: number) => {
      if (selected === null || busy) return;
      setBusy(true);
      try {
        await setAttendHome(selected, Number(lat.toFixed(7)), Number(lng.toFixed(7)));
        notify('댁 위치를 저장했어요', 'success');
        await homes.reload();
        onChanged();
      } catch (e) {
        notify(errorText(e, '댁 위치를 저장하지 못했어요'), 'error');
      } finally {
        setBusy(false);
      }
    },
    [selected, busy, homes, notify, onChanged],
  );

  const remove = async () => {
    if (selected === null || busy) return;
    setBusy(true);
    try {
      await deleteAttendHome(selected);
      notify('댁 위치를 지웠어요', 'success');
      setConfirmDelete(false);
      await homes.reload();
      onChanged();
    } catch (e) {
      notify(errorText(e, '댁 위치를 지우지 못했어요'), 'error');
    } finally {
      setBusy(false);
    }
  };

  const center = settings.center ? { at: [settings.center.latitude, settings.center.longitude] as [number, number], radiusM: settings.center.radiusM, label: settings.center.label } : null;

  return (
    <div className={styles.stack}>
      {homes.error && <ErrorBanner message={homes.error} onRetry={() => void homes.reload()} />}
      <Text type="supporting" color="secondary">
        어르신 댁 {done}곳 / 전체 {rows.length || settings.elderCount}명. 목록에서 어르신을 고른 뒤 지도에서 댁 자리를 누르면 저장돼요. 기사가 댁 앞에서 등록하거나 송영 중 태움·내림을 누를 때도 모여요.
      </Text>

      <div className={styles.twoColList}>
        <Card padding={0} height="100%">
          <div className={styles.homeListCol}>
            <div className={styles.stack} style={{ padding: 'var(--spacing-3) var(--spacing-4)' }}>
              {/* 검색칸은 줄을 꽉 채운다 */}
              <TextInput label="어르신 찾기" isLabelHidden placeholder="어르신 이름으로 찾기" value={query} onChange={setQuery} />
              <SegmentedControl label="등록 상태" value={filter} onChange={(v) => v && setFilter(v as Filter)}>
                <SegmentedControlItem value="ALL" label="전체" />
                <SegmentedControlItem value="DONE" label={`등록됨 ${done}`} />
                <SegmentedControlItem value="TODO" label={`아직 ${rows.length - done}`} />
              </SegmentedControl>
            </div>
            {homes.isLoading && rows.length === 0 ? (
              <div style={{ padding: 'var(--spacing-4)' }}>
                <Loading size="inline" label="불러오는 중..." />
              </div>
            ) : shown.length === 0 ? (
              <div style={{ padding: 'var(--spacing-4)' }}>
                <EmptyState isCompact title="맞는 어르신이 없어요" description="이름이나 등록 상태를 바꿔 보세요." />
              </div>
            ) : (
              <div className={styles.homeScroll}>
                {shown.map((r) => (
                  <button key={r.elderlyId} type="button" className={styles.homeButton} aria-pressed={selected === r.elderlyId} onClick={() => setSelected((cur) => (cur === r.elderlyId ? null : r.elderlyId))}>
                    <span className={styles.itemMain}>
                      <Text type="label">{r.elderlyName}</Text>
                      <Text type="supporting" color="secondary">{whenText(r)}</Text>
                    </span>
                    <Chip tone={r.registered ? 'ok' : 'neutral'} label={r.registered ? '등록됨' : '아직'} />
                  </button>
                ))}
              </div>
            )}
          </div>
        </Card>

        <Card padding={4}>
          <div className={styles.stack}>
            <div className={styles.row}>
              <Heading level={3}>{current ? `${current.elderlyName} 댁` : '지도'}</Heading>
              {current?.registered && (
                <span className={styles.spacer}>
                  <Button label="위치 지우기" size="sm" variant="secondary" isDisabled={busy} onClick={() => setConfirmDelete(true)} />
                </span>
              )}
            </div>
            <Text type="supporting" color="secondary">
              {current ? (current.registered ? '지도에서 다른 자리를 누르면 위치가 바뀌어요.' : '지도에서 댁 자리를 눌러 주세요.') : '목록에서 어르신을 먼저 골라 주세요.'}
            </Text>
            {canSearch && selected !== null && (
              <AddressSearch
                key={selected}
                isDisabled={busy}
                onPick={(r) => {
                  setFocus({ at: [r.latitude, r.longitude] });
                  void place(r.latitude, r.longitude);
                }}
              />
            )}
            <TransportMapLazy center={center} focus={focus} homes={mapHomes} fitKey={`homes:${selected ?? 'none'}:${mapHomes.length}`} onMapClick={selected !== null ? (lat, lng) => void place(lat, lng) : undefined} ariaLabel="어르신 댁 지도" height={440} />
            <MapLegend items={['center', 'home', 'selectedHome']} />
          </div>
        </Card>
      </div>

      <LabConfirm
        isOpen={confirmDelete}
        title={`${current?.elderlyName ?? ''} 어르신 댁 위치를 지울까요?`}
        description="지워도 다시 찍거나 기사가 새로 등록할 수 있어요."
        actionLabel="지우기"
        isLoading={busy}
        onConfirm={() => void remove()}
        onClose={() => setConfirmDelete(false)}
      />
    </div>
  );
}
