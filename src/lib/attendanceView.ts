/**
 * 출퇴근 현황(하루·월별)의 순수 규칙 (2026-12-13) — 퇴근 안 찍음 판정, 걸러 보기, 인정 안 된 시도 묶기, 월별 칸·엑셀 행.
 * 화면은 attendance/AttendanceToday·AttendanceMonthly, 엑셀 쓰기는 attendanceExcel.ts. 앱(Flutter)도 같은 규칙을 쓴다.
 */
import { formatDistance, formatWorked, methodLabel, monthDayKeys, scanResultLabel, toHm, weekdayOf } from './attendanceDisplay.ts';
import { elderNameOf } from './attendanceHome.ts';

// ───── 공통 모양(apiService 타입과 겹치는 칸만 — 순수 코드가 화면 의존을 안 끌고 오게) ─────

export interface PeriodLike {
  in?: string | null;
  out?: string | null;
  inMethod?: string | null;
  outMethod?: string | null;
  inPlace?: string | null;
  outPlace?: string | null;
  inElderName?: string | null;
  outElderName?: string | null;
  minutes?: number | null;
}

export interface DayRowLike {
  memberId?: number | null;
  personId?: string | null;
  name: string;
  position?: string | null;
  team?: string | null;
  teams?: string[] | null;
  checkInTime?: string | null;
  checkOutTime?: string | null;
  vacation?: string | null;
  periods?: PeriodLike[];
}

export interface RejectedLike {
  memberName: string;
  time: string;
  result: string;
  distanceM?: number | null;
  method?: string | null;
  place?: string | null;
  elderName?: string | null;
  personId?: string | null;
}

export interface MonthDayLike {
  in?: string | null;
  out?: string | null;
  inMethod?: string | null;
  outMethod?: string | null;
  inPlace?: string | null;
  outPlace?: string | null;
  inElderName?: string | null;
  outElderName?: string | null;
  periods?: PeriodLike[];
  workedMinutes?: number | null;
  vacation?: string | null;
  note?: string | null;
}

export interface MonthMemberLike {
  memberId?: number | null;
  personId?: string | null;
  admin?: boolean;
  name: string;
  position?: string | null;
  team?: string | null;
  teams?: string[] | null;
  workedDays?: number;
  workedMinutes?: number | null;
  days?: Record<string, MonthDayLike>;
}

// ───── 퇴근 안 찍음 · 상태 ─────

/** 마지막 구간에 퇴근이 없나 — periods가 있으면 마지막 구간의 out, 없으면(옛 서버) 요약 퇴근 */
export function lastOutMissing(periods: PeriodLike[] | null | undefined, checkIn: string | null | undefined, checkOut: string | null | undefined): boolean {
  if (periods && periods.length > 0) {
    const last = periods[periods.length - 1];
    return !!toHm(last.in) && !toHm(last.out);
  }
  return !!toHm(checkIn) && !toHm(checkOut);
}

/** 출근이 있나 — 구간이 있으면 구간의 출근, 없으면 요약 */
export function hasCheckIn(periods: PeriodLike[] | null | undefined, checkIn: string | null | undefined): boolean {
  if (periods && periods.length > 0) return periods.some((p) => !!toHm(p.in));
  return !!toHm(checkIn);
}

/**
 * 퇴근 안 찍음 — 보고 있는 날이 오늘(서울)보다 앞이고, 출근이 있고, 마지막 구간에 퇴근이 없다.
 * 오늘은 아직 퇴근 전일 수 있어 '근무 중'이다.
 */
export function isMissingCheckout(
  date: string, today: string,
  periods: PeriodLike[] | null | undefined, checkIn: string | null | undefined, checkOut: string | null | undefined,
): boolean {
  if (date >= today) return false;
  if (periods && periods.length > 0) return anyPeriodOpen(periods);
  return hasCheckIn(periods, checkIn) && lastOutMissing(periods, checkIn, checkOut);
}

