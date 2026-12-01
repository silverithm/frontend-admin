/** 지도 입력 모양과 색 토큰 — leaflet을 끌어오지 않도록 지도 본체와 분리했다(서버 렌더에서도 안전). */
export type LatLng = [number, number];

export interface MapTrip {
  id: number;
  /** 지도 토큰 이름(TRIP_COLOR_TOKENS의 값) */
  colorToken: string;
  points: LatLng[];
  start?: LatLng | null;
  end?: LatLng | null;
  /** true면 굵게, dimmed면 흐리게 */
  highlighted?: boolean;
  dimmed?: boolean;
  stops?: { at: LatLng; label: string }[];
}

export interface MapHome {
  id: number;
  at: LatLng;
  label: string;
  selected?: boolean;
}

export interface MapCheck {
  id: number;
  at: LatLng;
  ok: boolean;
  label: string;
}

export interface TransportMapProps {
  center?: { at: LatLng; radiusM: number; label?: string | null } | null;
  homes?: MapHome[];
  trips?: MapTrip[];
  checks?: MapCheck[];
  /** 이 값이 바뀔 때만 내용에 맞춰 화면을 다시 맞춘다 */
  fitKey?: string | number;
  onMapClick?: (lat: number, lng: number) => void;
  /** 값이 바뀌면 그 자리로 지도를 옮긴다(주소 찾기 결과 등). 같은 자리를 다시 보내려면 새 객체를 넘긴다 */
  focus?: { at: LatLng } | null;
  height?: number | string;
  ariaLabel: string;
}

/** 사람마다 돌려 쓰는 색 토큰(CSS 변수 이름). 지도 위 선은 글자색 계열이 배경과 가장 잘 갈린다 */
export const TRIP_COLOR_TOKENS = ['--color-text-teal', '--color-text-blue', '--color-text-purple', '--color-text-orange', '--color-text-green'] as const;

