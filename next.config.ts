import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // 같은 저장소에서 dev 서버와 build를 동시에 돌리면 .next를 서로 덮어써 런타임이 깨진다.
  // NEXT_DIST_DIR로 각자 다른 디렉터리를 쓰게 해두면 병행 작업이 가능하다. (기본값은 그대로 .next)
  distDir: process.env.NEXT_DIST_DIR || '.next',
  images: {
    remotePatterns: [
      {
        protocol: 'https',
        hostname: 'silverithm.site',
      },
      {
        protocol: 'http',
        hostname: 'localhost',
      },
    ],
  },
  async headers() {
    return [
      {
        source: '/:path*',
        headers: [
          {
            key: 'X-Content-Type-Options',
            value: 'nosniff',
          },
          {
            key: 'X-Frame-Options',
            value: 'SAMEORIGIN', // DENY에서 SAMEORIGIN으로 변경하여 링크 미리보기 허용
          },
          {
            key: 'Referrer-Policy',
            value: 'strict-origin-when-cross-origin',
          },
          {
            key: 'Permissions-Policy',
            value: 'camera=(), microphone=(), geolocation=()',
          },
        ],
      },
      {
        // 회의록 녹음(admin·employee 편의기능)은 마이크가 필요하다. 전역 규칙이 microphone=()로
        // 완전히 막아버려서 getUserMedia가 브라우저 권한 팝업조차 띄우지 못하고 바로 실패했다
        // (Permissions-Policy가 API 자체를 차단 — 사용자가 무엇을 눌러도 소용없었다).
        // 이 두 경로만 같은 출처(self)에서 마이크를 허용한다. Next.js는 같은 헤더 키가 겹치면
        // 배열에서 나중에 오는 규칙이 앞의 값을 덮어쓴다.
        source: '/(admin|employee)/:path*',
        headers: [
          {
            key: 'Permissions-Policy',
            value: 'camera=(), microphone=(self), geolocation=(self)',
          },
        ],
      },
      {
        // 송영 기사 화면 — 휴대폰 위치로 출퇴근·운행 기록을 남기므로 같은 출처(self)에서 위치를 허용한다.
        // 사진 출근은 <input capture>(OS 카메라 앱)를 쓰므로 camera 정책은 그대로 둔다.
        source: '/drive',
        headers: [
          {
            key: 'Permissions-Policy',
            value: 'camera=(), microphone=(), geolocation=(self)',
          },
        ],
      },
      {
        // 관리자 및 결제 페이지에만 강한 보안 적용
        source: '/(admin|payment)/:path*',
        headers: [
          {
            key: 'X-Frame-Options',
            value: 'DENY', // 민감한 페이지는 여전히 DENY 유지
          },
        ],
      },
      {
        // 셀프호스팅 rhwp-studio의 해시된 에셋(wasm/js/css) — 파일명에 해시가 있어 영구 캐시 가능
        source: '/rhwp-studio/assets/:path*',
        headers: [
          {
            key: 'Cache-Control',
            value: 'public, max-age=31536000, immutable',
          },
        ],
      },
      {
        // 정적 이미지(파일명에 해시 없음) — 기본값(max-age=0)은 재방문마다 조건부 요청을 만든다.
        // 하루 캐시 + 일주일 stale-while-revalidate로 교체 시 지연 노출 위험 없이 재방문을 빠르게.
        source: '/images/:path*',
        headers: [
          {
            key: 'Cache-Control',
            value: 'public, max-age=86400, stale-while-revalidate=604800',
          },
        ],
      },
      {
        // 결제 페이지에 대한 추가 보안 헤더
        source: '/payment/:path*',
        headers: [
          {
            key: 'Cache-Control',
            value: 'no-store, no-cache, must-revalidate, proxy-revalidate',
          },
          {
            key: 'Pragma',
            value: 'no-cache',
          },
          {
            key: 'Expires',
            value: '0',
          },
        ],
      },
      // 로그인 이후에만 의미가 있는 화면은 검색결과에 노출되지 않도록 한다.
      // robots.txt의 Disallow는 크롤링만 막을 뿐, 외부 링크로 발견되면 URL이 색인될 수 있다.
      // /doc-view는 로그인 후 WebView 문서뷰어 — 파라미터 없이 열리면 빈 껍데기가 색인될 수 있다
      ...['/admin', '/employee', '/payment', '/subscription', '/subscription-check', '/dev-sched-preview', '/doc-view', '/drive'].flatMap(
        (path) => [
          {
            source: path,
            headers: [{ key: 'X-Robots-Tag', value: 'noindex, nofollow' }],
          },
          {
            source: `${path}/:path*`,
            headers: [{ key: 'X-Robots-Tag', value: 'noindex, nofollow' }],
          },
        ]
      ),
    ];
  },
  async redirects() {
    return [
      // www는 같은 사이트를 그대로 서빙해 중복 문서가 된다. 대표 호스트로 통합.
      {
        source: '/:path*',
        has: [{ type: 'host', value: 'www.carev.kr' }],
        destination: 'https://carev.kr/:path*',
        permanent: true,
      },
    ];
  },
};

export default nextConfig;
