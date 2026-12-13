import type { Metadata } from 'next';
import AppMapClient from './AppMapClient';

export const metadata: Metadata = {
  title: '어르신 댁 지도',
  // 앱 WebView 전용 — 검색에 나올 이유가 없다. 로그인 없이 열리고 sitemap에도 넣지 않는다.
  robots: { index: false, follow: false, nocache: true },
  alternates: { canonical: '/app-map' },
};

/**
 * 앱이 페이지가 준비되기 전에 window.carevMapShow를 불러도 잃지 않도록, HTML이 읽히는 즉시 받아 두는 작은 대기열.
 * AppMapClient가 준비되면 대기열을 비우고 진짜 함수로 바꾼다.
 */
const QUEUE_SCRIPT = 'window.__carevMapQueue=window.__carevMapQueue||[];window.carevMapShow=function(p){window.__carevMapQueue.push(p)};';

export default function AppMapPage() {
  return (
    <>
      <script dangerouslySetInnerHTML={{ __html: QUEUE_SCRIPT }} />
      <AppMapClient />
    </>
  );
}
