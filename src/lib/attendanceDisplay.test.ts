import test from 'node:test';
import assert from 'node:assert/strict';
import {
  formatDistance, haversineM, distanceVerdict, isInsideRadius, parseCoord, formatCoord, parseHm, toHm,
  monthDayKeys, shiftMonth, shiftDate, seoulToday, weekdayOf, scanResultLabel, RADIUS_OPTIONS,
} from './attendanceDisplay.ts';

test('거리 표시 — m와 km', () => {
  assert.equal(formatDistance(0), '0m');
  assert.equal(formatDistance(42.4), '42m');
  assert.equal(formatDistance(999), '999m');
  assert.equal(formatDistance(1000), '1km');
  assert.equal(formatDistance(1234), '1.2km');
  assert.equal(formatDistance(12500), '13km');
  assert.equal(formatDistance(null), '-');
});

test('반경 안·밖 한 줄', () => {
  assert.equal(distanceVerdict(42, 100), '42m (반경 100m 안)');
  assert.equal(distanceVerdict(100, 100), '100m (반경 100m 안)');
  assert.equal(distanceVerdict(320, 100), '320m (반경 100m 밖)');
  assert.equal(distanceVerdict(1500, 500), '1.5km (반경 500m 밖)');
  assert.equal(distanceVerdict(undefined, 100), '-');
  assert.equal(isInsideRadius(101, 100), false);
});

test('haversine — 같은 점 0, 위도 0.001도는 약 111m', () => {
  assert.equal(haversineM(35.17, 128.08, 35.17, 128.08), 0);
  const d = haversineM(35.1709043, 128.0820769, 35.1719043, 128.0820769);
  assert.ok(d >= 110 && d <= 112, String(d));
});

test('좌표 입력 검사', () => {
  assert.equal(parseCoord('35.17', 'lat'), 35.17);
  assert.equal(parseCoord('91', 'lat'), null);
  assert.equal(parseCoord('128.08', 'lng'), 128.08);
  assert.equal(parseCoord('181', 'lng'), null);
  assert.equal(parseCoord('abc', 'lat'), null);
  assert.equal(parseCoord('', 'lat'), null);
  assert.equal(formatCoord(35.17090431234), '35.1709043');
  assert.equal(formatCoord(null), '');
});

test('시간 입력 — HH:mm만', () => {
  assert.deepEqual(parseHm('9:05'), { ok: true, value: '09:05' });
  assert.deepEqual(parseHm('18:30'), { ok: true, value: '18:30' });
  assert.deepEqual(parseHm(''), { ok: true, value: null });
  assert.deepEqual(parseHm('24:00'), { ok: false });
  assert.deepEqual(parseHm('9시'), { ok: false });
  assert.equal(toHm('09:03:11'), '09:03');
  assert.equal(toHm('2026-11-28T09:03:00+09:00'), '09:03');
  assert.equal(toHm(null), '');
});

test('달·날짜 계산', () => {
  assert.equal(monthDayKeys('2026-02').length, 28);
  assert.equal(monthDayKeys('2026-11')[29], '2026-11-30');
  assert.equal(shiftMonth('2026-01', -1), '2025-12');
  assert.equal(shiftMonth('2026-12', 1), '2027-01');
  assert.equal(shiftDate('2026-12-31', 1), '2027-01-01');
  assert.equal(weekdayOf('2026-11-28'), '토');
});

test('오늘은 한국 시간 기준', () => {
  // UTC 11/27 16:00 = 한국 11/28 01:00
  assert.equal(seoulToday(new Date('2026-11-27T16:00:00Z')), '2026-11-28');
  assert.equal(seoulToday(new Date('2026-11-28T14:59:00Z')), '2026-11-28');
});

test('실패 기록 설명과 반경 선택지', () => {
  assert.equal(scanResultLabel('OUT_OF_RANGE'), '장소 밖에서 시도');
  assert.deepEqual([...RADIUS_OPTIONS], [50, 100, 200, 300, 500]);
});

test('송영 출퇴근 방식 코드 라벨', async () => {
  const { methodLabel, isTransportMethod } = await import('./attendanceDisplay.ts');
  assert.equal(methodLabel('T_HOME'), '어르신 댁');
  assert.equal(methodLabel('T_PHOTO'), '사진');
  assert.equal(methodLabel('T_FREE'), '송영 담당');
  assert.equal(methodLabel('T_CAR'), '차량 QR');
  assert.equal(methodLabel('T_TRIP'), '송영 운행');
  assert.equal(methodLabel('QR'), 'QR');
  assert.equal(methodLabel('X'), '');
  assert.equal(isTransportMethod('T_CAR'), true);
  assert.equal(isTransportMethod('QR'), false);
  assert.equal(isTransportMethod(null), false);
});
