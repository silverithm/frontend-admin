'use client';

/**
 * 출퇴근 하루 현황 지도 — 그날 찍은 기록이 어느 자리에서 누가 몇 시에 찍었는지.
 *  · 기관 위치(반경 원), 출근·퇴근·확인 대기 핀(종류마다 색, 같은 자리는 숫자 묶음), 어르신 댁 좌표.
 *  · 핀을 누르면 '홍길동 · 출근 08:09 · QR · 기관에서 32m', 옆 목록 줄을 누르면 그 핀으로 간다.
 *  · 거절된 시도(반경 밖 등)는 '거절된 시도 보기'를 켰을 때만, 회색으로.
 * 위치 정보라 서버가 관리자에게만 준다(직원 계정이면 403 → 이 칸은 조용히 숨는다).
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Card } from '@astryxdesign/core/Card';
import { Text } from '@astryxdesign/core/Text';
import { Button } from '@astryxdesign/core/Button';
import { Switch } from '@astryxdesign/core/Switch';
import { Icon } from '@astryxdesign/core/Icon';
import { FiChevronDown, FiChevronUp, FiMapPin, FiX } from 'react-icons/fi';
import TransportMapLazy from '@/components/map/TransportMapLazy';
import type { MapHome, MapScanMarker } from '@/components/map/mapTypes';
import { subheaderClass, subheaderStyle } from '@/components/subheaderStyle';
import { getAttendanceScans } from '@/lib/apiService';
import {
  clusterIdOf, clusterScans, hasPosition, latestScanOf, scanLabel, visibleScans,
  type AttendanceDayMapData, type AttendanceScan,
} from '@/lib/attendanceScanMap';
import styles from './AttendanceDayMap.module.css';

interface Props {
  date: string;
  /** 하루 현황을 새로 받을 때마다 바뀌는 값 — 같이 새로 불러온다 */
  version?: unknown;
  /** 현황 표에서 고른 사람(personId) — 그 사람의 핀으로 가서 강조한다 */
  personKey?: string | null;
  onPickPerson?: (personKey: string | null) => void;
}

const OPEN_KEY = 'attendance-day-map-open';
const KIND_TEXT: Record<AttendanceScan['kind'], string> = { IN: '출근', OUT: '퇴근', PENDING: '확인 대기', NOTICE: '안내', REJECTED: '거절' };

