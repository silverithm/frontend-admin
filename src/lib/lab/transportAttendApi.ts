/** 기사용 송영 출퇴근 호출 — /api/v1/lab/drive/**. 관리자 호출은 labApi.ts에 있다. 같은 프록시(JSON 본문만)를 탄다. */
import { json, LAB, q, request } from './labApi.ts';
import type {
  CheckInput,
  CheckResult,
  DriveMe,
  HomeRow,
  StopRow,
  TripEndInput,
  TripPoint,
  TripStartInput,
  TripWithAttendance,
} from './transportAttendTypes.ts';

const DRIVE = `${LAB}/drive`;

export function getDriveMe(vehicleToken?: string | null): Promise<DriveMe> {
  const qs = vehicleToken ? `?v=${q(vehicleToken)}` : '';
  return request<DriveMe>(`${DRIVE}/me${qs}`, undefined, '오늘 상태를 불러오지 못했어요');
}

export function postDriveCheck(input: CheckInput): Promise<CheckResult> {
  return request<CheckResult>(`${DRIVE}/check`, json('POST', input), '출퇴근을 기록하지 못했어요. 잠시 뒤에 다시 눌러 주세요');
}

export function postDriveHome(input: { elderlyId: number; latitude: number; longitude: number; accuracyM: number }): Promise<HomeRow> {
  return request<HomeRow>(`${DRIVE}/homes`, json('POST', input), '댁 위치를 등록하지 못했어요');
}

export function startDriveTrip(input: TripStartInput): Promise<TripWithAttendance> {
  return request<TripWithAttendance>(`${DRIVE}/trips`, json('POST', input), '송영을 시작하지 못했어요');
}

export function postDriveTripPoints(tripId: number, points: TripPoint[]): Promise<{ accepted: number }> {
  return request<{ accepted: number }>(`${DRIVE}/trips/${q(String(tripId))}/points`, json('POST', { points }), '위치를 보내지 못했어요');
}

export function postDriveTripStop(
  tripId: number,
  input: { elderlyId: number; kind: 'BOARD' | 'ALIGHT'; latitude?: number; longitude?: number; accuracyM?: number },
): Promise<{ stop: StopRow; homeLearned: boolean }> {
  return request<{ stop: StopRow; homeLearned: boolean }>(`${DRIVE}/trips/${q(String(tripId))}/stops`, json('POST', input), '기록하지 못했어요');
}

export async function deleteDriveTripStop(tripId: number, stopId: number): Promise<void> {
  await request<null>(`${DRIVE}/trips/${q(String(tripId))}/stops/${q(String(stopId))}`, { method: 'DELETE' }, '되돌리지 못했어요');
}

export function endDriveTrip(tripId: number, input: TripEndInput): Promise<TripWithAttendance> {
  return request<TripWithAttendance>(`${DRIVE}/trips/${q(String(tripId))}/end`, json('POST', input), '송영을 끝내지 못했어요');
}
