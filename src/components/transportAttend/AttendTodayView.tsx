'use client';

/** 오늘 보기 — 날짜 넘기기, 지도(센터 원·댁 점·운행 선·찍은 점), 찍은 기록, 운행 목록과 '운행일지로 옮기기'. */
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Button } from '@astryxdesign/core/Button';
import { Card } from '@astryxdesign/core/Card';
import { EmptyState } from '@astryxdesign/core/EmptyState';
import { Heading } from '@astryxdesign/core/Heading';
import { Icon } from '@astryxdesign/core/Icon';
import { IconButton } from '@astryxdesign/core/IconButton';
import { Text } from '@astryxdesign/core/Text';
import { FiChevronLeft, FiChevronRight } from 'react-icons/fi';
import { Chip, ErrorBanner } from '@/components/lab/LabUi';
import { Loading } from '@/components/Loading';
import { RefreshButton } from '@/components/ui/RefreshButton';
import { seoulToday, shiftDate, weekdayOf, formatDistance } from '@/lib/attendanceDisplay';
import { getAttendDay, getAttendTrip } from '@/lib/lab/labApi';
import { ATTEND_METHOD_LABEL, directionLabel, resultReason } from '@/lib/lab/transportAttendText';
import type { AttendDay, AttendSettings, CheckRow, TripDetail, TripSummary } from '@/lib/lab/transportAttendTypes';
import { errorText } from '@/components/lab/labFormat';
import MapLegend from '@/components/map/MapLegend';
import TransportMapLazy from '@/components/map/TransportMapLazy';
import { TRIP_COLOR_TOKENS, type MapCheck, type MapHome, type MapTrip } from '@/components/map/mapTypes';
import AttendPhotoDialog from './AttendPhotoDialog';
import AttendTripConvertDialog from './AttendTripConvertDialog';
import styles from './TransportAttend.module.css';

function dayLabel(date: string): string {
  const [, m, d] = date.split('-');
  return `${Number(m)}월 ${Number(d)}일 (${weekdayOf(date)})`;
}

