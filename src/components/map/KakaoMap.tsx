'use client';

/**
 * 송영 지도(카카오) — 카카오 지도 JS SDK를 직접 감싼다. 같은 입력(TransportMapProps)으로 LeafletMap과 똑같이 그린다.
 *  · 센터 반경은 Circle, 선은 Polyline, 점(댁·출근·태움·내림·출발·끝)은 작은 둥근 CustomOverlay(토큰 색).
 *  · 색은 CSS 토큰을 브라우저가 풀어 준 값(rgb)으로 읽어 #rrggbb로 바꿔 넘긴다.
 * SDK를 못 불러오면 onFail을 불러 TransportMap이 예비 지도로 바꾼다.
 */
import { useEffect, useRef } from 'react';
import { toHexColor } from '@/lib/mapColor';
import { loadKakaoSdk, kakaoKey, type Kakao } from './kakaoSdk';
import styles from './TransportMap.module.css';
import { applyHomeLabels, createCenterPin, createHomePin, createMeDot, createPendingPin, type HomePin } from './homePin';
import { createScanPin } from './scanPin';
import type { LatLng, TransportMapProps } from './mapTypes';

const DEFAULT_VIEW: LatLng = [36.5, 127.8];

/** 토큰(CSS 변수)이 풀린 색을 #rrggbb로. 못 읽으면 fallback */
function resolveColor(host: HTMLElement, name: string, fallback: string): string {
  const probe = document.createElement('span');
  probe.style.color = `var(${name})`;
  probe.style.display = 'none';
  host.appendChild(probe);
  const hex = toHexColor(getComputedStyle(probe).color);
  host.removeChild(probe);
  return hex ?? fallback;
}

