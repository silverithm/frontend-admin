import { formatWorked } from './attendanceDisplay.ts';

/** 휴게시간 자동 빼기 설정 도우미 — 저장 전 검사는 서버(BreakRules.validate)와 같은 규칙 */
export interface BreakRuleLike { afterMin: number; deductMin: number }

export function sameBreak(a: { on: boolean; rules: BreakRuleLike[] }, b: { on: boolean; rules: BreakRuleLike[] }): boolean {
  return a.on === b.on && a.rules.length === b.rules.length
    && a.rules.every((r, i) => r.afterMin === b.rules[i].afterMin && r.deductMin === b.rules[i].deductMin);
}

/** "4시간 이상이면 30분" 같은 읽기 쉬운 글 */
export function breakRuleText(r: BreakRuleLike): string {
  return `${formatWorked(r.afterMin) || '0분'} 이상이면 ${formatWorked(r.deductMin) || '0분'} 빼기`;
}

/** 문제가 있으면 안내 문구, 없으면 null */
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

/** 분 → 입력 칸 글자("4", "4.5") */
export function hoursText(min: number): string {
  const h = min / 60;
  return Number.isInteger(h) ? String(h) : String(Math.round(h * 10) / 10);
}

/** 입력 글자(시간) → 분. 0.5시간 간격으로 맞추고, 숫자가 아니면 이전 값 */
export function hoursToMin(text: string, prev: number): number {
  const t = text.replace(/[^0-9.]/g, '');
  if (t === '' || t === '.') return 0;
  const h = Number(t);
  if (!Number.isFinite(h)) return prev;
  return Math.round(h * 2) * 30;
}