/** 구간 중 출근만 있고 퇴근이 없는 것이 하나라도 있나 — 지난 날은 마지막이 아니어도 퇴근 누락이다(직접 고치기로만 생길 수 있다) */
export function anyPeriodOpen(periods: PeriodLike[] | null | undefined): boolean {
  return (periods ?? []).some((p) => !!toHm(p.in) && !toHm(p.out));
}

/** 퇴근 기록이 하나라도 있나 */
export function hasCheckOut(periods: PeriodLike[] | null | undefined, checkOut: string | null | undefined): boolean {
  if (periods && periods.length > 0) return periods.some((p) => !!toHm(p.out));
  return !!toHm(checkOut);
}

/** 하루 근무 분 — 서버 값, 없으면 구간 분 합, 그것도 없으면 출근~퇴근 */
export function dayMinutes(d: { workedMinutes?: number | null; periods?: PeriodLike[]; in?: string | null; out?: string | null }): number | null {
  if (d.workedMinutes != null) return d.workedMinutes;
  const list = d.periods && d.periods.length > 0 ? d.periods.map((p) => ({ i: toHm(p.in), o: toHm(p.out), m: p.minutes })) : [{ i: toHm(d.in), o: toHm(d.out), m: null as number | null | undefined }];
  let sum = 0; let any = false;
  for (const p of list) {
    const v = p.m ?? (p.i && p.o ? minutesBetween(p.i, p.o) : null);
    if (v != null) { sum += v; any = true; }
  }
  return any ? sum : null;
}

/** 상태 — 휴가(출근 없을 때) > 퇴근 안 찍음 > 근무 중 > 퇴근 > 아직(오늘)·기록 없음(지난 날) */
export type DayState = 'vacation' | 'missing' | 'working' | 'done' | 'none';

export function dayStateOf(date: string, today: string, r: DayRowLike): DayState {
  const hasIn = hasCheckIn(r.periods, r.checkInTime);
  if (!hasIn) return hasCheckOut(r.periods, r.checkOutTime) ? 'done' : r.vacation ? 'vacation' : 'none';
  if (isMissingCheckout(date, today, r.periods, r.checkInTime, r.checkOutTime)) return 'missing';
  if (lastOutMissing(r.periods, r.checkInTime, r.checkOutTime)) return 'working';
  return 'done';
}

export type DayFilter = 'all' | 'working' | 'done' | 'missing' | 'none' | 'vacation';

export interface DayCounts { all: number; working: number; done: number; missing: number; none: number; vacation: number }

/** 걸러 보기 칸의 숫자 — 서버 counts가 아니라 rows에서 센다 */
export function dayCounts(date: string, today: string, rows: readonly DayRowLike[]): DayCounts {
  const c: DayCounts = { all: rows.length, working: 0, done: 0, missing: 0, none: 0, vacation: 0 };
  for (const r of rows) c[dayStateOf(date, today, r)]++;
  return c;
}

/** 줄 정렬 — 휴무자 먼저(기본) · 이름순 · 출근 시각순 (2026-12-19 '보고 싶은 대로 정렬') */
export type DaySort = 'vacation' | 'name' | 'time';
export const DAY_SORTS: { value: DaySort; label: string }[] = [
  { value: 'vacation', label: '휴무자 먼저' },
  { value: 'name', label: '이름순' },
  { value: 'time', label: '출근 시각순' },
];
export const DEFAULT_DAY_SORT: DaySort = 'vacation';
export const DAY_SORT_KEY = 'attend-day-sort';

export function parseDaySort(v: string | null | undefined): DaySort {
  return v === 'name' || v === 'time' || v === 'vacation' ? v : DEFAULT_DAY_SORT;
}

export function filterByState<T extends DayRowLike>(date: string, today: string, rows: readonly T[], filter: DayFilter, sort: DaySort = DEFAULT_DAY_SORT): T[] {
  const picked = filter === 'all' ? [...rows] : rows.filter((r) => dayStateOf(date, today, r) === filter);
  return sortRows(date, today, picked, sort);
}

