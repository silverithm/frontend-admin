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
    case 'DRIVER': return '댁 앞에서 등록';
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
  /** 지도에 찍힌 자리의 주소(서버가 좌표로 찾아 준다) */
  placeAddress?: string | null;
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
    return r.name.includes(q) || (r.address ?? '').includes(q) || (r.placeAddress ?? '').includes(q);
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

export function sameSettings(
  a: { homeCheckOn: boolean; homeRadiusM: number; homeRegisterOn: boolean },
  b: { homeCheckOn: boolean; homeRadiusM: number; homeRegisterOn: boolean },
): boolean {
  return a.homeCheckOn === b.homeCheckOn && a.homeRadiusM === b.homeRadiusM && a.homeRegisterOn === b.homeRegisterOn;
}

/** 거절 줄 배지 — 어르신 댁에서 장소 밖이면 '어르신 댁에서 멂', 그 밖에는 기존 문구 */
export function rejectedBadgeLabel(method: string | null | undefined, result: string, base: (r: string) => string): string {
  return method === 'HOME' && result === 'OUT_OF_RANGE' ? '어르신 댁에서 멂' : base(result);
}

/** 어르신 주소 → 지도 위치의 주소 순으로 한 줄. 둘 다 없으면 빈 문자열 (지도 말풍선·앱 목록에 그대로 쓴다) */
export function homeAddressPlain(r: Pick<HomeRowLike, 'address' | 'placeAddress'>): string {
  return (r.address ?? '').trim() || (r.placeAddress ?? '').trim();
}

/** 목록·고른 어르신 줄의 주소 문구 — 어르신 주소 → '지도 위치: …' → '주소 없음' */
export function homeAddressText(r: Pick<HomeRowLike, 'address' | 'placeAddress'>): string {
  const own = (r.address ?? '').trim();
  if (own) return own;
  const place = (r.placeAddress ?? '').trim();
  return place ? `지도 위치: ${place}` : '주소 없음';
}

/** 카카오맵 새 창 주소 — 이름·좌표만 담는다 */
export function kakaoMapLink(name: string, lat: number, lng: number): string {
  return `https://map.kakao.com/link/map/${encodeURIComponent(name)},${lat},${lng}`;
}

/** 위치를 정한 방법·사람·시각 한 줄 (시각은 화면에서 보기 좋게 바꿔 넘긴다) */
export function homeSetLine(r: { source?: string | null; setBy?: string | null }, when: string): string {
  return [homeSourceLabel(r.source, true), r.setBy, when].filter(Boolean).join(' · ');
}

/** 설정 카드를 접었을 때 한 줄 요약 */
export function homeSettingsSummary(s: { homeCheckOn: boolean; homeRadiusM: number; homeRegisterOn: boolean }): string {
  return [
    `어르신 댁 출퇴근 ${s.homeCheckOn ? '켜짐' : '꺼짐'}`,
    `반경 ${s.homeRadiusM}m`,
    `댁 앞 등록 ${s.homeRegisterOn ? '켜짐' : '꺼짐'}`,
  ].join(' · ');
}

/** 설정 카드를 펼칠지 — 사용자가 고른 값(localStorage '1'/'0')이 먼저, 없으면 켜져 있을 때 접고 꺼져 있을 때 펼친다 */
export function homeSettingsDefaultOpen(homeCheckOn: boolean, stored: string | null | undefined): boolean {
  if (stored === '1') return true;
  if (stored === '0') return false;
  return !homeCheckOn;
}

/** 엑셀로 주소 넣은 뒤 못 찾은 줄의 이름들 (확인 필요 줄 — 이름 없음 제외) */
export function importMissedNames(rows: readonly { name: string; result: string }[]): string[] {
  const skip = new Set(['OK', 'ALREADY', 'DUPLICATE_ROW']);
  return rows.filter((r) => !skip.has(r.result) && r.name.trim()).map((r) => r.name.trim());
}
