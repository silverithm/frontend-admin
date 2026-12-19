/** 출퇴근 하루 현황 지도의 핀 한 개 — 종류 색 + (여러 개면) 숫자. 카카오·Leaflet이 같이 쓴다. */
import styles from './scanPin.module.css';
import type { MapScanMarker } from './mapTypes';

export function createScanPin(m: MapScanMarker, onClick?: (id: string) => void): HTMLElement {
  const el = document.createElement('div');
  el.className = styles.pin;
  el.title = m.label;
  const dot = document.createElement('span');
  dot.className = styles.dot;
  dot.dataset.kind = m.kind;
  if (m.selected) dot.dataset.selected = 'true';
  if (m.dim) dot.dataset.dim = 'true';
  if (m.count > 1) dot.textContent = String(m.count);
  el.appendChild(dot);
  if (onClick) {
    el.addEventListener('click', (e) => {
      e.stopPropagation();
      onClick(m.id);
    });
  }
  return el;
}
