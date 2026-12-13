/** 채울 칸 값 계산 — 화면에 의존하지 않는 순수 함수 (node --test 로 검증) */

export interface CalcField {
  key: string;
  type: string;
  value: string;
  /** 합계에 더해지는 묶음 이름 */
  group?: string | null;
  /** 'sum:<묶음>' 이면 이 칸은 묶음의 합계를 보여 준다(읽기 전용) */
  calc?: string | null;
}

/** "1,234.5" · "1234" → 숫자. 비었거나 숫자가 아니면 null */
export function parseNumber(raw: string | null | undefined): number | null {
  if (raw == null) return null;
  const cleaned = String(raw).replace(/[,\s원]/g, '');
  if (cleaned === '' || cleaned === '-' || cleaned === '.') return null;
  const n = Number(cleaned);
  return Number.isFinite(n) ? n : null;
}

/** 소수 둘째 자리까지 쓰고 뒤의 0은 뗀다. 1000 → "1000" (콤마는 화면에서 붙인다) */
export function formatNumberValue(n: number): string {
  const r = Math.round(n * 100) / 100;
  return Number.isInteger(r) ? String(r) : String(r);
}

/** 화면 표시용 — 3자리 콤마 */
export function formatNumberDisplay(raw: string): string {
  const n = parseNumber(raw);
  if (n === null) return raw;
  return new Intl.NumberFormat('ko-KR', { maximumFractionDigits: 2 }).format(n);
}

/**
 * 합계 칸의 새 값을 계산한다. 바뀌어야 하는 칸만 {key: 새 값} 으로 돌려준다.
 * 더할 칸이 하나도 없으면 빈 값(합계 칸을 비움).
 */
export function computeSums(fields: CalcField[]): Record<string, string> {
  const changes: Record<string, string> = {};
  for (const f of fields) {
    const m = f.calc ? /^sum:([a-z0-9_]{1,20})$/.exec(f.calc) : null;
    if (!m) continue;
    const group = m[1];
    let total = 0;
    let any = false;
    for (const g of fields) {
      if (g === f || g.type !== 'number' || g.group !== group) continue;
      const n = parseNumber(g.value);
      if (n !== null) {
        total += n;
        any = true;
      }
    }
    const next = any ? formatNumberValue(total) : '';
    if (next !== f.value) changes[f.key] = next;
  }
  return changes;
}

/** 필수인데 비어 있는 첫 칸의 라벨. 없으면 null */
export function firstMissingRequired(
  fields: Array<{ key: string; label: string; required: boolean; type: string; value: string }>,
): { key: string; label: string } | null {
  for (const f of fields) {
    if (!f.required) continue;
    // 체크 칸은 '체크해야 통과'가 아니라 '값이 정해졌는가'로 본다 — 필수 체크 칸은 true 여야 한다
    const empty = f.type === 'checkbox' ? f.value !== 'true' : f.value.trim() === '';
    if (empty) return { key: f.key, label: f.label };
  }
  return null;
}