export function AttendanceDayMap({ date, version, personKey, onPickPerson }: Props) {
  const [data, setData] = useState<AttendanceDayMapData | null>(null);
  const [hidden, setHidden] = useState(false);
  const [open, setOpen] = useState(true);
  const [showAttempts, setShowAttempts] = useState(false);
  const [clusterId, setClusterId] = useState<string | null>(null);
  const [focus, setFocus] = useState<{ at: [number, number] } | null>(null);
  const boxRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    try { if (window.localStorage.getItem(OPEN_KEY) === '0') setOpen(false); } catch { /* 저장소를 못 써도 기본값 */ }
  }, []);
  const toggleOpen = () => {
    setOpen((v) => {
      try { window.localStorage.setItem(OPEN_KEY, v ? '0' : '1'); } catch { /* 무시 */ }
      return !v;
    });
  };

  useEffect(() => {
    let alive = true;
    getAttendanceScans(date)
      .then((d) => { if (alive) { setData(d); setHidden(false); } })
      .catch(() => { if (alive) setHidden(true); }); // 관리자가 아니거나 서버가 아직 모르면 칸을 숨긴다
    return () => { alive = false; };
  }, [date, version]);
  useEffect(() => { setClusterId(null); }, [date, showAttempts]);

  const scans = useMemo(() => visibleScans(data?.scans ?? [], showAttempts), [data, showAttempts]);
  const clusters = useMemo(() => clusterScans(scans), [scans]);

  const selectScan = useCallback((s: AttendanceScan) => {
    if (!hasPosition(s)) return;
    setClusterId(clusterIdOf(clusters, s.id));
    setFocus({ at: [s.latitude!, s.longitude!] });
  }, [clusters]);

  // 현황 표에서 사람을 고르면 그 사람의 가장 늦은 핀으로 간다
  // 지도가 접혀 있거나 화면 밖이면 펼치고 보이게 한다(접힘 설정은 그대로 둔다)
  useEffect(() => {
    if (!personKey) return;
    const s = latestScanOf(scans, personKey);
    if (!s) return;
    setOpen(true);
    selectScan(s);
    boxRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }, [personKey, scans, selectScan]);

  const markers: MapScanMarker[] = useMemo(() => clusters.map((c) => ({
    id: c.id,
    at: c.at,
    kind: c.kind,
    count: c.items.length,
    label: c.items.map(scanLabel).join('\n'),
    selected: c.id === clusterId || (!!personKey && c.items.some((s) => s.personKey === personKey)),
    dim: !!personKey && !c.items.some((s) => s.personKey === personKey),
  })), [clusters, clusterId, personKey]);

  const homes: MapHome[] = useMemo(() => (data?.homes ?? []).map((h) => ({
    id: h.elderlyId, at: [h.latitude, h.longitude] as [number, number], label: `${h.elderName} 어르신 댁`,
  })), [data]);

  if (hidden || !data) return null;

  const site = data.site;
  const center = site.configured && site.latitude != null && site.longitude != null
    ? { at: [site.latitude, site.longitude] as [number, number], radiusM: site.radiusM, label: site.addressLabel }
    : null;
  const withPos = scans.filter(hasPosition).length;
  const selected = clusters.find((c) => c.id === clusterId) ?? null;
  const hasAny = data.scans.length > 0;

  return (
    <div ref={boxRef} style={{ scrollMarginTop: 'var(--spacing-4)' }}>
    <Card padding={0} aria-label="출퇴근 지도">
      <div className={`${styles.head} ${subheaderClass}`} style={subheaderStyle}>
        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 'var(--spacing-2)' }}>
          <Icon icon={FiMapPin} size="sm" />
          <Text type="body" weight="semibold">찍은 위치 지도</Text>
          <Text type="supporting">{hasAny ? `기록 ${scans.length}건` : '기록 없음'}</Text>
        </span>
        <span className={styles.headTools}>
          <Button
            label={open ? '지도 접기' : '지도 펼치기'}
            variant="secondary"
            size="sm"
            icon={<Icon icon={open ? FiChevronUp : FiChevronDown} size="sm" />}
            onClick={toggleOpen}
            aria-expanded={open}
          />
        </span>
      </div>

      {open && (
        <>
          {hasAny && (
            <div className={styles.tools}>
              <Switch label="거절된 시도 보기" value={showAttempts} onChange={setShowAttempts} />
            </div>
          )}
          {!hasAny || (withPos === 0 && !center) ? (
            <div className={styles.empty}>
              {hasAny ? '찍은 위치(좌표)가 없는 기록이에요' : '이 날은 찍은 기록이 없어요'}
            </div>
          ) : (
            <div className={styles.body}>
              <div className={styles.mapCol}>
                <TransportMapLazy
                  center={center}
                  homes={homes}
                  markers={markers}
                  onMarkerClick={(id) => setClusterId((cur) => (cur === id ? null : id))}
                  focus={focus}
                  fitKey={`${date}:${showAttempts ? 'all' : 'ok'}:${data.scans.length}`}
                  ariaLabel="출퇴근 찍은 위치 지도"
                  height="100%"
                />
                {selected && (
                  <div className={styles.info} role="status">
                    <div className={styles.infoLines}>
                      {selected.items.map((s) => <Text key={s.id} type="body">{scanLabel(s)}</Text>)}
                    </div>
                    <Button label="닫기" isIconOnly variant="ghost" size="sm" icon={<Icon icon={FiX} size="sm" />} onClick={() => setClusterId(null)} />
                  </div>
                )}
              </div>
              <div className={styles.listCol}>
                {scans.length === 0 ? (
                  <div className={styles.empty}>보일 기록이 없어요 — ‘거절된 시도 보기’를 켜 보세요</div>
                ) : (
                  <ol className={styles.list}>
                    {scans.map((s) => {
                      const pos = hasPosition(s);
                      return (
                        <li key={s.id}>
                          <button
                            type="button"
                            className={styles.row}
                            data-selected={selected?.items.some((i) => i.id === s.id) ? 'true' : 'false'}
                            data-nopos={pos ? 'false' : 'true'}
                            onClick={() => { if (pos) { selectScan(s); onPickPerson?.(s.personKey); } }}
                            aria-label={scanLabel(s)}
                          >
                            <span className={styles.rowTime}>{s.time}</span>
                            <span className={styles.rowMain}>
                              <Text type="body" weight="semibold">{s.name}{s.admin ? ' (관리자)' : ''}</Text>
                              <span className={styles.rowSub}>
                                {KIND_TEXT[s.kind]}{s.reason ? ` · ${s.reason}` : ''}{' · '}
                                {s.method === 'HOME' ? `어르신 댁${s.elderName ? ` ${s.elderName}` : ''}` : 'QR'}
                                {s.distanceM != null ? ` · ${s.distanceM}m` : ''}{pos ? '' : ' · 위치 없음'}
                              </span>
                            </span>
                          </button>
                        </li>
                      );
                    })}
                  </ol>
                )}
              </div>
            </div>
          )}
          <ul className={styles.legend} aria-label="지도 범례">
            {([['in', '출근'], ['out', '퇴근'], ['pending', '확인 대기'], ...(showAttempts ? [['rejected', '거절']] : [])] as [string, string][]).map(([k, t]) => (
              <li key={k} className={styles.legendItem}>
                <span className={styles.swatch} data-kind={k} aria-hidden="true" />
                <Text type="supporting" color="secondary">{t}</Text>
              </li>
            ))}
          </ul>
        </>
      )}
    </Card>
    </div>
  );
}
