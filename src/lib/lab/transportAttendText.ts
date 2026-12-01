/** 송영 출퇴근 — 방식 이름·설명, 결과 코드 → 쉬운 우리말 문장, 위치 오류 문장. 순수 함수. */
import { formatDistance } from '../attendanceDisplay.ts';
import type { AttendMethod, CheckResult } from './transportAttendTypes.ts';

export const ATTEND_METHOD_LABEL: Record<AttendMethod, string> = {
  HOME: '어르신 댁 근처',
  PHOTO: '사진',
  FREE: '송영 담당',
  VEHICLE_QR: '차량 QR',
  TRIP: '송영 출발·끝',
};

/** 방식마다 한 줄 설명과 좋은 점·아쉬운 점 한 줄씩 */
export const ATTEND_METHOD_INFO: Record<AttendMethod, { summary: string; pro: string; con: string }> = {
  HOME: {
    summary: '등록된 어르신 댁 반경 안에서 출근·퇴근을 눌러요.',
    pro: '기사가 어르신 댁에서 시작해도 위치가 맞는지 바로 확인돼요.',
    con: '어르신 댁 위치가 먼저 모여 있어야 해요.',
  },
  PHOTO: {
    summary: '사진을 찍어 보내면 사진에 담긴 위치나 휴대폰 위치로 확인해요.',
    pro: '집·차 안 어디서든 쓰고, 나중에 사진으로 다시 볼 수 있어요.',
    con: '사진 용량이 있고, 위치 정보가 없는 사진은 휴대폰 위치가 필요해요.',
  },
  FREE: {
    summary: '지정한 사람만 위치 확인 없이 출근해요. 위치는 참고로만 남겨요.',
    pro: '위치가 안 잡히는 곳에서도 막히지 않아요.',
    con: '누가 어디서 눌렀는지 믿고 맡기는 방식이에요.',
  },
  VEHICLE_QR: {
    summary: '차에 붙인 QR을 찍으면 송영 구역(센터에서 몇 km) 안에서 출근이 돼요.',
    pro: '차량번호와 함께 남아 어느 차로 일했는지 알 수 있어요.',
    con: 'QR을 차마다 인쇄해 붙여야 해요.',
  },
  TRIP: {
    summary: '송영 출발과 끝을 누르고, 그 사이 위치를 지도에 선으로 남겨요.',
    pro: '운행 경로와 태움·내림이 남아 운행일지로 옮길 수 있어요.',
    con: '화면이 꺼지면 위치가 끊기고, 휴대폰 배터리를 더 써요.',
  },
};

export const RADIUS_CHOICES = [100, 150, 200, 300] as const;
export const AREA_CHOICES = [3, 5, 10, 20, 30] as const;

/** 관리자 목록에 쓰는 결과 사유 */
export function resultReason(code: string): string {
  switch (code) {
    case 'CHECK_IN': return '출근 기록됨';
    case 'CHECK_OUT': return '퇴근 기록됨';
    case 'TRIP_START': return '송영 출발 기록됨';
    case 'TRIP_END': return '송영 끝 기록됨';
    case 'ALREADY_IN': return '이미 출근해 있었어요';
    case 'NO_HOME': return '등록된 어르신 댁이 없음';
    case 'OUT_OF_RANGE': return '어르신 댁에서 멀리 떨어짐';
    case 'LOW_ACCURACY': return '휴대폰 위치가 부정확함';
    case 'NO_LOCATION': return '위치를 받지 못함';
    case 'BAD_PHOTO': return '사진을 읽지 못함';
    case 'PHOTO_TOO_OLD': return '오래됐거나 시각이 맞지 않는 사진';
    case 'SITE_NOT_SET': return '센터 위치가 아직 없음';
    case 'OUT_OF_AREA': return '송영 구역 밖';
    case 'NOT_EXEMPT': return '송영 담당으로 지정되지 않음';
    case 'BAD_QR': return '모르는 QR';
    case 'OFF': return '꺼진 방식';
    default: return '기록되지 않음';
  }
}

export function isSuccessCode(code: string): boolean {
  return code === 'CHECK_IN' || code === 'CHECK_OUT' || code === 'TRIP_START' || code === 'TRIP_END';
}

interface SentenceContext {
  homeRadiusM: number;
  areaKm: number;
}