export default function AttendTodayView({ settings }: { settings: AttendSettings }) {
  const today = seoulToday();
  const [date, setDate] = useState(today);
  const [day, setDay] = useState<AttendDay | null>(null);
  const [details, setDetails] = useState<Record<number, TripDetail>>({});
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [selectedTrip, setSelectedTrip] = useState<number | null>(null);
  const [photoFor, setPhotoFor] = useState<CheckRow | null>(null);
  const [convertFor, setConvertFor] = useState<TripSummary | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const d = await getAttendDay(date);
      setDay(d);
      setSelectedTrip(null);
      const got = await Promise.all(d.trips.map((t) => getAttendTrip(t.id).catch(() => null)));
      const next: Record<number, TripDetail> = {};
      got.forEach((g) => {
        if (g) next[g.id] = g;
      });
      setDetails(next);
    } catch (e) {
      setError(errorText(e, '그날 기록을 불러오지 못했어요'));
    } finally {
      setLoading(false);
    }
  }, [date]);

  useEffect(() => {
    void load();
  }, [load]);

  const memberColor = useMemo(() => {
    const ids = [...new Set((day?.trips ?? []).map((t) => t.memberId))];
    return new Map(ids.map((id, i) => [id, TRIP_COLOR_TOKENS[i % TRIP_COLOR_TOKENS.length]]));
  }, [day]);

  const center = day?.center ?? settings.center;
  const mapHomes: MapHome[] = useMemo(
    () => (day?.homes ?? []).filter((h) => h.latitude != null && h.longitude != null).map((h) => ({ id: h.elderlyId, at: [h.latitude as number, h.longitude as number], label: `${h.elderlyName} 댁` })),
    [day],
  );
  const mapChecks: MapCheck[] = useMemo(
    () =>
      (day?.checks ?? [])
        .filter((c) => c.latitude != null && c.longitude != null)
        .map((c) => ({ id: c.id, at: [c.latitude as number, c.longitude as number], ok: c.ok, label: `${c.at} ${c.memberName} ${c.mode === 'IN' ? '출근' : '퇴근'}${c.ok ? '' : ' (안 됨)'}` })),
    [day],
  );
  const mapTrips: MapTrip[] = useMemo(
    () =>
      (day?.trips ?? []).map((t) => {
        const d = details[t.id];
        return {
          id: t.id,
          colorToken: memberColor.get(t.memberId) ?? TRIP_COLOR_TOKENS[0],
          points: d ? d.points.map((p) => [p[0], p[1]] as [number, number]) : [],
          start: t.start,
          end: t.end,
          highlighted: selectedTrip === t.id,
          dimmed: selectedTrip !== null && selectedTrip !== t.id,
          stops: d ? d.stops.filter((s) => s.latitude != null && s.longitude != null).map((s) => ({ at: [s.latitude as number, s.longitude as number] as [number, number], label: `${s.kind === 'BOARD' ? '태움' : '내림'} · ${s.elderlyName}` })) : [],
        };
      }),
    [day, details, memberColor, selectedTrip],
  );
  const mapCenter = center ? { at: [center.latitude, center.longitude] as [number, number], radiusM: center.radiusM, label: center.label } : null;
  const hasMapContent = !!mapCenter || mapHomes.length + mapChecks.length + mapTrips.length > 0;

  return (
    <div className={`${styles.stack} ${styles.todayRoot}`}>
      <div className={styles.row}>
        <div className={styles.dateBar} role="group" aria-label="날짜 이동">
          <IconButton label="전날" tooltip="전날" variant="ghost" icon={<Icon icon={FiChevronLeft} size="sm" />} onClick={() => setDate((d) => shiftDate(d, -1))} />
          <span className={styles.dateLabel}>
            <Text type="label" hasTabularNumbers>
              {dayLabel(date)}
            </Text>
          </span>
          <IconButton label="다음날" tooltip="다음날" variant="ghost" icon={<Icon icon={FiChevronRight} size="sm" />} isDisabled={date >= today} onClick={() => setDate((d) => shiftDate(d, 1))} />
        </div>
        {date !== today && <Button label="오늘" size="sm" variant="secondary" onClick={() => setDate(today)} />}
        <span className={styles.spacer}>
          <RefreshButton onRefresh={load} label="다시 불러오기" />
        </span>
      </div>

      {error && <ErrorBanner message={error} onRetry={() => void load()} />}
      {loading && !day ? (
        <Loading size="inline" label="그날 기록을 불러오는 중..." />
      ) : day ? (
        <div className={styles.todayGrid}>
          <div className={styles.todaySide}>
            <Card padding={4}>
              <div className={styles.stack}>
                <div className={styles.row}>
                  <Heading level={3}>지도</Heading>
                  <Text type="supporting" color="secondary">
                    {center ? `센터 원은 반경 ${formatDistance(center.radiusM)}예요.` : '센터 위치가 아직 없어요. 출퇴근 관리의 장소 설정에서 정해 주세요.'}
                  </Text>
                </div>
                {hasMapContent ? (
                  <>
                    <TransportMapLazy center={mapCenter} homes={mapHomes} trips={mapTrips} checks={mapChecks} fitKey={`${date}:${selectedTrip ?? 'all'}:${Object.keys(details).length}`} ariaLabel="송영 출퇴근 지도" height={380} />
                    <MapLegend items={['center', 'home', 'trip', 'checkOk', 'checkFail']} />
                  </>
                ) : (
                  <EmptyState isCompact title="지도에 보여 줄 위치가 없어요" description="센터 위치나 어르신 댁이 정해지면 여기에 나와요." />
                )}
              </div>
            </Card>

            <Card padding={0}>
              <div style={{ padding: 'var(--spacing-4) var(--spacing-4) var(--spacing-2)' }}>
                <Heading level={3}>송영 운행</Heading>
              </div>
              {day.trips.length === 0 ? (
                <div style={{ padding: 'var(--spacing-4)' }}>
                  <EmptyState isCompact title="이날 송영 운행이 없어요" description="기사가 송영 출발을 누르면 운행과 지나간 길이 여기 남아요." />
                </div>
              ) : (
                <ul className={styles.list}>
                  {day.trips.map((t) => (
                    <TripLine
                      key={t.id}
                      trip={t}
                      colorToken={memberColor.get(t.memberId) ?? TRIP_COLOR_TOKENS[0]}
                      selected={selectedTrip === t.id}
                      onSelect={() => setSelectedTrip((cur) => (cur === t.id ? null : t.id))}
                      onConvert={() => setConvertFor(t)}
                    />
                  ))}
                </ul>
              )}
            </Card>
          </div>

          <div className={styles.todayRecords}>
            <Card padding={0}>
              <div style={{ padding: 'var(--spacing-4) var(--spacing-4) var(--spacing-2)' }}>
                <Heading level={3}>찍은 기록</Heading>
              </div>
              {day.checks.length === 0 ? (
                <div style={{ padding: 'var(--spacing-4)' }}>
                  <EmptyState isCompact title="이날 찍은 기록이 없어요" description="기사가 carev.kr/drive에서 출퇴근을 누르면 성공과 실패가 모두 여기 남아요." />
                </div>
              ) : (
                <ul className={styles.list}>
                  {day.checks.map((c) => (
                    <CheckLine key={c.id} row={c} onPhoto={() => setPhotoFor(c)} />
                  ))}
                </ul>
              )}
            </Card>
          </div>
        </div>
      ) : null}

      {photoFor && <AttendPhotoDialog check={photoFor} onClose={() => setPhotoFor(null)} />}
      {convertFor && <AttendTripConvertDialog trip={convertFor} detail={details[convertFor.id] ?? null} onClose={() => setConvertFor(null)} />}
    </div>
  );
}

