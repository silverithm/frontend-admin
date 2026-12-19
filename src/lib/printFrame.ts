/**
 * 인쇄물 공용 틀 (2026-12-19) — 케어포 출력물처럼 맨 위에 둥근 제목 상자, 오른쪽에 기관명, 기본정보 표, 그 아래 본문.
 * 화면은 components/print/PrintFrame.tsx. 여기는 화면에 의존하지 않는 규칙만 둔다(테스트 가능).
 */

/** 모든 인쇄물의 기본 종이 여백 — 프린터가 못 찍는 가장자리(보통 4~6mm)보다 충분히 안쪽 */
export const PRINT_PAGE_MARGIN_MM = 15;

export interface PrintInfoCell {
  label: string;
  value: string | null | undefined;
}

/** 기본정보 표 한 줄 = 칸 2개(라벨·값 ×2). 칸 수가 홀수면 마지막 줄의 둘째 칸은 비운다 */
export function infoRows(cells: PrintInfoCell[]): Array<[PrintInfoCell, PrintInfoCell | null]> {
  const rows: Array<[PrintInfoCell, PrintInfoCell | null]> = [];
  for (let i = 0; i < cells.length; i += 2) rows.push([cells[i], cells[i + 1] ?? null]);
  return rows;
}

/** 칸 값이 비었으면 '-' — 인쇄 표에 빈칸이 생겨 누락처럼 보이지 않게 */
export function infoValue(v: string | null | undefined): string {
  const t = (v ?? '').trim();
  return t || '-';
}

/** 종이 폭(mm)에서 좌우 여백을 뺀 본문 폭 */
export function printContentWidthMm(paperMm: number, marginMm = PRINT_PAGE_MARGIN_MM): number {
  return paperMm - marginMm * 2;
}
