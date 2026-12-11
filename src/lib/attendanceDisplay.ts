/** 출퇴근 화면의 순수 표시 규칙 — 거리·반경·시간·달 계산. 시간대는 한국(Asia/Seoul) 기준 문자열을 그대로 쓴다. */

/** 서버가 허용하는 반경(m) */
export const RADIUS_OPTIONS = [50, 100, 200, 300, 500] as const;
export const DEFAULT_RADIUS_M = 100;

export function formatDistance(m: number | null | undefined): string {
  if (m == null || !Number.isFinite(m)) return '-';
  const v = Math.max(0, Math.round(m));
  if (v < 1000) return `${v}m`;
  const km = v / 1000;
  return `${km >= 10 ? Math.round(km) : Math.round(km * 10) / 10}km`;
}

export function formatRadius(m: number): string {
  return formatDistance(m);
}

/** 두 좌표 사이 거리(m) — 서버와 같은 haversine, 정수로 반올림 */
export function haversineM(aLat: number, aLng: number, bLat: number, bLng: number): number {
  const R = 6371000;
  const rad = (d: number) => (d * Math.PI) / 180;
  const dLat = rad(bLat - aLat);
  const dLng = rad(bLng - aLng);
  const h =
    Math.sin(dLat / 2) ** 2 + Math.cos(rad(aLat)) * Math.cos(rad(bLat)) * Math.sin(dLng / 2) ** 2;
  return Math.round(2 * R * Math.asin(Math.min(1, Math.sqrt(h))));
}

/** 거리·반경 한 줄 — "42m (반경 100m 안)" / "320m (반경 100m 밖)" */
export function distanceVerdict(distanceM: number | null | undefined, radiusM: number): string {
  if (distanceM == null) return '-';
  return `${formatDistance(distanceM)} (반경 ${formatRadius(radiusM)} ${distanceM <= radiusM ? '안' : '밖'})`;
}

export function isInsideRadius(distanceM: number | null | undefined, radiusM: number): boolean {
  return distanceM != null && distanceM <= radiusM;
}

/** 좌표 문자열을 숫자로 — 위도 -90~90, 경도 -180~180. 잘못되면 null */
export function parseCoord(raw: string, kind: 'lat' | 'lng'): number | null {
  const s = raw.trim();
  if (!s) return null;
  const n = Number(s);
  if (!Number.isFinite(n)) return null;
  const limit = kind === 'lat' ? 90 : 180;
  return Math.abs(n) <= limit ? n : null;
}

export function formatCoord(n: number | null | undefined): string {
  return n == null || !Number.isFinite(n) ? '' : String(Math.round(n * 1e7) / 1e7);
}

/** "HH:mm"만 허용 (직접 고치기). 빈 값은 null(시간 없음)로 */
export function parseHm(raw: string): { ok: true; value: string | null } | { ok: false } {
  const s = raw.trim();
  if (!s) return { ok: true, value: null };
  const m = /^([01]?\d|2[0-3]):([0-5]\d)$/.exec(s);
  return m ? { ok: true, value: `${m[1].padStart(2, '0')}:${m[2]}` } : { ok: false };
}

/** 서버가 주는 시각("HH:mm" 또는 "HH:mm:ss" 또는 ISO)을 "HH:mm"로 */
export function toHm(value: string | null | undefined): string {
  if (!value) return '';
  const iso = /T(\d{2}:\d{2})/.exec(value);
  if (iso) return iso[1];
  const m = /^(\d{1,2}):(\d{2})/.exec(value);
  return m ? `${m[1].padStart(2, '0')}:${m[2]}` : value;
}

export function methodLabel(method: string | null | undefined): string {
  if (method === 'QR') return 'QR';
  if (method === 'MANUAL') return '직접 입력';
  if (method === 'HOME') return '어르신 댁';
  return TRANSPORT_METHOD_LABEL[method ?? ''] ?? '';
}

/** 송영 출퇴근 실험(실험실)이 남기는 방식 코드 — check_in_method 열 길이 10 이하 */
export const TRANSPORT_METHOD_LABEL: Record<string, string> = {
  T_HOME: '어르신 댁',
  T_PHOTO: '사진',
  T_FREE: '송영 담당',
  T_CAR: '차량 QR',
  T_TRIP: '송영 운행',
};

export function isTransportMethod(method: string | null | undefined): boolean {
  return !!method && method in TRANSPORT_METHOD_LABEL;
}

/** 오늘 현황 표의 실패 기록 설명 */
export function scanResultLabel(result: string): string {
  switch (result) {
    case 'OUT_OF_RANGE': return '장소 밖에서 시도';
    case 'LOW_ACCURACY': return '위치가 부정확';
    case 'BAD_QR': return '옛 QR 또는 잘못된 QR';
    case 'SITE_NOT_SET': return '장소가 아직 없음';
    default: return result;
  }
}

