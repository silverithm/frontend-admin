'use client';

/**
 * 송영 지도(예비) — leaflet을 직접 감싼 얇은 클라이언트 컴포넌트(react-leaflet 없음).
 * 카카오 지도 키가 없거나 카카오 지도를 못 불러올 때 TransportMap이 이쪽으로 바꿔 그린다.
 * 그림 마커 대신 circleMarker·polyline·circle만 쓴다(번들러 아이콘 문제가 없고 토큰 색을 그대로 쓴다).
 * 색은 CSS 토큰을 getComputedStyle로 읽는다. 타일은 OpenStreetMap, 출처 표시 필수.
 */
import { useEffect, useRef } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import styles from './TransportMap.module.css';
import { applyHomeLabels, createCenterPin, createHomePin, createMeDot, createPendingPin, type HomePin } from './homePin';
import { createScanPin } from './scanPin';
import { type LatLng, type TransportMapProps } from './mapTypes';

export type { LatLng, MapTrip, MapHome, MapCheck, TransportMapProps } from './mapTypes';

const DEFAULT_VIEW: LatLng = [36.5, 127.8]; // 대한민국 가운데
const OSM_URL = 'https://tile.openstreetmap.org/{z}/{x}/{y}.png';

function token(el: HTMLElement, name: string, fallback: string): string {
  const v = getComputedStyle(el).getPropertyValue(name).trim();
  return v || fallback;
}

