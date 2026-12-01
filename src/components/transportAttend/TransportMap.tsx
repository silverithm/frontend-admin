'use client';

/**
 * 송영 지도 — 카카오 지도 키(NEXT_PUBLIC_KAKAO_MAP_KEY)가 있으면 카카오 지도로, 없거나 카카오 SDK를 못 불러오면(스크립트 오류·
 * 등록하지 않은 도메인·6초 안에 준비되지 않음) 예비로 Leaflet + OpenStreetMap으로 자동으로 바꿔 그린다. 입력(props)은 같다.
 * 위에서 내려받아 쓰는 쪽은 TransportMapLazy(next/dynamic, ssr:false)다.
 */
import { useCallback, useState } from 'react';
import dynamic from 'next/dynamic';
import KakaoMap from './KakaoMap';
import { kakaoKey } from './kakaoSdk';
import type { TransportMapProps } from './mapTypes';

export type { LatLng, MapTrip, MapHome, MapCheck, TransportMapProps } from './mapTypes';

const LeafletMap = dynamic(() => import('./LeafletMap'), { ssr: false });

export default function TransportMap(props: TransportMapProps) {
  const [failed, setFailed] = useState(false);
  const onFail = useCallback(() => setFailed(true), []);
  if (!kakaoKey() || failed) return <LeafletMap {...props} />;
  return <KakaoMap {...props} onFail={onFail} />;
}
