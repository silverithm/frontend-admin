/**
 * 어르신 댁 출퇴근 · 송영 담당 화면의 순수 규칙 (2026-12-06).
 * 문구·계산만 둔다 — 화면은 attendance/AttendanceHome*.tsx.
 */
import { formatDistance, methodLabel } from './attendanceDisplay.ts';

/** 서버가 허용하는 어르신 댁 반경(m) */
export const HOME_RADIUS_OPTIONS = [100, 150, 200, 300] as const;
export const DEFAULT_HOME_RADIUS_M = 150;

export type HomeSource = 'ADDRESS' | 'MAP' | 'DRIVER';

/** 위치를 정한 방법 → 목록 배지 문구. 위치가 없으면 '위치 없음' */
export function homeSourceLabel(source: string | null | undefined, hasLocation = true): string {
  if (!hasLocation) return '위치 없음';
  switch (source) {
    case 'ADDRESS': return '주소로 찾음';
    case 'MAP': return '지도에서 정함';
    case 'DRIVER': return '송영 담당이 등록';
    default: return '위치 있음';
  }
}

export type HomeBadgeVariant = 'green' | 'blue' | 'purple' | 'neutral';
export function homeSourceVariant(source: string | null | undefined, hasLocation = true): HomeBadgeVariant {
  if (!hasLocation) return 'neutral';
  if (source === 'ADDRESS') return 'blue';
  if (source === 'DRIVER') return 'purple';
  return 'green';
}

export interface HomeRowLike {
  name: string;
  address?: string | null;
  latitude?: number | null;
  longitude?: number | null;
}

export function hasHomeLocation(r: Pick<HomeRowLike, 'latitude' | 'longitude'>): boolean {
  return typeof r.latitude === 'number' && typeof r.longitude === 'number'
    && Number.isFinite(r.latitude) && Number.isFinite(r.longitude);
}

/** "82명 중 3명 위치 있음" */
export function homeCountText(total: number, located: number): string {
  return `${total}명 중 ${located}명 위치 있음`;
}

export type HomeFilter = 'ALL' | 'NONE' | 'HAS';

/** 이름·주소로 찾고, 위치 있음/없음으로 거른다. 서버가 준 차례(위치 없는 분 먼저)를 그대로 둔다 */
export function filterHomes<T extends HomeRowLike>(rows: readonly T[], query: string, filter: HomeFilter): T[] {
  const q = query.trim();
  return rows.filter((r) => {
    if (filter === 'HAS' && !hasHomeLocation(r)) return false;
    if (filter === 'NONE' && hasHomeLocation(r)) return false;
    if (!q) return true;
    return r.name.includes(q) || (r.address ?? '').includes(q);
  });
}

/** "주소로 한꺼번에 찾기" 결과 한 줄 */
export function geocodeResultText(r: { found: number; failed: number; skipped: number; remaining?: number }): string {
  if (r.found === 0 && r.failed === 0 && !r.remaining) return '새로 찾을 주소가 없어요';
  const parts = [`${r.found}명의 위치를 찾았어요`];
  if (r.failed > 0) parts.push(`${r.failed}명은 못 찾았어요`);
  if (r.remaining && r.remaining > 0) parts.push(`남은 ${r.remaining}명은 한 번 더 눌러 주세요`);
  return parts.join(' · ');
}

/** 서버가 준 장소("김순자 어르신 댁")에서 어르신 이름만 */
/** 서버가 elderName을 주면 그대로, 옛 서버면 장소 문장에서 이름만 */
export function elderNameOf(elderName: string | null | undefined, place: string | null | undefined): string {
  return (elderName ?? '').trim() || elderNameFromPlace(place);
}

export function elderNameFromPlace(place: string | null | undefined): string {
  return (place ?? '').trim().replace(/\s*(어르신\s*)?댁(\s*앞)?$/, '').trim();
}

