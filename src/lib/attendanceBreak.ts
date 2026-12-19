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