/** 이름순은 가나다, 출근 시각순은 먼저 찍은 사람부터(출근 없는 사람은 맨 아래, 그 안은 이름순) */
export function sortRows<T extends DayRowLike & { name?: string }>(date: string, today: string, rows: readonly T[], sort: DaySort): T[] {
  if (sort === 'vacation') return vacationFirst(date, today, rows);
  const nm = (r: T) => r.name ?? '';
  const byName = (a: T, b: T) => nm(a).localeCompare(nm(b), 'ko');
  if (sort === 'name') return [...rows].sort(byName);
  const firstIn = (r: T) => {
    const t = toHm(r.periods && r.periods.length > 0 ? r.periods[0].in : r.checkInTime);
    return t || '';
  };
  return [...rows].sort((a, b) => {
    const ta = firstIn(a); const tb = firstIn(b);
    if (!ta && !tb) return byName(a, b);
    if (!ta) return 1;
    if (!tb) return -1;
    return ta.localeCompare(tb) || byName(a, b);
  });
}

/**
 * 휴무자를 맨 위로 — 2026-12-18 숲속 원장 "출퇴근 볼 때 휴무자들 위로". 하루 쉰 사람(출근 없음) → 반차 등 휴무가 있으면서
 * 출근한 사람 → 나머지. 같은 무리 안은 서버 순서(관리자 먼저·이름순)를 그대로 둔다(안정 정렬). 앱 attendance_view.dart와 같은 규칙.
 */
export function vacationFirst<T extends DayRowLike>(date: string, today: string, rows: readonly T[]): T[] {
  const rank = (r: T) => (!r.vacation ? 2 : dayStateOf(date, today, r) === 'vacation' ? 0 : 1);
  return rows.map((r, i) => ({ r, i, k: rank(r) })).sort((a, b) => a.k - b.k || a.i - b.i).map((x) => x.r);
}

/** 이름(부분 일치)·팀으로 거른다. 팀이 '' 이면 팀 전체 */
export function teamsOf(x: { team?: string | null; teams?: string[] | null }): string[] {
  const list = (x.teams ?? []).filter(Boolean);
  if (list.length > 0) return list;
  return x.team ? [x.team] : [];
}

export function matchPerson(x: { name: string; team?: string | null; teams?: string[] | null }, query: string, team: string): boolean {
  const q = query.trim();
  if (q && !x.name.includes(q)) return false;
  if (team && !teamsOf(x).includes(team)) return false;
  return true;
}

/** 팀 고르기 목록 — 사람들의 팀을 모아 가나다순 */
export function teamOptions(items: readonly { team?: string | null; teams?: string[] | null }[]): string[] {
  const set = new Set<string>();
  for (const x of items) for (const t of teamsOf(x)) set.add(t);
  return [...set].sort((a, b) => a.localeCompare(b, 'ko'));
}

/** 상태 이름 — 지난 날 '아직' 은 '기록 없음' */
export function stateLabel(state: DayState, isPast: boolean, vacation?: string | null): string {
  switch (state) {
    case 'vacation': return vacation || '휴가';
    case 'missing': return '퇴근 안 찍음';
    case 'working': return '근무 중';
    case 'done': return '퇴근';
    default: return isPast ? '기록 없음' : '아직';
  }
}

/** 걸러 보기 칸 이름 */
export function filterLabel(filter: DayFilter, isPast: boolean): string {
  switch (filter) {
    case 'all': return '전체';
    case 'working': return '근무 중';
    case 'done': return '퇴근';
    case 'missing': return '퇴근 안 찍음';
    case 'none': return isPast ? '기록 없음' : '아직';
    default: return '휴가';
  }
}

// ───── 짧은 장소 글자 ─────

