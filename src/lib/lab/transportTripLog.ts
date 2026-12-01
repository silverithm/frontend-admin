/** 송영 운행(출발·끝·태움·내림) → 기존 송영 운행일지(saveTransportLog) 입력. 순수 함수. */
import type { TransportLogInput, TransportRiderInput } from './labTypes.ts';
import type { StopRow, TripDetail } from './transportAttendTypes.ts';

/** "08:05" / "08:05:12" / "2026-12-01T08:05:12" → "08:05". 읽을 수 없으면 null */
export function hm(value: string | null | undefined): string | null {
  if (!value) return null;
  const m = /(\d{1,2}):(\d{2})/.exec(value);
  return m ? `${m[1].padStart(2, '0')}:${m[2]}` : null;
}

/** 정류(태움·내림)에서 어르신별 탑승 줄을 만든다. 같은 어르신이 여러 번이면 첫 태움·마지막 내림 */
export function ridersFromStops(stops: readonly StopRow[]): TransportRiderInput[] {
  const byElder = new Map<number, TransportRiderInput>();
  for (const s of stops) {
    const time = hm(s.at);
    const row = byElder.get(s.elderlyId) ?? { elderlyId: s.elderlyId, boarded: true, boardTime: null, alightTime: null, note: null };
    if (s.kind === 'BOARD') row.boardTime = row.boardTime ?? time;
    else row.alightTime = time ?? row.alightTime;
    byElder.set(s.elderlyId, row);
  }
  return [...byElder.values()];
}

export type ConvertBlock = 'ACTIVE' | 'NO_VEHICLE';

/** 옮길 수 있는지. 진행 중이거나 차량이 없으면 이유를 돌려준다 */
export function convertBlock(trip: Pick<TripDetail, 'active' | 'vehicleNo'>, pickedVehicleNo: string | null): ConvertBlock | null {
  if (trip.active) return 'ACTIVE';
  if (!trip.vehicleNo && !pickedVehicleNo) return 'NO_VEHICLE';
  return null;
}

/** 운행 상세 → 운행일지 입력. 차량이 없던 운행은 고른 차량번호를 쓴다 */
export function tripToLogInput(trip: TripDetail, pickedVehicleNo: string | null): TransportLogInput | null {
  const vehicleNo = trip.vehicleNo ?? pickedVehicleNo;
  if (!vehicleNo || trip.active) return null;
  return {
    runDate: trip.runDate,
    direction: trip.direction,
    vehicleNo,
    driverMemberId: trip.memberId,
    escortMemberId: null,
    departTime: hm(trip.startedAt),
    arriveTime: hm(trip.endedAt),
    riders: ridersFromStops(trip.stops),
    note: '송영 출퇴근 기록에서 옮겼어요',
  };
}
