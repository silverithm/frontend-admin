/**
 * 대시보드 '출근' 칸에 그릴 오늘 출근 현황 (2026-12-01 숲속 원장 그림).
 *
 * 관리자가 받는 오늘 출퇴근 목록(/attendance/daily)을 칸에 맞게 나눈다.
 *   - 출근한 사람: 출근 시각 순
 *   - 아직 안 찍은 사람: 휴무가 아닌데 출근 기록이 없는 사람, 이름 순
 * QR 출퇴근을 아직 쓰지 않는 기관(위치를 안 정했고 오늘 찍은 사람도 없다)은 'summary'로 돌려,
 * 칸이 '출근 0명'으로 비어 보이지 않고 예전처럼 근무 인원 숫자를 보여 주게 한다.
 */

export interface AttendanceRowLike {
  /** 관리자 줄은 직원 번호가 없다 */
  memberId?: number | null;
  /** 직원 "12" · 관리자 "admin_3" — 줄 키 */
  personId?: string | null;
  admin?: boolean;
  name: string;
  position?: string | null;
  checkInTime?: string | null;
  checkOutTime?: string | null;
  /** 승인된 휴무가 그날을 덮으면 "연차" 같은 이름 */
  vacation?: string | null;
}

export interface DashboardAttendance {
  mode: 'qr' | 'summary';
  checkedIn: AttendanceRowLike[];
  notYet: AttendanceRowLike[];
  checkedOutCount: number;
  onVacationCount: number;
}

const byName = (a: AttendanceRowLike, b: AttendanceRowLike) => a.name.localeCompare(b.name, 'ko');

export function summarizeDailyAttendance(
  rows: readonly AttendanceRowLike[],
  opts: { siteConfigured: boolean },
): DashboardAttendance {
  const checkedIn = rows
    .filter((r) => !!r.checkInTime)
    .sort((a, b) => String(a.checkInTime).localeCompare(String(b.checkInTime)) || byName(a, b));
  const notYet = rows.filter((r) => !r.checkInTime && !r.vacation).sort(byName);
  const onVacationCount = rows.filter((r) => !r.checkInTime && !!r.vacation).length;
  const checkedOutCount = rows.filter((r) => !!r.checkOutTime).length;
  const mode = opts.siteConfigured || checkedIn.length > 0 ? 'qr' : 'summary';
  return { mode, checkedIn, notYet, checkedOutCount, onVacationCount };
}

/** 머리줄 보조 문구 — '출근 7명 · 아직 2명 · 퇴근 1명'. 0인 항목은 뺀다(출근은 늘 쓴다). */
export function attendanceHeadline(s: DashboardAttendance): string {
  const parts = [`출근 ${s.checkedIn.length}명`];
  if (s.notYet.length > 0) parts.push(`아직 ${s.notYet.length}명`);
  if (s.checkedOutCount > 0) parts.push(`퇴근 ${s.checkedOutCount}명`);
  return parts.join(' · ');
}

/** 칸 안에서 줄을 가르는 키 — personId, 없으면 memberId, 그것도 없으면 이름 */
export function attendanceRowId(r: AttendanceRowLike): string {
  return r.personId ?? (r.memberId != null ? String(r.memberId) : r.name);
}