/** 출근·퇴근 칸 장소 — 'QR 12m' · 'QR 120m · 반경 밖' · '김순자 어르신 댁'(거리는 title) */
export function shortWhere(
  method: string | null | undefined, distanceM: number | null | undefined, place: string | null | undefined,
  radiusM: number, elderName?: string | null,
): { text: string; title: string } | null {
  if (method === 'QR') {
    if (distanceM == null) return { text: 'QR', title: 'QR' };
    const out = distanceM > radiusM;
    return { text: `QR ${formatDistance(distanceM)}${out ? ' · 반경 밖' : ''}`, title: `QR · ${formatDistance(distanceM)} (반경 ${formatDistance(radiusM)} ${out ? '밖' : '안'})` };
  }
  if (method === 'HOME') {
    const name = elderNameOf(elderName, place);
    const text = name ? `${name} 어르신 댁` : '어르신 댁';
    return { text, title: distanceM != null ? `${text} · ${formatDistance(distanceM)}` : text };
  }
  return null;
}

// ───── 인정 안 된 시도 묶기 ─────

export interface RejectedGroup {
  key: string;
  name: string;
  personId: string | null;
  count: number;
  /** "07:58~08:14" 또는 한 번이면 "07:45" */
  timeText: string;
  /** "김순자 어르신 댁에서 182~262m" · "센터 밖 85m" · "위치 부정확" … 여러 종류면 " 외 N번" */
  reasonText: string;
}

function rangeText(values: number[]): string {
  const min = Math.min(...values);
  const max = Math.max(...values);
  const lo = formatDistance(min);
  return min === max ? lo : `${lo.replace(/m$/, '')}~${formatDistance(max)}`;
}

function reasonKind(a: RejectedLike): string {
  return `${a.method === 'HOME' ? 'HOME' : 'QR'}:${a.result}`;
}

function reasonOf(top: RejectedLike[]): string {
  const first = top[0];
  const distances = top.map((a) => a.distanceM).filter((d): d is number => d != null && Number.isFinite(d));
  if (first.result === 'OUT_OF_RANGE') {
    if (first.method === 'HOME') {
      const name = elderNameOf(first.elderName, first.place);
      const place = name ? `${name} 어르신 댁에서` : '가장 가까운 댁에서';
      return distances.length ? `${place} ${rangeText(distances)}` : `${place} 먼 곳`;
    }
    return distances.length ? `센터 밖 ${rangeText(distances)}` : '센터 밖';
  }
  if (first.result === 'LOW_ACCURACY') return '위치 부정확';
  return scanResultLabel(first.result);
}

/** 사람(personId, 없으면 이름)마다 한 줄 — 서버가 준 차례(최근이 먼저)대로 처음 나온 사람부터 */
export function groupRejected(list: readonly RejectedLike[]): RejectedGroup[] {
  const order: string[] = [];
  const by = new Map<string, RejectedLike[]>();
  for (const a of list) {
    const key = a.personId || a.memberName;
    if (!by.has(key)) { by.set(key, []); order.push(key); }
    by.get(key)!.push(a);
  }
  return order.map((key) => {
    const attempts = by.get(key)!;
    const times = attempts.map((a) => toHm(a.time)).filter(Boolean).sort();
    const timeText = times.length === 0 ? '' : times[0] === times[times.length - 1] ? times[0] : `${times[0]}~${times[times.length - 1]}`;
    // 가장 흔한 결과(같으면 먼저 나온 것)
    const kinds = new Map<string, RejectedLike[]>();
    for (const a of attempts) {
      const k = reasonKind(a);
      if (!kinds.has(k)) kinds.set(k, []);
      kinds.get(k)!.push(a);
    }
    let top: RejectedLike[] = [];
    for (const g of kinds.values()) if (g.length > top.length) top = g;
    const extra = attempts.length - top.length;
    return {
      key,
      name: attempts[0].memberName,
      personId: attempts[0].personId ?? null,
      count: attempts.length,
      timeText,
      reasonText: reasonOf(top) + (extra > 0 ? ` 외 ${extra}번` : ''),
    };
  });
}

/** 묶음 카드 제목 — "인정 안 된 시도 · 3명 11번" */
export function rejectedTitle(groups: readonly RejectedGroup[]): string {
  const total = groups.reduce((n, g) => n + g.count, 0);
  return `인정 안 된 시도 · ${groups.length}명 ${total}번`;
}

