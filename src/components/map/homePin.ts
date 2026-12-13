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
): void {
  if (!enabled) return;
  const cands = [];
  for (const p of pins) {
    let pt: { x: number; y: number } | null = null;
    try { pt = project(p.at); } catch { pt = null; }
    if (pt) cands.push({ id: p.id, x: pt.x, y: pt.y, width: p.width, selected: p.selected });
  }
  const on = pickLabelIds(cands, { view });
  for (const p of pins) p.el.dataset.label = on.has(p.id) ? 'on' : 'off';
}
