/**
 * 지도 이름 라벨 규칙 (2026-12-13) — 어르신 댁 점마다 이름 알약을 다 붙이면 78곳이 겹쳐 읽을 수 없다.
 * 화면 좌표(px)로 옮긴 뒤 겹치지 않는 것만 보이게 한다: 멀리서는 점만, 가까이 가면 이름이 늘어난다.
 * 카카오·Leaflet이 같은 규칙을 쓰도록 지도 종류와 상관없는 순수 함수로 둔다.
 */

export interface LabelCandidate {
  id: number;
  /** 지도 칸 안의 점 위치(px) */
  x: number;
  y: number;
  /** 알약 너비(px) — estimateLabelWidth */
  width: number;
  selected?: boolean;
}

export interface LabelOptions {
  /** 알약 높이 */
  height?: number;
  /** 알약끼리 최소 간격 */
  gap?: number;
  /** 점 중심에서 알약 왼쪽까지 */
  offset?: number;
  /** 점 한 개가 차지하는 크기(다른 점을 가리지 않게 피한다) */
  dot?: number;
  /** 지도 칸 크기 — 밖에 있는 점은 라벨을 만들지 않는다 */
  view?: { w: number; h: number };
  /** 고른 댁 말풍선이 위쪽에 차지하는 크기 */
  bubble?: { w: number; h: number };
}

interface Rect { x0: number; y0: number; x1: number; y1: number }

const overlap = (a: Rect, b: Rect, gap: number) =>
  a.x0 < b.x1 + gap && b.x0 < a.x1 + gap && a.y0 < b.y1 + gap && b.y0 < a.y1 + gap;

/** 이름 알약 너비 추정 — 한글은 넓고 숫자·영문은 좁다. 안쪽 여백 포함 */
export function estimateLabelWidth(name: string): number {
  let w = 16;
  for (const ch of name) w += /[ㄱ-ㆎ가-힣]/.test(ch) ? 12 : 7;
  return w;
}

/**
 * 보일 이름 알약을 고른다. 고른 댁(selected)은 늘 말풍선으로 따로 그리므로 여기서는 알약을 만들지 않고
 * 그 말풍선 자리를 비워 둔다. 나머지는 들어온 차례대로, 이미 놓인 알약·다른 점·말풍선과 겹치지 않을 때만 켠다.
 */
export function pickLabelIds(cands: readonly LabelCandidate[], opts: LabelOptions = {}): Set<number> {
  const { height = 22, gap = 3, offset = 9, dot = 14, view, bubble = { w: 200, h: 64 } } = opts;
  const shown = new Set<number>();
  const taken: Rect[] = [];
  for (const c of cands) {
    if (c.selected) taken.push({ x0: c.x - bubble.w / 2, x1: c.x + bubble.w / 2, y0: c.y - 12 - bubble.h, y1: c.y + 12 });
  }
  const dots: { id: number; r: Rect }[] = cands.map((c) => ({
    id: c.id,
    r: { x0: c.x - dot / 2, x1: c.x + dot / 2, y0: c.y - dot / 2, y1: c.y + dot / 2 },
  }));
  for (const c of cands) {
    if (c.selected) continue;
    if (view && (c.x < 0 || c.y < 0 || c.x + offset + c.width > view.w || c.y > view.h)) continue;
    const r: Rect = { x0: c.x + offset, x1: c.x + offset + c.width, y0: c.y - height / 2, y1: c.y + height / 2 };
    if (taken.some((t) => overlap(r, t, gap))) continue;
    if (dots.some((d) => d.id !== c.id && overlap(r, d.r, 0))) continue;
    taken.push(r);
    shown.add(c.id);
  }
  return shown;
}