/** 묶음의 그 사람 줄 — personId, 없으면 이름으로 */
export function rowOfGroup<T extends DayRowLike>(g: RejectedGroup, rows: readonly T[]): T | undefined {
  return rows.find((r) => (g.personId && r.personId === g.personId) || (!g.personId && r.name === g.name))
    ?? rows.find((r) => r.name === g.name);
}

/** 그 사람이 그날 출근 기록이 없으면 '시간 넣기'를 보인다(줄을 못 찾으면 고치기 창을 못 열므로 안 보인다) */
export function canFillTime(g: RejectedGroup, rows: readonly DayRowLike[]): boolean {
  const r = rowOfGroup(g, rows);
  return !!r && !hasCheckIn(r.periods, r.checkInTime);
}

/** 한 사람의 거절 횟수 — 표 메모 칸에 '인정 안 된 시도 9번' */
export function attemptCountFor(r: DayRowLike, groups: readonly RejectedGroup[]): number {
  const g = groups.find((x) => (x.personId && r.personId ? x.personId === r.personId : x.name === r.name));
  return g?.count ?? 0;
}

// ───── 월별 칸 ─────

export type CellKind = 'empty' | 'normal' | 'manual' | 'missing' | 'working' | 'vacation';

export interface MonthCell {
  kind: CellKind;
  /** 칸 위·아래 글자 (엑셀은 줄바꿈으로 붙인다). vacation은 라벨 하나 */
  top: string;
  bottom: string;
  /** 하루 두 번 이상이면 ×N */
  multi: number;
}

function hasManual(d: MonthDayLike): boolean {
  if (d.inMethod === 'MANUAL' || d.outMethod === 'MANUAL') return true;
  return (d.periods ?? []).some((p) => p.inMethod === 'MANUAL' || p.outMethod === 'MANUAL');
}

/** 칸 하나 — 미래 날은 비어 있고, 지난 날 퇴근 없음은 '퇴근?', 오늘 퇴근 없음은 '근무 중', 휴가만 있는 날은 라벨 */
export function monthCell(d: MonthDayLike | null | undefined, date: string, today: string): MonthCell {
  const empty: MonthCell = { kind: 'empty', top: '', bottom: '', multi: 0 };
  if (!d) return empty;
  const hasIn = hasCheckIn(d.periods, d.in);
  if (!hasIn) {
    if (toHm(d.out)) return { kind: hasManual(d) ? 'manual' : 'normal', top: '–', bottom: toHm(d.out), multi: 0 };
    return d.vacation ? { kind: 'vacation', top: d.vacation, bottom: '', multi: 0 } : empty;
  }
  const multi = (d.periods?.length ?? 0) > 1 ? d.periods!.length : 0;
  const top = toHm(d.in) || toHm(d.periods?.[0]?.in);
  const open = lastOutMissing(d.periods, d.in, d.out);
  if (date < today && isMissingCheckout(date, today, d.periods, d.in, d.out)) return { kind: 'missing', top, bottom: '퇴근?', multi };
  if (open) {
    if (date < today) return { kind: 'missing', top, bottom: '퇴근?', multi };
    if (date === today) return { kind: 'working', top, bottom: '근무 중', multi };
    return { kind: 'working', top, bottom: '', multi };
  }
  const bottom = toHm(d.out) || toHm(d.periods?.[d.periods.length - 1]?.out);
  return { kind: hasManual(d) ? 'manual' : 'normal', top, bottom, multi };
}

/** 그날 출근 기록이 있는 사람 수. 미래 날은 null(빈칸) */
export function attendeeCount(members: readonly MonthMemberLike[], date: string, today: string): number | null {
  if (date > today) return null;
  return members.reduce((n, m) => {
    const d = m.days?.[date];
    return n + (d && hasCheckIn(d.periods, d.in) ? 1 : 0);
  }, 0);
}

export interface MemberSummary {
  workedDays: number;
  workedMinutes: number;
  missingDays: number;
  vacationDays: number;
  manualDays: number;
}

