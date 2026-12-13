/**
 * 문서형 결재 PDF — 화면을 이미지로 찍어 A4 높이로 자를 때 '줄(tr)이 반으로 갈리지 않게' 자를 자리를 정한다.
 * (시험: 현재 방식은 표 줄이 쪽 경계에서 반으로 잘렸다 — QA 13)
 * 화면에 의존하지 않는 순수 함수라 node --test 로 검증한다.
 */

export interface Band { top: number; bottom: number }

export interface TableGeom {
  top: number;
  bottom: number;
  /** 머리줄(thead) 영역. 없으면 null */
  header: Band | null;
}

export interface Slice {
  from: number;
  to: number;
  /** 이 쪽 맨 위에 다시 그릴 머리줄 영역(원본 좌표). 없으면 null */
  header: Band | null;
}

const MIN_FILL = 0.25;

/** limit 이하에서 줄 안을 가르지 않는 가장 큰 자리. 없으면 limit */
export function pickBreak(start: number, limit: number, rows: Band[], avail: number): number {
  // 쪽보다 훨씬 큰 줄은 어차피 쪽 안에 못 들어가니 가를 수 있게 둔다
  const hard = rows.filter((r) => r.bottom - r.top <= avail * 0.9);
  const inside = hard.find((r) => r.top < limit && r.bottom > limit);
  if (!inside) return limit;
  // 그 줄의 위에서 자른다 (너무 짧은 쪽이 되면 그냥 자른다)
  return inside.top > start + avail * MIN_FILL ? inside.top : limit;
}

/** 전체 높이를 쪽 높이로 자를 계획 */
export function planSlices(total: number, pageH: number, rows: Band[], tables: TableGeom[]): Slice[] {
  const out: Slice[] = [];
  let start = 0;
  let guard = 0;
  while (start < total - 0.5 && guard++ < 500) {
    // 표 안에서 시작하는 쪽이면 그 표의 머리줄을 다시 그린다
    const table = tables.find((t) => t.header && start >= t.header.bottom - 0.5 && start < t.bottom - 0.5) ?? null;
    const header = table?.header ?? null;
    const headerH = header ? header.bottom - header.top : 0;
    const avail = Math.max(pageH * 0.4, pageH - headerH);
    const limit = start + avail;
    if (limit >= total) {
      out.push({ from: start, to: total, header });
      break;
    }
    const to = Math.max(start + 1, pickBreak(start, limit, rows, avail));
    out.push({ from: start, to, header });
    start = to;
  }
  return out;
}