export default function KakaoMap(props: TransportMapProps & { onFail: () => void }) {
  const { center, homes, trips, checks, fitKey, onMapClick, focus, height = 360, ariaLabel, onFail } = props;
  const hostRef = useRef<HTMLDivElement | null>(null);
  const kakaoRef = useRef<Kakao | null>(null);
  const mapRef = useRef<Kakao | null>(null);
  const shapesRef = useRef<Kakao[]>([]);
  const clickRef = useRef(onMapClick);
  const failRef = useRef(onFail);
  const lastFit = useRef<string | number | undefined>(undefined);
  const fitted = useRef(false);
  const pinsRef = useRef<HomePin[]>([]);
  // draw는 SDK가 늦게 준비돼도 가장 최근 입력으로 그리도록 늘 ref에서 읽는다
  const propsRef = useRef(props);
  propsRef.current = props;

  useEffect(() => {
    clickRef.current = onMapClick;
    failRef.current = onFail;
  }, [onMapClick, onFail]);

  // 보일 이름 알약만 켠다 — 카카오 좌표 → 지도 칸 px
  function labels() {
    const kakao = kakaoRef.current;
    const map = mapRef.current;
    const host = hostRef.current;
    if (!kakao || !map || !host) return;
    applyHomeLabels(
      pinsRef.current,
      (at) => {
        const pt = map.getProjection().containerPointFromCoords(new kakao.maps.LatLng(at[0], at[1]));
        return { x: pt.x, y: pt.y };
      },
      { w: host.clientWidth, h: host.clientHeight },
      !!propsRef.current.homeLabels,
      propsRef.current.center?.at,
      propsRef.current.center?.label || '센터',
      host,
    );
  }

  // 지도는 한 번만 만든다 — SDK가 준비되면 draw를 한 번 더 돌린다
  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;
    let alive = true;
    let ro: ResizeObserver | null = null;
    loadKakaoSdk(kakaoKey())
      .then((kakao: Kakao) => {
        if (!alive || !hostRef.current) return;
        const map = new kakao.maps.Map(host, { center: new kakao.maps.LatLng(DEFAULT_VIEW[0], DEFAULT_VIEW[1]), level: 12 });
        // 확대 단추는 왼쪽 위 — Leaflet과 같은 자리, 오른쪽 위 '전체 보기'와 겹치지 않게
        map.addControl(new kakao.maps.ZoomControl(), kakao.maps.ControlPosition.TOPLEFT);
        kakao.maps.event.addListener(map, 'click', (e: Kakao) => clickRef.current?.(e.latLng.getLat(), e.latLng.getLng()));
        // 확대·이동이 끝나면 이름 알약을 다시 고른다
        kakao.maps.event.addListener(map, 'idle', labels);
        kakaoRef.current = kakao;
        mapRef.current = map;
        ro = new ResizeObserver(() => { map.relayout(); labels(); });
        ro.observe(host);
        draw();
      })
      .catch(() => {
        if (alive) failRef.current();
      });
    return () => {
      alive = false;
      ro?.disconnect();
      clear();
      mapRef.current = null;
      kakaoRef.current = null;
      fitted.current = false;
    };
    // draw·clear는 ref만 읽는다
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function clear() {
    for (const s of shapesRef.current) s.setMap(null);
    shapesRef.current = [];
    pinsRef.current = [];
  }

  function draw() {
    const kakao = kakaoRef.current;
    const map = mapRef.current;
    const host = hostRef.current;
    if (!kakao || !map || !host) return;
    clear();
    const { center, homes, trips, checks, fitKey, areas, me, pending, homeLabels, onHomeClick, fitPoints, markers, onMarkerClick } = propsRef.current;
    const ll = (p: LatLng) => new kakao.maps.LatLng(p[0], p[1]);
    const accent = resolveColor(host, '--color-accent', '#0f766e');
    const danger = resolveColor(host, '--color-text-red', '#a50c25');
    const surface = resolveColor(host, '--color-background-card', '#ffffff');
    const bounds: LatLng[] = [];
    const add = (p: LatLng) => bounds.push(p);
    const keep = (shape: Kakao) => {
      shape.setMap(map);
      shapesRef.current.push(shape);
    };
    // 점 하나 — 둥근 칸. fill이 비면 속이 빈 점(끝 표시)
    const dot = (at: LatLng, o: { size: number; fill: string; border: string; borderW: number; opacity?: number; title: string; z?: number }) => {
      const el = document.createElement('div');
      const px = o.size * 2;
      el.style.cssText = `width:${px}px;height:${px}px;border-radius:50%;box-sizing:border-box;background:${o.fill};border:${o.borderW}px solid ${o.border};opacity:${o.opacity ?? 1};`;
      el.title = o.title;
      keep(new kakao.maps.CustomOverlay({ position: ll(at), content: el, xAnchor: 0.5, yAnchor: 0.5, zIndex: o.z ?? 2 }));
    };

    if (center) {
      keep(new kakao.maps.Circle({ center: ll(center.at), radius: center.radiusM, strokeWeight: 2, strokeColor: accent, strokeOpacity: 0.9, fillColor: accent, fillOpacity: 0.08 }));
      keep(new kakao.maps.CustomOverlay({ position: ll(center.at), content: createCenterPin(center.label || '센터'), xAnchor: 0, yAnchor: 0, zIndex: 5 }));
      add(center.at);
    }

    for (const a of areas ?? []) {
      const col = resolveColor(host, a.colorToken, accent);
      keep(new kakao.maps.Circle({ center: ll(a.at), radius: a.radiusM, strokeWeight: 2, strokeColor: col, strokeOpacity: 0.8, fillColor: col, fillOpacity: 0.1 }));
      add(a.at);
    }

    // 어르신 댁 — 점(+이름 알약·말풍선). 고른 댁이 위에 놓인다
    for (const h of homes ?? []) {
      const pin = createHomePin(h, !!homeLabels, onHomeClick);
      pinsRef.current.push(pin);
      keep(new kakao.maps.CustomOverlay({ position: ll(h.at), content: pin.el, xAnchor: 0, yAnchor: 0, zIndex: h.selected ? 6 : 2, clickable: !!onHomeClick }));
      add(h.at);
    }

    if (me) {
      keep(new kakao.maps.CustomOverlay({ position: ll(me.at), content: createMeDot(), xAnchor: 0, yAnchor: 0, zIndex: 7 }));
      add(me.at);
    }

    if (pending) {
      keep(new kakao.maps.CustomOverlay({ position: ll(pending.at), content: createPendingPin(pending.label), xAnchor: 0, yAnchor: 0, zIndex: 8 }));
    }

    for (const t of trips ?? []) {
      const color = resolveColor(host, t.colorToken, accent);
      const opacity = t.dimmed ? 0.25 : 0.9;
      if (t.points.length > 1) {
        keep(new kakao.maps.Polyline({ path: t.points.map(ll), strokeWeight: t.highlighted ? 6 : 4, strokeColor: color, strokeOpacity: opacity, strokeStyle: 'solid' }));
      }
      t.points.forEach(add);
      if (t.start) {
        dot(t.start, { size: 6, fill: color, border: surface, borderW: 2, opacity, title: '출발' });
        add(t.start);
      }
      if (t.end) {
        dot(t.end, { size: 6, fill: surface, border: color, borderW: 3, title: '끝' });
        add(t.end);
      }
      if (!t.dimmed) {
        for (const s of t.stops ?? []) {
          dot(s.at, { size: 4, fill: surface, border: color, borderW: 2, title: s.label });
          add(s.at);
        }
      }
    }

    for (const c of checks ?? []) {
      dot(c.at, { size: 6, fill: c.ok ? accent : danger, border: surface, borderW: 2, opacity: c.ok ? 1 : 0.7, title: c.label, z: 3 });
      // 안 된 기록은 멀리 떨어져 있기 쉬워서 화면 맞추기에서는 뺀다(점은 그대로 그린다)
      if (c.ok) add(c.at);
    }

    // 출퇴근 핀 — 종류 색 + 숫자. 거절은 화면 맞추기에서 뺀다
    for (const m of markers ?? []) {
      keep(new kakao.maps.CustomOverlay({ position: ll(m.at), content: createScanPin(m, onMarkerClick), xAnchor: 0, yAnchor: 0, zIndex: m.selected ? 9 : 4, clickable: !!onMarkerClick }));
      if (m.kind !== 'rejected') add(m.at);
    }

    if (!fitted.current || lastFit.current !== fitKey) {
      const pts = fitPoints ?? bounds;
      if (pts.length > 1) {
        const b = new kakao.maps.LatLngBounds();
        pts.forEach((p) => b.extend(ll(p)));
        map.setBounds(b, 20, 20, 20, 20);
        if (map.getLevel() < 3) map.setLevel(3);
        fitted.current = true;
      } else if (pts.length === 1) {
        map.setCenter(ll(pts[0]));
        map.setLevel(4);
        fitted.current = true;
      }
      lastFit.current = fitKey;
    }
    labels();
  }

  useEffect(() => {
    draw();
    // draw는 ref만 읽는다 — 입력이 바뀔 때만 다시 그린다
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [center, homes, trips, checks, fitKey, props.areas, props.me, props.pending, props.homeLabels, props.onHomeClick, props.fitPoints, props.markers, props.onMarkerClick]);

  // 주소 찾기로 고른 자리로 옮긴다
  useEffect(() => {
    const kakao = kakaoRef.current;
    const map = mapRef.current;
    if (!kakao || !map || !focus) return;
    map.setCenter(new kakao.maps.LatLng(focus.at[0], focus.at[1]));
    map.setLevel(4);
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
