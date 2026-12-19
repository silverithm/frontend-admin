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
  /** 점에 올려 둘 때 보이는 말(툴팁) */
  label: string;
  /** 이름 알약·말풍선에 쓰는 이름(없으면 label) */
  name?: string;
  /** 고른 댁 말풍선의 주소 줄 */
  address?: string | null;
  selected?: boolean;
}

/** 반경 원 — 색은 토큰 이름(--color-text-blue 등) */
export interface MapArea {
  id: string;
  at: LatLng;
  radiusM: number;
  colorToken: string;
}

/** 내 위치 — 파란 점(+정확도 원은 areas로 따로) */
export interface MapMe {
  at: LatLng;
}

/** 아직 저장하지 않은 임시 핀 */
export interface MapPending {
  at: LatLng;
  label: string;
}

export interface MapCheck {
  id: number;
  at: LatLng;
  ok: boolean;
  label: string;
}

/** 출퇴근 하루 현황의 핀 — 같은 자리·같은 종류는 count로 묶는다 */
export interface MapScanMarker {
  id: string;
  at: LatLng;
  kind: 'in' | 'out' | 'pending' | 'rejected';
  count: number;
  /** 점에 올려 둘 때 보이는 말(툴팁) */
  label: string;
  selected?: boolean;
  /** 다른 사람을 골랐을 때 흐리게 */
  dim?: boolean;
}

export interface TransportMapProps {
  center?: { at: LatLng; radiusM: number; label?: string | null } | null;
  homes?: MapHome[];
  /** 켜면 댁마다 이름 알약(겹치지 않는 것만)과 고른 댁 말풍선을 그린다 */
  homeLabels?: boolean;
  /** 댁 점·알약을 눌렀을 때 */
  onHomeClick?: (id: number) => void;
  areas?: MapArea[];
  me?: MapMe | null;
  pending?: MapPending | null;
  /** 주면 이 점들에 맞춰 화면을 맞춘다(빈 배열이면 맞추지 않는다). 안 주면 그린 모든 점 */
  fitPoints?: LatLng[];
  trips?: MapTrip[];
  checks?: MapCheck[];
  /** 출퇴근 하루 현황 핀(종류 색·숫자) — 눌림은 onMarkerClick */
  markers?: MapScanMarker[];
  onMarkerClick?: (id: string) => void;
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

