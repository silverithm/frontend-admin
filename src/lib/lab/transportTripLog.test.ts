import test from 'node:test';
import assert from 'node:assert/strict';
import { hm, ridersFromStops, tripToLogInput, convertBlock } from './transportTripLog.ts';
import type { StopRow, TripDetail } from './transportAttendTypes.ts';

const stop = (id: number, elderlyId: number, kind: 'BOARD' | 'ALIGHT', at: string): StopRow => ({ id, elderlyId, elderlyName: `어르신${elderlyId}`, kind, at, latitude: null, longitude: null });
const trip = (over: Partial<TripDetail> = {}): TripDetail => ({
  id: 1, memberId: 7, memberName: '박영호', direction: 'PICKUP', vehicleId: 3, vehicleNo: '12가3456', vehicleLabel: null, runDate: '2026-12-01',
  startedAt: '08:05', endedAt: '09:10', active: false, pointCount: 40, distanceM: 8200, stopCount: 2, start: null, end: null, points: [], stops: [], ...over,
});

test('시각 글자 정리', () => {
  assert.equal(hm('08:05'), '08:05');
  assert.equal(hm('8:05:12'), '08:05');
  assert.equal(hm('2026-12-01T08:05:12'), '08:05');
  assert.equal(hm(null), null);
  assert.equal(hm('없음'), null);
});

test('등원 운행은 태운 시각이 탑승 줄이 된다', () => {
  const riders = ridersFromStops([stop(1, 11, 'BOARD', '08:20'), stop(2, 12, 'BOARD', '08:31')]);
  assert.deepEqual(riders, [
    { elderlyId: 11, boarded: true, boardTime: '08:20', alightTime: null, note: null },
    { elderlyId: 12, boarded: true, boardTime: '08:31', alightTime: null, note: null },
  ]);
});

test('하원 운행은 내린 시각, 같은 어르신 중복은 한 줄', () => {
  const riders = ridersFromStops([stop(1, 11, 'ALIGHT', '16:20'), stop(2, 11, 'ALIGHT', '16:25')]);
  assert.equal(riders.length, 1);
  assert.equal(riders[0].alightTime, '16:25');
});

test('운행 → 운행일지 입력', () => {
  const input = tripToLogInput(trip({ stops: [stop(1, 11, 'BOARD', '08:20')] }), null);
  assert.ok(input);
  assert.equal(input.runDate, '2026-12-01');
  assert.equal(input.direction, 'PICKUP');
  assert.equal(input.vehicleNo, '12가3456');
  assert.equal(input.driverMemberId, 7);
  assert.equal(input.escortMemberId, null);
  assert.equal(input.departTime, '08:05');
  assert.equal(input.arriveTime, '09:10');
  assert.equal(input.riders.length, 1);
});

test('차량이 없던 운행은 고른 차량번호를 쓰고, 안 고르면 옮기지 않는다', () => {
  const noCar = trip({ vehicleId: null, vehicleNo: null });
  assert.equal(tripToLogInput(noCar, null), null);
  assert.equal(tripToLogInput(noCar, '34나5678')?.vehicleNo, '34나5678');
  assert.equal(convertBlock(noCar, null), 'NO_VEHICLE');
  assert.equal(convertBlock(noCar, '34나5678'), null);
});

test('진행 중인 운행은 옮기지 않는다', () => {
  const live = trip({ active: true, endedAt: null });
  assert.equal(tripToLogInput(live, null), null);
  assert.equal(convertBlock(live, null), 'ACTIVE');
});
