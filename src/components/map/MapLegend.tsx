'use client';

/**
 * 지도 범례 — 점·선이 무엇인지 지도 바로 아래 한 줄로 알린다(TransportMap의 모양·색과 맞춘다).
 * leaflet을 끌어오지 않는 파일이라 서버 렌더에서도 안전하다.
 */
import { Text } from '@astryxdesign/core/Text';
import styles from './TransportMap.module.css';

export type LegendItem = 'center' | 'home' | 'checkOk' | 'checkFail' | 'trip' | 'selectedHome';

const LABEL: Record<LegendItem, string> = {
  center: '센터(기관)',
  home: '어르신 댁',
  selectedHome: '고른 어르신 댁',
  checkOk: '출퇴근 찍은 곳',
  checkFail: '안 된 곳',
  trip: '송영 운행(사람마다 색)',
};

export default function MapLegend({ items }: { items: LegendItem[] }) {
  return (
    <ul className={styles.legend} aria-label="지도 범례">
      {items.map((item) => (
        <li key={item} className={styles.legendItem}>
          <span className={styles.swatch} data-kind={item} aria-hidden="true" />
          <Text type="supporting" color="secondary">{LABEL[item]}</Text>
        </li>
      ))}
    </ul>
  );
}