/** 결과를 기사에게 보여 줄 쉬운 문장으로. ok=true면 성공(ALREADY_IN 포함) */
export function checkResultSentence(r: CheckResult, ctx: SentenceContext): { ok: boolean; text: string } {
  const detail = r.detail ? ` (${r.detail})` : '';
  switch (r.result) {
    case 'CHECK_IN': return { ok: true, text: `${r.time} 출근했어요${detail}` };
    case 'CHECK_OUT': return { ok: true, text: `${r.time} 퇴근했어요${detail}` };
    case 'TRIP_START': return { ok: true, text: `${r.time} 송영을 시작했어요${detail}` };
    case 'TRIP_END': return { ok: true, text: `${r.time} 송영을 끝냈어요${detail}` };
    case 'ALREADY_IN': return { ok: true, text: `이미 ${r.checkInTime ?? r.time}에 출근했어요. 출근 시각은 그대로 둬요` };
    case 'OUT_OF_RANGE':
      return {
        ok: false,
        text: r.nearest
          ? `가장 가까운 어르신 댁(${r.nearest.name})까지 ${formatDistance(r.nearest.distanceM)}예요. ${formatDistance(ctx.homeRadiusM)} 안에서 눌러 주세요`
          : `어르신 댁에서 너무 멀어요. ${formatDistance(ctx.homeRadiusM)} 안에서 눌러 주세요`,
      };
    case 'NO_HOME': return { ok: false, text: '아직 등록된 어르신 댁이 없어요. 어르신 댁 앞에서 "댁 위치 등록"을 먼저 눌러 주세요' };
    case 'LOW_ACCURACY': return { ok: false, text: '휴대폰 위치가 정확하지 않아요. 건물 밖이나 창가에서 잠시 뒤에 다시 눌러 주세요' };
    case 'NO_LOCATION': return { ok: false, text: '위치를 받지 못했어요. 휴대폰 위치를 켜고 다시 눌러 주세요' };
    case 'BAD_PHOTO':
      return { ok: false, text: r.detail && r.detail.includes('저장') ? '사진을 저장하지 못했어요. 잠시 뒤에 다시 찍어 보내 주세요' : '사진을 읽지 못했어요. 사진을 다시 찍어 보내 주세요' };
    case 'PHOTO_TOO_OLD': return { ok: false, text: '지금 찍은 사진만 쓸 수 있어요. 사진을 새로 찍어 보내 주세요' };
    case 'SITE_NOT_SET': return { ok: false, text: '센터 위치가 아직 정해지지 않았어요. 관리자에게 알려 주세요' };
    case 'OUT_OF_AREA':
      return {
        ok: false,
        text: r.distanceM != null
          ? `센터에서 ${formatDistance(r.distanceM)} 떨어져 있어요. 송영 구역(${ctx.areaKm}km) 안에서 눌러 주세요`
          : `송영 구역(센터에서 ${ctx.areaKm}km) 밖이에요`,
      };
    case 'NOT_EXEMPT': return { ok: false, text: '송영 담당으로 지정되지 않았어요. 관리자에게 알려 주세요' };
    case 'BAD_QR': return { ok: false, text: '이 QR은 쓸 수 없어요. 차에 붙은 새 QR인지 확인해 주세요' };
    case 'OFF': return { ok: false, text: '지금은 쓰지 않는 방식이에요. 다른 방식으로 눌러 주세요' };
    default: return { ok: false, text: '출퇴근이 기록되지 않았어요. 잠시 뒤에 다시 해 주세요' };
  }
}

/** 브라우저 위치 오류 코드(1 막힘, 2 못 잡음, 3 시간 초과) → 문장 */
export function geoErrorSentence(code: number | null | undefined): string {
  if (code === 1) return '위치 사용이 막혀 있어요. 주소창 옆 자물쇠에서 위치를 허용해 주세요';
  if (code === 3) return '위치를 잡는 데 오래 걸려요. 하늘이 보이는 곳에서 다시 눌러 주세요';
  return '위치를 가져오지 못했어요. 휴대폰 위치가 켜져 있는지 확인해 주세요';
}

/** 서버 오류 글자가 영어 섞인 기본 문구면 친절한 말로 바꾼다 */
export function friendlyError(message: string | null | undefined, fallback: string): string {
  const m = (message ?? '').trim();
  if (!m || /^API 오류|failed to fetch|networkerror|load failed/i.test(m)) return fallback;
  return m;
}

/** 거리 m → "4.2km" / "820m" 운행 목록용 */
export function tripDistanceText(m: number): string {
  return formatDistance(m);
}

export function directionLabel(d: 'PICKUP' | 'DROPOFF'): string {
  return d === 'PICKUP' ? '등원' : '하원';
}
