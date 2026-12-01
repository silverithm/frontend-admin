'use client';

/** 지도는 브라우저에서만 그린다(leaflet이 window를 쓴다) — 서버 렌더에서는 빈 자리만 둔다. */
import dynamic from 'next/dynamic';
import type { TransportMapProps } from './mapTypes';
import styles from './TransportMap.module.css';

const TransportMap = dynamic(() => import('./TransportMap'), {
  ssr: false,
  loading: () => <div className={styles.map} style={{ height: 360 }} aria-hidden="true" />,
});

export default function TransportMapLazy(props: TransportMapProps) {
  return <TransportMap {...props} />;
}
