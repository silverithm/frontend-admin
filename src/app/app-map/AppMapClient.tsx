'use client';

/**
 * 앱 WebView용 지도 — 화면 가득 지도만 그린다(머리·바닥·로그인 없음).
 *   앱 → 페이지: window.carevMapShow(payload)   (payload는 lib/appMap.ts의 AppMapState 모양, 객체나 JSON 문자열)
 *   페이지 → 앱: window.CarevMap.postMessage(JSON.stringify({type:'ready'})) / {type:'select', id}
 * 카카오 키·Leaflet 예비는 TransportMap과 같다.
 */
import { useCallback, useEffect, useMemo, useState } from 'react';
import TransportMapLazy from '@/components/map/TransportMapLazy';
import type { MapArea, MapHome, MapScanMarker } from '@/components/map/mapTypes';
import { EMPTY_APP_MAP, appMapFitPoints, parseAppMapPayload, type AppMapState } from '@/lib/appMap';

type Win = Window & {
  carevMapShow?: (payload: unknown) => void;
  __carevMapQueue?: unknown[];
  CarevMap?: { postMessage: (msg: string) => void };
};

function post(msg: Record<string, unknown>) {
  try {
    (window as Win).CarevMap?.postMessage(JSON.stringify(msg));
  } catch { /* 앱 밖(일반 브라우저)에서 열렸을 때 */ }
}

export default function AppMapClient() {
  const [state, setState] = useState<AppMapState>(EMPTY_APP_MAP);
  // 받을 때마다 +1 — fit이 'none'이 아니면 이때마다 화면을 다시 맞춘다
  const [seq, setSeq] = useState(0);

  const show = useCallback((payload: unknown) => {
    const next = parseAppMapPayload(payload);
    if (!next) return;
    setState(next);
    setSeq((n) => n + 1);
  }, []);

  useEffect(() => {
    const w = window as Win;
    const queued = w.__carevMapQueue ?? [];
    w.__carevMapQueue = [];
    w.carevMapShow = show;
    // 준비되기 전에 받아 둔 것은 뒤에서부터 읽어 처음 나오는 올바른 것 하나만 그리면 된다
    for (let i = queued.length - 1; i >= 0; i--) {
      if (parseAppMapPayload(queued[i])) { show(queued[i]); break; }
    }
    post({ type: 'ready' });
    return () => {
      if (w.carevMapShow === show) w.carevMapShow = (p) => { (w.__carevMapQueue ??= []).push(p); };
    };
  }, [show]);

  const selectLocal = useCallback((id: number) => {
    // 앱에 알리고, 이 화면에서도 바로 강조한다(화면은 그대로 둔다)
    post({ type: 'select', id });
    setState((s) => ({ ...s, selectedId: id, fit: 'none' }));
  }, []);

  // 출퇴근 핀을 눌렀을 때 — 앱에 알리고, 이 화면에서도 바로 강조해 글을 보인다(화면은 그대로 둔다)
  const selectScan = useCallback((id: string) => {
    post({ type: 'scanSelect', id });
    setState((s) => ({ ...s, selectedScanId: s.selectedScanId === id ? null : id, fit: 'none' }));
  }, []);

  const markers: MapScanMarker[] = useMemo(
    () => state.scans.map((x) => ({ id: x.id, at: x.at, kind: x.kind, count: x.count, label: x.label, selected: x.id === state.selectedScanId })),
    [state.scans, state.selectedScanId],
  );
  const selectedScan = state.scans.find((x) => x.id === state.selectedScanId) ?? null;

  const homes: MapHome[] = useMemo(
    () => state.homes.map((h) => ({ id: h.id, at: h.at, label: `${h.name} 댁`, name: h.name, address: h.address || null, selected: h.id === state.selectedId })),
    [state.homes, state.selectedId],
  );

  const selected = state.homes.find((h) => h.id === state.selectedId) ?? null;
  const areas: MapArea[] = useMemo(() => {
    const list: MapArea[] = [];
    if (selected && state.homeRadiusM) list.push({ id: 'home', at: selected.at, radiusM: state.homeRadiusM, colorToken: '--color-accent' });
    if (state.me?.accuracyM) list.push({ id: 'me', at: state.me.at, radiusM: state.me.accuracyM, colorToken: '--color-text-blue' });
    return list;
  }, [selected, state.homeRadiusM, state.me]);

  const center = useMemo(
    () => (state.center ? { at: state.center.at, radiusM: state.center.radiusM, label: state.center.label || null } : null),
    [state.center],
  );
  const me = useMemo(() => (state.me ? { at: state.me.at } : null), [state.me]);
  // 로컬로 점을 눌렀을 때(fit none)는 빈 배열 → 지금 보던 그대로
  const fitPoints = useMemo(() => appMapFitPoints(state), [state]);

  return (
    <div style={{ position: 'fixed', inset: 0, overscrollBehavior: 'none', background: 'var(--color-background-muted)' }}>
      <TransportMapLazy
        center={center}
        homes={homes}
        homeLabels
        onHomeClick={selectLocal}
        areas={areas}
        markers={markers}
        onMarkerClick={selectScan}
        me={me}
        fitPoints={state.fit === 'none' ? [] : fitPoints.length > 0 ? fitPoints : undefined}
        fitKey={state.fit === 'none' ? undefined : seq}
        ariaLabel="어르신 댁 지도"
        height="100%"
      />
      {selectedScan && selectedScan.label && (
        <div
          role="status"
          style={{
            position: 'absolute', left: 8, right: 8, bottom: 8, zIndex: 500, padding: '8px 12px', whiteSpace: 'pre-line',
            border: '1px solid var(--color-border)', borderRadius: 'var(--radius-container)',
            background: 'var(--color-background-card)', color: 'var(--color-text-primary)', fontSize: 14,
          }}
        >
          {selectedScan.label}
        </div>
      )}
    </div>
  );
}
