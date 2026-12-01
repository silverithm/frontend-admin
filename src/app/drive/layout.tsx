import type { Metadata } from 'next';

// 로그인한 기사만 쓰는 화면 — 검색에 나오지 않게 한다(next.config.ts의 X-Robots-Tag와 함께)
export const metadata: Metadata = {
  title: '송영 출퇴근',
  robots: { index: false, follow: false },
};

export default function DriveLayout({ children }: { children: React.ReactNode }) {
  return children;
}
