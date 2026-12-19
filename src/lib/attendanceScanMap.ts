/**
 * 출퇴근 하루 현황 지도 — 찍은 기록(attendance_scan_log)을 지도 핀·목록 글로 바꾸는 순수 규칙.
 * 화면·지도 라이브러리와 떼어 두어 시험으로 못 박는다.
 */

export type ScanKind = 'IN' | 'OUT' | 'PENDING' | 'NOTICE' | 'REJECTED';

export interface AttendanceScan {
  id: number;
  time: string;
  personKey: string | null;
  name: string;
  position: string | null;
  admin: boolean;
  kind: ScanKind;
  reason: string | null;
  method: 'QR' | 'HOME';
  elderName: string | null;
  latitude: number | null;
  longitude: number | null;
  accuracyM: number | null;
  distanceM: number | null;
}

export interface AttendanceDayMapData {
  date: string;
  site: { latitude: number | null; longitude: number | null; radiusM: number; addressLabel: string | null; configured: boolean };
  scans: AttendanceScan[];
  homes: { elderlyId: number; elderName: string; latitude: number; longitude: number }[];
}

const KIND_LABEL: Record<ScanKind, string> = {
  IN: '출근', OUT: '퇴근', PENDING: '확인 대기', NOTICE: '안내', REJECTED: '거절',
};

export function hasPosition(s: AttendanceScan): boolean {
  return typeof s.latitude === 'number' && typeof s.longitude === 'number'
    && Number.isFinite(s.latitude) && Number.isFinite(s.longitude);
}

/** 거절·안내는 '거절된 시도 보기'를 켰을 때만 지도·목록에 둔다 */
export function isAttempt(s: AttendanceScan): boolean {
  return s.kind === 'REJECTED' || s.kind === 'NOTICE';
}

export function visibleScans(scans: AttendanceScan[], showAttempts: boolean): AttendanceScan[] {
  return showAttempts ? scans : scans.filter((s) => !isAttempt(s));
}

/** "홍길동 · 출근 08:09 · QR · 기관에서 32m" */
export function scanLabel(s: AttendanceScan): string {
  const what = s.kind === 'REJECTED' ? `거절${s.reason ? `(${s.reason})` : ''}` : KIND_LABEL[s.kind];
  const where = s.method === 'HOME' ? '어르신 댁' : 'QR';
  const base = s.method === 'HOME' ? (s.elderName ? `${s.elderName} 어르신 댁` : '어르신 댁') : '기관';
  const dist = s.distanceM != null ? ` · ${base}에서 ${s.distanceM}m` : '';
  return `${s.name} · ${what} ${s.time} · ${where}${dist}`;
}

export type MarkerKind = 'in' | 'out' | 'pending' | 'rejected';

export interface ScanCluster {
  /** 지도 핀 id — 종류와 자리(약 10m 칸)로 정한다 */
  id: string;
  at: [number, number];
  kind: MarkerKind;
  items: AttendanceScan[];
}

function markerKind(k: ScanKind): MarkerKind {
  return k === 'IN' ? 'in' : k === 'OUT' ? 'out' : k === 'PENDING' ? 'pending' : 'rejected';
}

/** 같은 종류가 같은 자리(소수 넷째 자리 ≈ 11m)에 여러 개면 한 핀으로 묶고 숫자를 단다 */
export function clusterScans(scans: AttendanceScan[]): ScanCluster[] {
  const map = new Map<string, ScanCluster>();
  for (const s of scans) {
    if (!hasPosition(s)) continue;
    const kind = markerKind(s.kind);
    const id = `${kind}:${s.latitude!.toFixed(4)}:${s.longitude!.toFixed(4)}`;
    const found = map.get(id);
    if (found) found.items.push(s);
    else map.set(id, { id, at: [s.latitude!, s.longitude!], kind, items: [s] });
  }
  return [...map.values()];
}

/** 이 기록이 들어 있는 핀 id */
export function clusterIdOf(clusters: ScanCluster[], scanId: number): string | null {
  return clusters.find((c) => c.items.some((s) => s.id === scanId))?.id ?? null;
}

/** 그 사람의 가장 늦은 기록(핀이 있는 것 중) */
export function latestScanOf(scans: AttendanceScan[], personKey: string): AttendanceScan | null {
  const mine = scans.filter((s) => s.personKey === personKey && hasPosition(s));
  return mine.length ? mine[mine.length - 1] : null;
}
