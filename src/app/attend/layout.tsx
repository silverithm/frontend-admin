import { Metadata } from 'next'

export const metadata: Metadata = {
  title: '출퇴근 QR',
  description: '케어브이 앱에서 출퇴근 QR을 찍어 주세요.',
  // 센터 입구에 붙는 QR이 여는 안내 페이지 — 검색에 나올 이유가 없다. sitemap에도 넣지 않는다.
  // (robots.txt로 막으면 크롤러가 이 noindex를 읽지 못하므로 robots.txt는 건드리지 않는다)
  robots: { index: false, follow: false, nocache: true },
}

export default function AttendLayout({ children }: { children: React.ReactNode }) {
  return children
}