function CheckLine({ row, onPhoto }: { row: CheckRow; onPhoto: () => void }) {
  // 이미 출근해 있었던 줄은 실패가 아니라 흐리게만 보인다
  const already = row.result === 'ALREADY_IN';
  const failed = !row.ok && !already;
  const muted = failed || already;
  const tripMark = row.result === 'TRIP_START' ? '송영 출발' : row.result === 'TRIP_END' ? '송영 끝' : null;
  const chip = tripMark ?? (row.mode === 'IN' ? '출근' : '퇴근');
  const reason = failed ? `안 됨 · ${resultReason(row.result)}` : already ? resultReason(row.result) : '';
  // 서버 detail에 거리가 이미 들어 있으면(예: '센터에서 14.2km') 다시 붙이지 않는다
  const dist = row.distanceM != null && !row.detail ? formatDistance(row.distanceM) : '';
  const meta = [reason, row.detail, dist, row.locationSource === 'PHOTO' ? '사진 위치' : ''].filter(Boolean).join(' · ');
  return (
    <li className={`${styles.item} ${muted ? styles.itemFailed : ''}`}>
      <span className={styles.time}>
        <Text type="label" hasTabularNumbers color={muted ? 'secondary' : undefined}>
          {row.at}
        </Text>
      </span>
      <div className={styles.itemMain}>
        <div className={styles.row}>
          <Text type="label" color={muted ? 'secondary' : undefined}>
            {row.memberName}
          </Text>
          <Chip tone={muted ? 'neutral' : tripMark ? 'info' : row.mode === 'IN' ? 'ok' : 'info'} label={chip} />
          <Text type="supporting" color="secondary">
            {ATTEND_METHOD_LABEL[row.method]}
          </Text>
        </div>
        {meta && (
          <Text type="supporting" color="secondary">
            {meta}
          </Text>
        )}
      </div>
      {row.hasPhoto && <Button label="사진 보기" size="sm" variant="ghost" onClick={onPhoto} />}
    </li>
  );
}

function TripLine({ trip, colorToken, selected, onSelect, onConvert }: { trip: TripSummary; colorToken: string; selected: boolean; onSelect: () => void; onConvert: () => void }) {
  return (
    <li className={styles.item}>
      <button type="button" className={styles.pick} aria-pressed={selected} onClick={onSelect}>
        <span className={styles.row}>
          <span className={styles.swatch} style={{ color: `var(${colorToken})` }} aria-hidden="true" />
          <Text type="label">{trip.memberName}</Text>
          <Chip tone={trip.active ? 'warn' : 'neutral'} label={trip.active ? '운행 중' : `${directionLabel(trip.direction)} 끝`} />
          {trip.active && <Text type="supporting" color="secondary">{directionLabel(trip.direction)}</Text>}
        </span>
        <Text type="supporting" color="secondary" hasTabularNumbers>
          {trip.startedAt}
          {trip.endedAt ? ` ~ ${trip.endedAt}` : ' ~'} · {trip.vehicleNo ?? '차량 안 고름'} · {formatDistance(trip.distanceM)} · 점 {trip.pointCount}개 · 태움·내림 {trip.stopCount}번
        </Text>
      </button>
      <Button label="운행일지로 옮기기" size="sm" variant="secondary" isDisabled={trip.active} onClick={onConvert} />
    </li>
  );
}