/** 사람 한 달 요약 — 서버가 준 일수·분을 우선하고 없으면 날마다 센다 */
export function memberSummary(m: MonthMemberLike, today: string): MemberSummary {
  let worked = 0, minutes = 0, missing = 0, vacation = 0, manual = 0;
  for (const [date, d] of Object.entries(m.days ?? {})) {
    if (!d) continue;
    const hasIn = hasCheckIn(d.periods, d.in);
    if (hasIn || toHm(d.out)) worked++;
    minutes += dayMinutes(d) ?? 0;
    if (isMissingCheckout(date, today, d.periods, d.in, d.out)) missing++;
    if (d.vacation) vacation++;
    if (hasManual(d)) manual++;
  }
  return {
    workedDays: m.workedDays ?? worked,
    workedMinutes: m.workedMinutes ?? minutes,
    missingDays: missing,
    vacationDays: vacation,
    manualDays: manual,
  };
}

/** 사람별 패널·인쇄의 날마다 한 줄 — 기록·휴가가 있는 날만, 최근이 위 */
export interface PersonDayLine {
  date: string;
  /** "10 (목)" */
  dayLabel: string;
  cell: MonthCell;
  rangesText: string;
  total: string;
  manual: boolean;
  note: string;
  vacation: string;
  isToday: boolean;
  day: MonthDayLike;
}

export function personDayLines(m: MonthMemberLike, month: string, today: string): PersonDayLine[] {
  const lines: PersonDayLine[] = [];
  for (const date of monthDayKeys(month)) {
    const d = m.days?.[date];
    if (!d) continue;
    const cell = monthCell(d, date, today);
    if (cell.kind === 'empty') continue;
    const periods = d.periods && d.periods.length > 0 ? d.periods : [{ in: d.in, out: d.out }];
    const rangesText = cell.kind === 'vacation' ? '' : periods.map((p) => `${toHm(p.in)}~${toHm(p.out)}`).join(' · ');
    lines.push({
      date,
      dayLabel: `${Number(date.slice(8, 10))} (${weekdayOf(date)})`,
      cell,
      rangesText,
      total: formatWorked(dayMinutes(d)),
      manual: hasManual(d),
      note: (d.note ?? '').trim(),
      vacation: d.vacation ?? '',
      isToday: date === today,
      day: d,
    });
  }
  return lines.reverse();
}

// ───── 엑셀 행 ─────

