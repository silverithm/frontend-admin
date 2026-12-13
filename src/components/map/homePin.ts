/**
 * 어르신 댁 점 — 카카오·Leaflet이 같은 DOM·같은 CSS로 그린다(점 + 이름 알약 + 고른 댁 말풍선).
 * 알약은 겹치지 않는 것만 켠다(lib/mapLabels.pickLabelIds): 멀리서는 점만, 가까이 가면 이름이 늘어난다.
 */
import { estimateLabelWidth, pickLabelIds } from '@/lib/mapLabels';
import styles from './TransportMap.module.css';
import type { LatLng, MapHome } from './mapTypes';

export interface HomePin {
  id: number;
  at: LatLng;
  el: HTMLElement;
  width: number;
  selected: boolean;
}

function span(cls: string, text?: string): HTMLSpanElement {
  const e = document.createElement('span');
  e.className = cls;
  if (text !== undefined) e.textContent = text;
  return e;
}

/** 댁 점 한 개. labels가 꺼져 있으면 점만(옛 송영 화면과 같은 모양) */
export function createHomePin(h: MapHome, labels: boolean, onClick?: (id: number) => void): HomePin {
  const name = h.name ?? h.label;
  const el = document.createElement('div');
  el.className = styles.homePin;
  el.dataset.label = 'off';
  if (h.selected) el.dataset.selected = 'true';
  if (onClick) el.dataset.clickable = 'true';
  el.title = h.label;
  el.appendChild(span(styles.homeDot));
  if (labels) {
    el.appendChild(span(styles.homeTag, name));
    if (h.selected) {
      const bubble = document.createElement('div');
      bubble.className = styles.homeBubble;
      bubble.appendChild(span(styles.homeBubbleName, name));
      if (h.address) bubble.appendChild(span(styles.homeBubbleSub, h.address));
      el.appendChild(bubble);
    }
  }
  if (onClick) {
    el.addEventListener('click', (e) => {
      e.stopPropagation();
      onClick(h.id);
    });
  }
  return { id: h.id, at: h.at, el, width: estimateLabelWidth(name), selected: !!h.selected };
}

const BUILDING_SVG = '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'
  + '<path d="M6 22V4a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2v18Z"/><path d="M6 12H4a2 2 0 0 0-2 2v6a2 2 0 0 0 2 2h2"/><path d="M18 9h2a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2h-2"/>'
  + '<path d="M10 6h4"/><path d="M10 10h4"/><path d="M10 14h4"/><path d="M10 18h4"/></svg>';

/** 센터(기관) 핀 — 틸 바탕 흰 건물 아이콘(lucide Building2 모양) + 늘 보이는 이름. 어르신 댁의 작은 점과 확실히 다르게 */
export function createCenterPin(label: string): HTMLElement {
  const el = document.createElement('div');
  el.className = styles.centerPin;
  el.title = label;
  const badge = span(styles.centerBadge);
  badge.innerHTML = BUILDING_SVG;
  el.appendChild(badge);
  el.appendChild(span(styles.centerTag, label));
  return el;
}

/** 저장 전 임시 핀 */
export function createPendingPin(label: string): HTMLElement {
  const el = document.createElement('div');
  el.className = styles.pendingPin;
  el.appendChild(span(styles.pendingDot));
  el.appendChild(span(styles.pendingTag, label));
  return el;
}

/** 내 위치 파란 점 */
export function createMeDot(): HTMLElement {
  const el = document.createElement('div');
  el.className = styles.mePin;
  el.title = '내 위치';
  el.appendChild(span(styles.meDot));
  return el;
}

/** 보일 알약만 켠다. project가 점을 지도 칸 px로 바꿔 준다(못 바꾸면 알약 없이 점만) */
export function applyHomeLabels(
  pins: readonly HomePin[],
  project: (at: LatLng) => { x: number; y: number } | null,
  view: { w: number; h: number },
  enabled: boolean,
  /** 센터 핀 자리 — 그 위에는 알약을 놓지 않는다 */
  centerAt?: LatLng | null,
  centerLabel?: string,
  host?: HTMLElement | null,
): void {
  if (!enabled) {
    // 이름 알약을 껐으면 남아 있던 알약 상태와 '확대하면 보여요' 안내도 걷는다
    for (const p of pins) p.el.dataset.label = 'off';
    host?.querySelector<HTMLElement>(`.${styles.hiddenNote}`)?.remove();
    return;
  }
  const cands = [];
  for (const p of pins) {
    let pt: { x: number; y: number } | null = null;
    try { pt = project(p.at); } catch { pt = null; }
    if (pt) cands.push({ id: p.id, x: pt.x, y: pt.y, width: p.width, selected: p.selected });
  }
  let blocked;
  if (centerAt) {
    try {
      const c = project(centerAt);
      if (c) {
        const half = Math.max(20, estimateLabelWidth(centerLabel || '센터') / 2);
        blocked = [{ x0: c.x - half, x1: c.x + half, y0: c.y - 16, y1: c.y + 40 }];
      }
    } catch { /* 센터 자리를 못 구하면 그냥 둔다 */ }
  }
  const on = pickLabelIds(cands, { view, blocked });
  for (const p of pins) p.el.dataset.label = on.get(p.id) ?? 'off';
  if (host) {
    // 화면 밖 점은 세지 않는다 — 한 댁을 크게 본 때 '이름 77개는 확대하면 보여요'가 뜨던 것
    const visible = new Set(cands.filter((c) => c.x >= 0 && c.y >= 0 && c.x <= view.w && c.y <= view.h).map((c) => c.id));
    const hidden = pins.filter((p) => !p.selected && visible.has(p.id) && !on.has(p.id)).length;
    let note = host.querySelector<HTMLElement>(`.${styles.hiddenNote}`);
    if (hidden === 0) { note?.remove(); return; }
    if (!note) {
      note = document.createElement('div');
      note.className = styles.hiddenNote;
      host.appendChild(note);
    }
    note.textContent = `이름 ${hidden}개는 확대하면 보여요`;
  }
}
