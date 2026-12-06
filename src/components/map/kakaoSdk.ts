/** 카카오 지도 JS SDK를 한 번만 불러온다. 실패(스크립트 오류·도메인 불일치로 maps가 없음·시간 초과)는 한 번만 겪고 기억해, 다음 지도는 바로 예비 지도로 간다. */
// 카카오 SDK에는 공식 타입이 없어 필요한 부분만 느슨하게 다룬다
export type Kakao = any;

const TIMEOUT_MS = 6000;
let cached: Promise<Kakao> | null = null;

export function kakaoKey(): string {
  return (process.env.NEXT_PUBLIC_KAKAO_MAP_KEY ?? '').trim();
}

export function sdkUrl(key: string): string {
  return `https://dapi.kakao.com/v2/maps/sdk.js?appkey=${encodeURIComponent(key)}&autoload=false`;
}

export function loadKakaoSdk(key: string): Promise<Kakao> {
  if (cached) return cached;
  cached = new Promise<Kakao>((resolve, reject) => {
    const w = window as unknown as { kakao?: Kakao };
    const timer = window.setTimeout(() => reject(new Error('timeout')), TIMEOUT_MS);
    const ready = () => {
      const k = w.kakao;
      if (!k?.maps?.load) {
        window.clearTimeout(timer);
        reject(new Error('no-maps'));
        return;
      }
      k.maps.load(() => {
        window.clearTimeout(timer);
        resolve(k);
      });
    };
    if (w.kakao?.maps?.load) {
      ready();
      return;
    }
    const s = document.createElement('script');
    s.src = sdkUrl(key);
    s.async = true;
    s.onload = ready;
    s.onerror = () => {
      window.clearTimeout(timer);
      reject(new Error('script-error'));
    };
    document.head.appendChild(s);
  });
  return cached;
}
