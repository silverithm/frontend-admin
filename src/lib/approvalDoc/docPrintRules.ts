/**
 * 문서형 결재 인쇄 규칙 중 화면에 의존하지 않는 부분.
 * 시안 QA(.unlazy/approval-editor/qa)에서 시험한 규칙을 그대로 옮겼다.
 */

/** 열 폭 합이 이 값보다 크면 쪽에 안 들어간다고 보고 비율로 바꾼다 (A4 세로 본문 폭 ≈ 680px) */
export const PRINT_MAX_TABLE_PX = 700;

/** 폭(px) 목록이 쪽보다 넓으면 비율(%) 문자열 목록으로, 아니면 null */
export function scaleColumnWidths(widths: number[], maxPx = PRINT_MAX_TABLE_PX): string[] | null {
  const known = widths.filter((w) => w > 0);
  const sum = known.reduce((a, b) => a + b, 0);
  if (sum <= maxPx || known.length === 0) return null;
  // 폭을 모르는 열은 아는 열의 평균으로 친다
  const avg = sum / known.length;
  const full = widths.map((w) => (w > 0 ? w : avg));
  const total = full.reduce((a, b) => a + b, 0);
  return full.map((w) => `${((w / total) * 100).toFixed(2)}%`);
}

/** 방향에 맞는 @page 규칙. 쪽 번호는 Chrome·Edge 에서만 나온다(안 나와도 문서는 정상). */
export function pageRule(orientation: 'portrait' | 'landscape'): string {
  const size = orientation === 'landscape' ? 'A4 landscape' : 'A4';
  return `@page{size:${size};margin:15mm 15mm 18mm;@bottom-center{content:counter(page) " / " counter(pages);font-size:9pt;color:#666}}`;
}