export default function LeafletMap({
  center, homes, homeLabels, onHomeClick, areas, me, pending, fitPoints, trips, checks, markers, onMarkerClick, fitKey, onMapClick, focus, height = 360, ariaLabel,
}: TransportMapProps) {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const layerRef = useRef<L.LayerGroup | null>(null);
  const clickRef = useRef(onMapClick);
  const lastFit = useRef<string | number | undefined>(undefined);
  const fitted = useRef(false);
  const pinsRef = useRef<HomePin[]>([]);
  const labelsOnRef = useRef(false);
  const centerRef = useRef(center);
  const relabelRef = useRef<() => void>(() => undefined);

  useEffect(() => {
    clickRef.current = onMapClick;
  }, [onMapClick]);

  // 지도는 한 번만 만든다
  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;
    const map = L.map(host, { center: DEFAULT_VIEW, zoom: 7, zoomControl: true, attributionControl: true, zoomSnap: 0.25 });
    L.tileLayer(OSM_URL, { maxZoom: 19, attribution: '© OpenStreetMap' }).addTo(map);
    layerRef.current = L.layerGroup().addTo(map);
    map.on('click', (e: L.LeafletMouseEvent) => clickRef.current?.(e.latlng.lat, e.latlng.lng));
    mapRef.current = map;
    // 확대·이동이 끝나면 이름 알약을 다시 고른다(같은 규칙 — 카카오와 같다)
    const relabel = () => {
      const size = map.getSize();
      applyHomeLabels(pinsRef.current, (at) => {
        const pt = map.latLngToContainerPoint(at);
        return { x: pt.x, y: pt.y };
      }, { w: size.x, h: size.y }, labelsOnRef.current, centerRef.current?.at, centerRef.current?.label || '센터', host);
    };
    map.on('moveend zoomend resize', relabel);
    relabelRef.current = relabel;
    // 처음 그릴 때 칸 크기가 아직 0일 수 있다
    const raf = window.requestAnimationFrame(() => map.invalidateSize());
    const ro = new ResizeObserver(() => map.invalidateSize());
    ro.observe(host);
    return () => {
      window.cancelAnimationFrame(raf);
      ro.disconnect();
      map.remove();
      mapRef.current = null;
      layerRef.current = null;
      fitted.current = false;
      pinsRef.current = [];
    };
  }, []);

  // 내용이 바뀔 때마다 겹쳐 그린다
  useEffect(() => {
    const map = mapRef.current;
    const layer = layerRef.current;
    const host = hostRef.current;
    if (!map || !layer || !host) return;
    layer.clearLayers();
    pinsRef.current = [];
    labelsOnRef.current = !!homeLabels;
    centerRef.current = center;

    const accent = token(host, '--color-accent', '#0f766e');
    const danger = token(host, '--color-text-red', '#a50c25');
    const surface = token(host, '--color-background-card', '#ffffff');
    const bounds: LatLng[] = [];
    const add = (p: LatLng) => bounds.push(p);

    if (center) {
      L.circle(center.at, { radius: center.radiusM, color: accent, weight: 2, fillColor: accent, fillOpacity: 0.08, interactive: false }).addTo(layer);
      L.marker(center.at, { icon: L.divIcon({ html: createCenterPin(center.label || '센터'), className: styles.leafletPin, iconSize: [0, 0] }), interactive: false, keyboard: false, zIndexOffset: 800 }).addTo(layer);
      add(center.at);
    }

    for (const a of areas ?? []) {
      const col = token(host, a.colorToken, accent);
      L.circle(a.at, { radius: a.radiusM, color: col, weight: 2, opacity: 0.8, fillColor: col, fillOpacity: 0.1, interactive: false }).addTo(layer);
      add(a.at);
    }

    // 어르신 댁 — 점(+이름 알약·말풍선). 고른 댁이 위에 놓인다
    for (const h of homes ?? []) {
      const pin = createHomePin(h, !!homeLabels, onHomeClick);
      pinsRef.current.push(pin);
      L.marker(h.at, {
        icon: L.divIcon({ html: pin.el, className: styles.leafletPin, iconSize: [0, 0] }),
        keyboard: false,
        interactive: !!onHomeClick,
        bubblingMouseEvents: false,
        zIndexOffset: h.selected ? 1000 : 0,
      }).addTo(layer);
      add(h.at);
    }

    if (me) {
      L.marker(me.at, { icon: L.divIcon({ html: createMeDot(), className: styles.leafletPin, iconSize: [0, 0] }), interactive: false, keyboard: false, zIndexOffset: 1500 }).addTo(layer);
      add(me.at);
    }

    if (pending) {
      L.marker(pending.at, { icon: L.divIcon({ html: createPendingPin(pending.label), className: styles.leafletPin, iconSize: [0, 0] }), interactive: false, keyboard: false, zIndexOffset: 2000 }).addTo(layer);
    }

    for (const t of trips ?? []) {
      const color = token(host, t.colorToken, accent);
      const weight = t.highlighted ? 6 : 4;
      const opacity = t.dimmed ? 0.25 : 0.9;
      if (t.points.length > 1) {
        L.polyline(t.points, { color, weight, opacity, lineJoin: 'round', interactive: false }).addTo(layer);
      }
      t.points.forEach(add);
      if (t.start) {
        L.circleMarker(t.start, { radius: 6, color: surface, weight: 2, fillColor: color, fillOpacity: opacity, bubblingMouseEvents: false })
          .bindTooltip('출발')
          .addTo(layer);
        add(t.start);
      }
      if (t.end) {
        L.circleMarker(t.end, { radius: 6, color, weight: 3, fillColor: surface, fillOpacity: 1, bubblingMouseEvents: false })
          .bindTooltip('끝')
          .addTo(layer);
        add(t.end);
      }
      if (!t.dimmed) {
        for (const s of t.stops ?? []) {
          L.circleMarker(s.at, { radius: 4, color, weight: 2, fillColor: surface, fillOpacity: 1, bubblingMouseEvents: false }).bindTooltip(s.label).addTo(layer);
          add(s.at);
        }
      }
    }

    for (const c of checks ?? []) {
      L.circleMarker(c.at, {
        radius: 6,
        color: surface,
        weight: 2,
        fillColor: c.ok ? accent : danger,
        fillOpacity: c.ok ? 1 : 0.7,
        bubblingMouseEvents: false,
      })
        .bindTooltip(c.label)
        .addTo(layer);
      // 안 된 기록은 멀리 떨어져 있기 쉬워서 화면 맞추기에서는 뺀다(점은 그대로 그린다)
      if (c.ok) add(c.at);
    }

    // 출퇴근 핀 — 종류 색 + 숫자. 거절은 화면 맞추기에서 뺀다
    for (const m of markers ?? []) {
      L.marker(m.at, {
        icon: L.divIcon({ html: createScanPin(m, onMarkerClick), className: styles.leafletPin, iconSize: [0, 0] }),
        keyboard: false,
        interactive: !!onMarkerClick,
        bubblingMouseEvents: false,
        zIndexOffset: m.selected ? 1200 : 300,
      }).addTo(layer);
      if (m.kind !== 'rejected') add(m.at);
    }

    // 처음 그릴 때와 fitKey가 바뀔 때만 화면을 맞춘다(댁을 눌러 저장할 때마다 지도가 튀지 않게)
    if (!fitted.current || lastFit.current !== fitKey) {
      const pts = fitPoints ?? bounds;
      if (pts.length > 0) {
        map.fitBounds(L.latLngBounds(pts), { padding: [20, 20], maxZoom: 16, animate: false });
        fitted.current = true;
      }
      lastFit.current = fitKey;
    }
    relabelRef.current();
  }, [center, homes, homeLabels, onHomeClick, areas, me, pending, fitPoints, trips, checks, markers, onMarkerClick, fitKey]);

  // 주소 찾기로 고른 자리로 옮긴다
  useEffect(() => {
    const map = mapRef.current;
    if (map && focus) map.setView(focus.at, 16, { animate: false });
  }, [focus]);

  return (
    <div
      ref={hostRef}
      className={styles.map}
      style={{ height }}
      role="application"
      aria-label={ariaLabel}
      data-clickable={onMapClick ? 'true' : 'false'}
      data-fill={height === '100%' ? 'true' : 'false'}
    />
  );
}