/** 'YYYY-MM' 의 날짜 목록('YYYY-MM-DD') */
export function monthDayKeys(month: string): string[] {
  const m = /^(\d{4})-(\d{2})$/.exec(month);
  if (!m) return [];
  const y = Number(m[1]);
  const mo = Number(m[2]);
  const last = new Date(y, mo, 0).getDate();
  return Array.from({ length: last }, (_, i) => `${month}-${String(i + 1).padStart(2, '0')}`);
}

export function shiftMonth(month: string, delta: number): string {
  const m = /^(\d{4})-(\d{2})$/.exec(month);
  if (!m) return month;
  const d = new Date(Number(m[1]), Number(m[2]) - 1 + delta, 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

export function shiftDate(date: string, delta: number): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date);
  if (!m) return date;
  const d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]) + delta);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

/** 한국 시간 기준 오늘 'YYYY-MM-DD' */
export function seoulToday(now: Date = new Date()): string {
  const parts = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Seoul', year: 'numeric', month: '2-digit', day: '2-digit' }).format(now);
  return parts;
}

export function seoulMonth(now: Date = new Date()): string {
  return seoulToday(now).slice(0, 7);
}

const WEEKDAYS = ['일', '월', '화', '수', '목', '금', '토'];
/** 'YYYY-MM-DD'의 요일(일~토) */
export function weekdayOf(date: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date);
  if (!m) return '';
  return WEEKDAYS[new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3])).getDay()];
}

/** 일(1~31) 라벨 */
export function dayNumber(date: string): number {
  return Number(date.slice(8, 10));
}

/** 출퇴근 포스터 안내 문구(두 가지 인쇄 형식이 같이 쓴다) */
export const ATTEND_STEPS = [
  '케어브이 앱을 열어요',
  '출퇴근 → QR 찍기를 눌러요',
  '이 QR을 비추면 끝! (센터 안에서만 돼요)',
] as const;

// ───── 하루 여러 근무 구간(2026-12-11, 오전·오후로 나눠 일하는 운전원) ─────

/** 근무 구간 하나 — 서버 PeriodView와 같은 모양 */
export interface AttendancePeriodLike {
  in?: string | null;
  out?: string | null;
}

/** 일한 분 → "3시간 50분" · "45분" · "2시간". 값이 없으면 '' */
export function formatWorked(minutes: number | null | undefined): string {
  if (minutes == null || !Number.isFinite(minutes) || minutes < 0) return '';
  const m = Math.round(minutes);
  const h = Math.floor(m / 60);
  const rest = m % 60;
  if (h === 0) return `${rest}분`;
  return rest === 0 ? `${h}시간` : `${h}시간 ${rest}분`;
}

/** 구간 한 줄 — "08:00~10:00", 근무 중이면 "16:00~", 출근이 없으면 "~18:00" */
export function periodRangeText(p: AttendancePeriodLike): string {
  return `${toHm(p.in) || ''}~${toHm(p.out) || ''}`;
}

/** 구간들 — "08:00~10:00 · 16:00~17:50" */
export function periodsText(periods: AttendancePeriodLike[] | null | undefined): string {
  return (periods ?? []).map(periodRangeText).join(' · ');
}

/** 고치기 창의 줄들. 서버가 구간을 안 주면(옛 서버) 출근·퇴근 하나로 */
export function editablePeriods(
  periods: AttendancePeriodLike[] | null | undefined,
  checkIn: string | null | undefined,
  checkOut: string | null | undefined,
): { in: string; out: string }[] {
  if (periods && periods.length > 0) return periods.map((p) => ({ in: toHm(p.in), out: toHm(p.out) }));
  return [{ in: toHm(checkIn), out: toHm(checkOut) }];
}

/**
 * 고치기 창의 줄들을 검사한다. 칸이 다 빈 줄은 빼고, 형식이 틀린 칸이 있으면 그 줄 번호(0부터)를 알려 준다.
 * overlap은 앞 구간의 퇴근보다 다음 구간의 출근이 이른 줄(경고만, 저장은 된다).
 */
export function checkPeriods(rows: { in: string; out: string }[]):
  | { ok: true; value: { checkInTime: string | null; checkOutTime: string | null }[]; overlap: number[]; reversed: number[] }
  | { ok: false; badRows: number[] } {
  const bad: number[] = [];
  const value: { checkInTime: string | null; checkOutTime: string | null }[] = [];
  const reversed: number[] = [];
  rows.forEach((r, i) => {
    const a = parseHm(r.in);
    const b = parseHm(r.out);
    if (!a.ok || !b.ok) { bad.push(i); return; }
    if (a.value == null && b.value == null) return;
    if (a.value && b.value && b.value < a.value) reversed.push(value.length);
    value.push({ checkInTime: a.value, checkOutTime: b.value });
  });
  if (bad.length > 0) return { ok: false, badRows: bad };
  const overlap: number[] = [];
  for (let i = 1; i < value.length; i++) {
    const prevOut = value[i - 1].checkOutTime ?? value[i - 1].checkInTime;
    const nextIn = value[i].checkInTime ?? value[i].checkOutTime;
    if (prevOut && nextIn && nextIn < prevOut) overlap.push(i);
  }
  return { ok: true, value, overlap, reversed };
}