/** 오늘 현황 칸의 둘째 줄 — QR은 '반경 안' 판정, 어르신 댁은 '어르신 댁 · 김순자 40m' */
export function attendanceWhereText(
  method: string | null | undefined,
  distanceM: number | null | undefined,
  place: string | null | undefined,
  radiusM: number,
  verdict: (d: number, r: number) => string,
  elderName?: string | null,
): string | null {
  if (method === 'QR') return distanceM != null ? `${methodLabel('QR')} · ${verdict(distanceM, radiusM)}` : null;
  if (method === 'HOME') {
    const name = elderNameOf(elderName, place);
    const tail = [name, distanceM != null ? formatDistance(distanceM) : ''].filter(Boolean).join(' ');
    return tail ? `어르신 댁 · ${tail}` : '어르신 댁';
  }
  return null;
}

/** 거절된 시도 줄 — 어르신 댁이면 '어르신 댁 · 김순자 댁에서 320m' */
export function rejectedWhereText(
  method: string | null | undefined,
  place: string | null | undefined,
  distanceM: number | null | undefined,
  elderName?: string | null,
): string | null {
  if (distanceM == null) return null;
  if (method === 'HOME') {
    const name = elderNameOf(elderName, place);
    return `어르신 댁 · ${name ? `${name} 댁` : '가장 가까운 댁'}에서 ${formatDistance(distanceM)}`;
  }
  return `${formatDistance(distanceM)} 떨어짐`;
}

/** 표에서 줄을 가르는 키 — 관리자는 memberId가 없으니 personId. 서버가 아직 personId를 안 주면 memberId */
export function attendanceRowKey(r: { personId?: string | null; memberId?: number | null; name: string }): string {
  if (r.personId) return r.personId;
  if (r.memberId != null) return String(r.memberId);
  return r.name;
}

/** 시간 고치기 요청 본문의 사람 부분 — 관리자(personId가 admin_으로 시작하거나 memberId 없음)는 personId */
export function recordWho(r: { personId?: string | null; memberId?: number | null; admin?: boolean }):
  { memberId: number } | { personId: string } | null {
  if (r.memberId != null && !r.admin) return { memberId: r.memberId };
  if (r.personId) return { personId: r.personId };
  if (r.memberId != null) return { memberId: r.memberId };
  return null;
}

export interface StaffCandidate { personId: string; name: string; position?: string | null; admin?: boolean }

/** 송영 담당 고르기 목록 — 이름·직책으로 찾는다 */
export function filterStaffCandidates<T extends StaffCandidate>(people: readonly T[], query: string): T[] {
  const q = query.trim();
  if (!q) return [...people];
  return people.filter((p) => p.name.includes(q) || (p.position ?? '').includes(q));
}

/** 송영 담당 목록에서 한 명을 넣거나 뺀다 */
export function toggleStaff(staff: readonly string[], personId: string): string[] {
  return staff.includes(personId) ? staff.filter((s) => s !== personId) : [...staff, personId];
}

/** 켰는데 송영 담당이 아무도 없으면 쓸 수 있는 사람이 없다 */
export function homeSettingsWarning(s: { homeCheckOn: boolean; staff: readonly string[] }): string | null {
  return s.homeCheckOn && s.staff.length === 0 ? '송영 담당을 한 명 이상 골라야 앱에서 쓸 수 있어요' : null;
}

export function sameSettings(
  a: { homeCheckOn: boolean; homeRadiusM: number; homeRegisterOn: boolean; staff: readonly string[] },
  b: { homeCheckOn: boolean; homeRadiusM: number; homeRegisterOn: boolean; staff: readonly string[] },
): boolean {
  if (a.homeCheckOn !== b.homeCheckOn || a.homeRadiusM !== b.homeRadiusM || a.homeRegisterOn !== b.homeRegisterOn) return false;
  const x = [...a.staff].sort();
  const y = [...b.staff].sort();
  return x.length === y.length && x.every((v, i) => v === y[i]);
}

/** 거절 줄 배지 — 어르신 댁에서 장소 밖이면 '어르신 댁에서 멂', 그 밖에는 기존 문구 */
export function rejectedBadgeLabel(method: string | null | undefined, result: string, base: (r: string) => string): string {
  return method === 'HOME' && result === 'OUT_OF_RANGE' ? '어르신 댁에서 멂' : base(result);
}
