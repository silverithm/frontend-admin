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
  /** 알약을 놓지 말 자리(센터 핀 등) — 지도 칸 px */
  blocked?: { x0: number; y0: number; x1: number; y1: number }[];
  /** 고른 댁 말풍선이 위쪽에 차지하는 크기 */
  bubble?: { w: number; h: number };
}

interface Rect { x0: number; y0: number; x1: number; y1: number }

/** 알약이 점의 어느 쪽에 붙는지 — 오른쪽을 먼저, 막히면 왼쪽·위·아래 */
export type LabelPos = 'r' | 'l' | 't' | 'b';
const POSITIONS: LabelPos[] = ['r', 'l', 't', 'b'];

const overlap = (a: Rect, b: Rect, gap: number) =>
  a.x0 < b.x1 + gap && b.x0 < a.x1 + gap && a.y0 < b.y1 + gap && b.y0 < a.y1 + gap;

/** 이름 알약 너비 추정 — 한글은 넓고 숫자·영문은 좁다. 안쪽 여백 포함 */
export function estimateLabelWidth(name: string): number {
  let w = 14;
  for (const ch of name) w += /[\u3131-\u318e\uac00-\ud7a3]/.test(ch) ? 11.5 : 6.5;
  return w;
}

function rectFor(c: LabelCandidate, pos: LabelPos, height: number, offset: number): Rect {
  switch (pos) {
    case 'r': return { x0: c.x + offset, x1: c.x + offset + c.width, y0: c.y - height / 2, y1: c.y + height / 2 };
    case 'l': return { x0: c.x - offset - c.width, x1: c.x - offset, y0: c.y - height / 2, y1: c.y + height / 2 };
    case 't': return { x0: c.x - c.width / 2, x1: c.x + c.width / 2, y0: c.y - offset - height, y1: c.y - offset };
    default: return { x0: c.x - c.width / 2, x1: c.x + c.width / 2, y0: c.y + offset, y1: c.y + offset + height };
  }
}

/**
 * 보일 이름 알약과 놓을 자리를 고른다. 고른 댁(selected)은 말풍선으로 따로 그리므로 알약은 만들지 않고 그 자리를 비워 둔다.
 * 나머지는 들어온 차례대로: 먼저 다른 점을 가리지 않는 자리를, 없으면 점만 살짝 가리는 자리를 오른쪽·왼쪽·위·아래 순으로 찾고,
 * 이미 놓인 알약·말풍선과 겹치거나 지도 칸 밖이면 건너뛴다. 못 놓은 댁은 점만 보인다.
 */
export function pickLabelIds(cands: readonly LabelCandidate[], opts: LabelOptions = {}): Map<number, LabelPos> {
  const { height = 20, gap = 2, offset = 8, dot = 14, view, bubble = { w: 200, h: 64 }, blocked = [] } = opts;
  const shown = new Map<number, LabelPos>();
  const taken: Rect[] = [...blocked];
  for (const c of cands) {
    if (c.selected) taken.push({ x0: c.x - bubble.w / 2, x1: c.x + bubble.w / 2, y0: c.y - 12 - bubble.h, y1: c.y + 12 });
  }
  const dots = cands.map((c) => ({
    id: c.id,
    r: { x0: c.x - dot / 2, x1: c.x + dot / 2, y0: c.y - dot / 2, y1: c.y + dot / 2 } as Rect,
  }));
  const inView = (r: Rect) => !view || (r.x0 >= 0 && r.y0 >= 0 && r.x1 <= view.w && r.y1 <= view.h);
  for (const c of cands) {
    if (c.selected) continue;
    let done = false;
    for (const avoidDots of [true, false]) {
      for (const pos of POSITIONS) {
        const r = rectFor(c, pos, height, offset);
        if (!inView(r)) continue;
        if (taken.some((t) => overlap(r, t, gap))) continue;
        if (avoidDots && dots.some((d) => d.id !== c.id && overlap(r, d.r, 0))) continue;
        taken.push(r);
        shown.set(c.id, pos);
        done = true;
        break;
      }
      if (done) break;
    }
  }
  return shown;
}
