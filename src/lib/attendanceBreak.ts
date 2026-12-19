import { formatWorked } from './attendanceDisplay.ts';

/** 휴게시간 자동 빼기 설정 도우미 — 저장 전 검사는 서버(BreakRules·BreakPolicy)와 같은 규칙 */
export interface BreakRuleLike { afterMin: number; deductMin: number }
export interface BreakWindowLike { name: string; start: string; end: string }
export interface BreakDraft { mode: 'OFF' | 'WINDOW' | 'HOURS'; rules: BreakRuleLike[]; windows: BreakWindowLike[] }

export const MAX_WINDOWS = 8;

export function sameBreak(a: BreakDraft, b: BreakDraft): boolean {
  return a.mode === b.mode
    && a.rules.length === b.rules.length
    && a.rules.every((r, i) => r.afterMin === b.rules[i].afterMin && r.deductMin === b.rules[i].deductMin)
    && a.windows.length === b.windows.length
    && a.windows.every((w, i) => w.name === b.windows[i].name && w.start === b.windows[i].start && w.end === b.windows[i].end);
}

/** "4시간 이상이면 30분 빼기" 같은 읽기 쉬운 글 */
export function breakRuleText(r: BreakRuleLike): string {
  return `${formatWorked(r.afterMin) || '0분'} 이상이면 ${formatWorked(r.deductMin) || '0분'} 빼기`;
}

/** "HH:mm" → 분, 못 읽으면 null ("24:00"은 1440) */
export function clockToMin(t: string): number | null {
  const m = /^(\d{1,2}):(\d{2})$/.exec(t.trim());
  if (!m) return null;
  const v = Number(m[1]) * 60 + Number(m[2]);
  return Number(m[2]) < 60 && v <= 1440 ? v : null;
}

/** 휴게시간대 한 줄 글 — "점심 12:00~13:00 (1시간)" */
export function windowText(w: BreakWindowLike): string {
  const a = clockToMin(w.start); const b = clockToMin(w.end);
  const len = a != null && b != null && b > a ? ` (${formatWorked(b - a)})` : '';
  return `${w.name || '휴게'} ${w.start}~${w.end}${len}`;
}

/** 휴게시간대의 하루 합계(분) — 겹치는 시간은 한 번만 센다 */
export function windowsTotalMin(ws: readonly BreakWindowLike[]): number {
  const iv = ws.map((w) => [clockToMin(w.start), clockToMin(w.end)] as const)
    .filter((x): x is readonly [number, number] => x[0] != null && x[1] != null && x[1] > x[0])
    .map((x) => [x[0], x[1]] as [number, number])
    .sort((a, b) => a[0] - b[0]);
  let total = 0; let end = -1;
  for (const [s, e] of iv) {
    const from = Math.max(s, end);
    if (e > from) total += e - from;
    end = Math.max(end, e);
  }
  return total;
}

/** 근무 시간 기준 검사 — 문제가 있으면 안내 문구, 없으면 null */
export function breakDraftProblem(rules: readonly BreakRuleLike[]): string | null {
  if (rules.length === 0) return '기준을 하나 이상 넣어 주세요';
  const seen = new Set<number>();
  for (const r of rules) {
    if (r.afterMin < 30 || r.afterMin > 1440) return '근무 기준 시간은 30분~24시간 사이로 넣어 주세요';
    if (r.deductMin < 0 || r.deductMin > 240 || r.deductMin >= r.afterMin) return '뺄 휴게시간은 근무 기준보다 짧게(최대 4시간) 넣어 주세요';
    if (seen.has(r.afterMin)) return '같은 근무 기준이 두 번 들어 있어요';
    seen.add(r.afterMin);
  }
  return null;
}

/** 휴게시간대 검사 */
export function windowsProblem(ws: readonly BreakWindowLike[], required: boolean): string | null {
  if (ws.length === 0) return required ? '휴게시간대를 하나 이상 넣어 주세요' : null;
  if (ws.length > MAX_WINDOWS) return `휴게시간대는 ${MAX_WINDOWS}개까지 넣을 수 있어요`;
  for (const w of ws) {
    if (!w.name.trim() || w.name.trim().length > 20) return '휴게시간대 이름은 1~20자로 넣어 주세요';
    const a = clockToMin(w.start); const b = clockToMin(w.end);
    if (a == null || b == null) return '휴게시간대의 시작·끝 시각을 넣어 주세요';
    if (b - a < 5) return `‘${w.name.trim()}’은 시작이 끝보다 5분 이상 빨라야 해요`;
  }
  return null;
}

/** 지금 방식으로 저장하려면 고쳐야 할 것 — 안 쓰는 방식은 보지 않는다 */
export function breakProblem(d: BreakDraft): string | null {
  if (d.mode === 'WINDOW') return windowsProblem(d.windows, true);
  if (d.mode === 'HOURS') return breakDraftProblem(d.rules) ?? windowsProblem(d.windows, false);
  return null;
}

/** 분 → 입력 칸 글자("4", "4.5") */
export function hoursText(min: number): string {
  const h = min / 60;
  return Number.isInteger(h) ? String(h) : String(Math.round(h * 10) / 10);
}

/** 입력 글자(시간) → 분. 0.5시간 간격으로 맞춘다 */
export function hoursToMin(text: string, prev: number): number {
  const t = text.replace(/[^0-9.]/g, '');
  if (t === '' || t === '.') return 0;
  const h = Number(t);
  if (!Number.isFinite(h)) return prev;
  return Math.round(h * 2) * 30;
}

/** 명단 보기 거르기 */
export type RosterView = 'all' | 'in' | 'out';

export function rosterFilter<T extends { name: string; excluded: boolean; team?: string | null; position?: string | null }>(
  rows: readonly T[], view: RosterView, query: string,
): T[] {
  const q = query.trim();
  return rows.filter((r) => (view === 'all' || (view === 'in' ? !r.excluded : r.excluded))
    && (!q || r.name.includes(q) || (r.team ?? '').includes(q) || (r.position ?? '').includes(q)));
}
