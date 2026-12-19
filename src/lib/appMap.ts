/**
 * /app-map — 앱 WebView가 window.carevMapShow(payload)로 넣는 지도 내용을 읽고 맞추는 순수 규칙 (2026-12-13).
 * 앱(Flutter)이 JSON 문자열이나 객체 어느 쪽으로 보내도 받고, 모양이 틀린 것은 조용히 버린다(지도가 비는 일은 없게).
 */

export type AppMapFit = 'all' | 'selected' | 'me' | 'none';
export type LatLngTuple = [number, number];

export interface AppMapHome { id: number; at: LatLngTuple; name: string; address: string }

/** 출퇴근 하루 현황 핀(2026-12-19) — kind는 in|out|pending|rejected, count는 같은 자리 묶음 수, label은 눌렀을 때 보일 글(여러 줄 가능) */
export interface AppMapScan { id: string; at: LatLngTuple; kind: 'in' | 'out' | 'pending' | 'rejected'; count: number; label: string }

export interface AppMapState {
  scans: AppMapScan[];
  selectedScanId: string | null;
  center: { at: LatLngTuple; radiusM: number; label: string } | null;
  homes: AppMapHome[];
  selectedId: number | null;
  homeRadiusM: number | null;
  me: { at: LatLngTuple; accuracyM: number | null } | null;
  fit: AppMapFit;
}

export const EMPTY_APP_MAP: AppMapState = { scans: [], selectedScanId: null, center: null, homes: [], selectedId: null, homeRadiusM: null, me: null, fit: 'all' };

const isNum = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
const validLat = (v: unknown): v is number => isNum(v) && v >= -90 && v <= 90;
const validLng = (v: unknown): v is number => isNum(v) && v >= -180 && v <= 180;

function point(v: unknown): LatLngTuple | null {
  if (!v || typeof v !== 'object') return null;
  const o = v as Record<string, unknown>;
  return validLat(o.lat) && validLng(o.lng) ? [o.lat, o.lng] : null;
}

const text = (v: unknown, max = 80): string => (typeof v === 'string' ? v.trim().slice(0, max) : '');

/** payload(객체 또는 JSON 문자열) → 화면 상태. 읽을 수 없으면 null */
export function parseAppMapPayload(raw: unknown): AppMapState | null {
  let data: unknown = raw;
  if (typeof raw === 'string') {
    try { data = JSON.parse(raw); } catch { return null; }
  }
  if (!data || typeof data !== 'object' || Array.isArray(data)) return null;
  const o = data as Record<string, unknown>;

  const seen = new Set<number>();
  const homes: AppMapHome[] = [];
  if (Array.isArray(o.homes)) {
    for (const h of o.homes) {
      if (!h || typeof h !== 'object') continue;
      const r = h as Record<string, unknown>;
      const at = point(r);
      if (!at || !isNum(r.id) || seen.has(r.id)) continue;
      seen.add(r.id);
      homes.push({ id: r.id, at, name: text(r.name, 40) || '어르신', address: text(r.address, 120) });
    }
  }

  const c = point(o.center);
  const cr = (o.center as { radiusM?: unknown } | undefined)?.radiusM;
  const center = c && isNum(cr) && cr > 0
    ? { at: c, radiusM: cr, label: text((o.center as { label?: unknown }).label, 60) }
    : null;

  const m = point(o.me);
  const acc = (o.me as { accuracyM?: unknown } | undefined)?.accuracyM;
  const me = m ? { at: m, accuracyM: isNum(acc) && acc > 0 ? acc : null } : null;

  const scans: AppMapScan[] = [];
  const seenScan = new Set<string>();
  if (Array.isArray(o.scans)) {
    for (const x of o.scans) {
      if (!x || typeof x !== 'object') continue;
      const r = x as Record<string, unknown>;
      const at = point(r);
      const id = typeof r.id === 'string' ? r.id : '';
      const kind = r.kind === 'in' || r.kind === 'out' || r.kind === 'pending' || r.kind === 'rejected' ? r.kind : null;
      if (!at || !id || !kind || seenScan.has(id)) continue;
      seenScan.add(id);
      scans.push({ id, at, kind, count: isNum(r.count) && r.count > 1 ? Math.floor(r.count) : 1, label: text(r.label, 400) });
    }
  }
  const selectedScanId = typeof o.selectedScanId === 'string' && seenScan.has(o.selectedScanId) ? o.selectedScanId : null;

  const selectedId = isNum(o.selectedId) && seen.has(o.selectedId) ? o.selectedId : null;
  const homeRadiusM = isNum(o.homeRadiusM) && o.homeRadiusM > 0 ? o.homeRadiusM : null;
  const fit: AppMapFit = o.fit === 'selected' || o.fit === 'me' || o.fit === 'none' ? o.fit : 'all';
  return { scans, selectedScanId, center, homes, selectedId, homeRadiusM, me, fit };
}

/** 반경 원이 화면에 들어오게 — 중심에서 동서남북으로 radiusM만큼 간 네 점 */
export function circleExtent(at: LatLngTuple, radiusM: number): LatLngTuple[] {
  const dLat = radiusM / 111_320;
  const dLng = radiusM / (111_320 * Math.max(0.2, Math.cos((at[0] * Math.PI) / 180)));
  return [[at[0] + dLat, at[1]], [at[0] - dLat, at[1]], [at[0], at[1] + dLng], [at[0], at[1] - dLng]];
}

/** 화면을 맞출 점들 — fit: all=모든 점(센터·내 위치 포함), selected=고른 댁(+반경), me=내 위치(+고른 댁). none이면 빈 목록(지금 보던 그대로) */
export function appMapFitPoints(s: AppMapState): LatLngTuple[] {
  if (s.fit === 'none') return [];
  const sel = s.selectedId != null ? s.homes.find((h) => h.id === s.selectedId) ?? null : null;
  const selPts = sel ? [sel.at, ...(s.homeRadiusM ? circleExtent(sel.at, s.homeRadiusM) : [])] : [];
  const mePts = s.me ? [s.me.at, ...(s.me.accuracyM ? circleExtent(s.me.at, Math.min(s.me.accuracyM, 300)) : [])] : [];
  if (s.fit === 'selected') return selPts.length ? selPts : appMapFitPoints({ ...s, fit: 'all' });
  if (s.fit === 'me') return mePts.length ? [...mePts, ...selPts] : appMapFitPoints({ ...s, fit: 'all' });
  const centerPts = s.center ? [s.center.at, ...circleExtent(s.center.at, s.center.radiusM)] : [];
  // 고른 댁의 반경 원도 잘리지 않게
  const selRing = sel && s.homeRadiusM ? circleExtent(sel.at, s.homeRadiusM) : [];
  // 거절 핀은 멀리 떨어져 있기 쉬워 화면 맞추기에서 뺀다
  const scanPts = s.scans.filter((x) => x.kind !== 'rejected').map((x) => x.at);
  return [...s.homes.map((h) => h.at), ...centerPts, ...mePts, ...selRing, ...scanPts];
}