export function excelFileName(orgName: string | null | undefined, month: string, personName?: string | null): string {
  const clean = (s: string) => s.replace(/[\\/:*?"<>|]/g, '').trim();
  const org = clean(orgName ?? '') || '케어브이';
  const who = personName ? `${clean(personName)}_` : '';
  return `${org}_${who}출퇴근_${month}.xlsx`;
}

/** 엑셀 직책 칸 — 직책이 있으면 그것, 직책 없는 관리자 계정은 '관리자' */
export function positionText(m: { admin?: boolean; position?: string | null }): string {
  return (m.position ?? '').trim() || (m.admin ? '관리자' : '');
}

export function teamText(x: { team?: string | null; teams?: string[] | null }): string {
  return teamsOf(x).join(', ');
}

function placeText(method: string | null | undefined, place: string | null | undefined, elderName: string | null | undefined): string {
  if (method === 'QR') return '센터 QR';
  if (method === 'HOME') {
    const n = elderNameOf(elderName, place);
    return n ? `${n} 어르신 댁` : '어르신 댁';
  }
  if (method === 'MANUAL') return '직접 입력';
  return methodLabel(method);
}

export interface MonthMatrixRow { cells: string[]; kinds: CellKind[]; name: string }
export interface MonthMatrix {
  header: string[];
  /** 앞 6칸(직원·직책·팀·일수·근무 시간·근무(분)) 뒤가 날짜 열 */
  fixedCols: number;
  days: string[];
  rows: MonthMatrixRow[];
}

/** '월별 표' 시트 */
export function buildMonthMatrix(month: string, members: readonly MonthMemberLike[], today: string): MonthMatrix {
  const days = monthDayKeys(month);
  const header = ['직원', '직책', '팀', '일수', '근무 시간', '근무(분)', ...days.map((d) => String(Number(d.slice(8, 10))))];
  const rows = members.map((m) => {
    const s = memberSummary(m, today);
    const cells = days.map((d) => monthCell(m.days?.[d], d, today));
    return {
      name: m.name,
      kinds: cells.map((c) => c.kind),
      cells: [
        m.name,
        positionText(m),
        teamText(m),
        String(s.workedDays),
        formatWorked(s.workedMinutes),
        String(s.workedMinutes),
        ...cells.map((c) => (c.kind === 'empty' ? '' : c.kind === 'vacation' ? c.top : c.bottom ? `${c.top}\n${c.bottom}` : c.top)),
      ],
    };
  });
  return { header, fixedCols: 6, days, rows };
}

export const DAY_RECORD_HEADER = ['날짜', '이름', '직책', '팀', '구간', '출근', '출근 장소', '퇴근', '퇴근 장소', '근무(분)', '표시', '메모'] as const;

function minutesBetween(a: string, b: string): number | null {
  const m1 = /^(\d{2}):(\d{2})$/.exec(a);
  const m2 = /^(\d{2}):(\d{2})$/.exec(b);
  if (!m1 || !m2) return null;
  const diff = Number(m2[1]) * 60 + Number(m2[2]) - (Number(m1[1]) * 60 + Number(m1[2]));
  return diff >= 0 ? diff : null;
}

/** '하루 기록' 시트 — 구간 하나가 한 줄, 휴가만 있는 날도 한 줄 */
export function buildDayRecordRows(month: string, members: readonly MonthMemberLike[], today: string): string[][] {
  const out: string[][] = [];
  for (const m of members) {
    for (const date of monthDayKeys(month)) {
      const d = m.days?.[date];
      if (!d) continue;
      const dateText = `${date.slice(5)} (${weekdayOf(date)})`;
      const who = [m.name, positionText(m), teamText(m)];
      const hasIn = hasCheckIn(d.periods, d.in);
      if (!hasIn && !toHm(d.out)) {
        if (d.vacation || (d.note ?? '').trim()) out.push([dateText, ...who, '', '', '', '', '', '', d.vacation ?? '', (d.note ?? '').trim()]);
        continue;
      }
      const periods: PeriodLike[] = d.periods && d.periods.length > 0
        ? d.periods
        : [{ in: d.in, out: d.out, inMethod: d.inMethod, outMethod: d.outMethod, inPlace: d.inPlace, outPlace: d.outPlace, inElderName: d.inElderName, outElderName: d.outElderName, minutes: d.workedMinutes }];
      periods.forEach((p, i) => {
        const pin = toHm(p.in);
        const pout = toHm(p.out);
        const marks: string[] = [];
        if (p.inMethod === 'MANUAL' || p.outMethod === 'MANUAL') marks.push('직접 입력');
        if (date < today && pin && !pout) marks.push('퇴근 안 찍음');
        if (i === 0 && d.vacation) marks.push(d.vacation);
        const minutes = p.minutes ?? (pin && pout ? minutesBetween(pin, pout) : null);
        out.push([
          dateText, ...who, String(i + 1), pin, placeText(p.inMethod, p.inPlace, p.inElderName),
          pout, placeText(p.outMethod, p.outPlace, p.outElderName),
          minutes != null ? String(minutes) : '', marks.join(', '), i === 0 ? (d.note ?? '').trim() : '',
        ]);
      });
    }
  }
  return out;
}

export const PERSON_TOTAL_HEADER = ['직원', '직책', '팀', '일한 날', '근무(분)', '근무 시간', '퇴근 안 찍은 날', '휴가 날', '직접 입력 날'] as const;

/** '사람별 합계' 시트 */
export function buildPersonTotalRows(members: readonly MonthMemberLike[], today: string): string[][] {
  return members.map((m) => {
    const s = memberSummary(m, today);
    return [m.name, positionText(m), teamText(m), String(s.workedDays), String(s.workedMinutes), formatWorked(s.workedMinutes), String(s.missingDays), String(s.vacationDays), String(s.manualDays)];
  });
}
