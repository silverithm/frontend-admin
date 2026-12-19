import test from 'node:test';
import assert from 'node:assert/strict';
import { clusterScans, clusterIdOf, latestScanOf, scanLabel, visibleScans, hasPosition, type AttendanceScan } from './attendanceScanMap.ts';

const base: AttendanceScan = {
  id: 1, time: '08:09', personKey: '7', name: '홍길동', position: '요양보호사', admin: false, kind: 'IN', reason: null,
  method: 'QR', elderName: null, latitude: 35.17, longitude: 128.08, accuracyM: 8, distanceM: 32,
};
const s = (o: Partial<AttendanceScan>): AttendanceScan => ({ ...base, ...o });

test('핀 설명 글: 이름 · 결과 시각 · 방식 · 거리', () => {
  assert.equal(scanLabel(base), '홍길동 · 출근 08:09 · QR · 기관에서 32m');
  assert.equal(scanLabel(s({ kind: 'OUT', time: '18:02', method: 'HOME', elderName: '김순자', distanceM: 15 })),
    '홍길동 · 퇴근 18:02 · 어르신 댁 · 김순자 어르신 댁에서 15m');
  assert.equal(scanLabel(s({ kind: 'REJECTED', reason: '반경 밖', distanceM: 900 })), '홍길동 · 거절(반경 밖) 08:09 · QR · 기관에서 900m');
});

test('거절·안내는 켜기 전에는 뺀다', () => {
  const list = [s({ id: 1 }), s({ id: 2, kind: 'REJECTED' }), s({ id: 3, kind: 'NOTICE' }), s({ id: 4, kind: 'PENDING' })];
  assert.deepEqual(visibleScans(list, false).map((x) => x.id), [1, 4]);
  assert.deepEqual(visibleScans(list, true).map((x) => x.id), [1, 2, 3, 4]);
});

test('좌표가 없으면 핀을 만들지 않는다', () => {
  assert.equal(hasPosition(s({ latitude: null })), false);
  assert.deepEqual(clusterScans([s({ latitude: null }), s({ longitude: null })]), []);
});

test('같은 종류·같은 자리(약 10m)는 한 핀으로 묶고, 종류가 다르면 따로', () => {
  const list = [
    s({ id: 1, latitude: 35.17001, longitude: 128.08001 }),
    s({ id: 2, latitude: 35.17002, longitude: 128.08003 }),
    s({ id: 3, kind: 'OUT', latitude: 35.17001, longitude: 128.08001 }),
    s({ id: 4, latitude: 35.18, longitude: 128.09 }),
  ];
  const c = clusterScans(list);
  assert.equal(c.length, 3);
  assert.equal(c.find((x) => x.kind === 'in' && x.items.length === 2)?.items.length, 2);
  assert.equal(clusterIdOf(c, 2), c.find((x) => x.items.some((i) => i.id === 2))!.id);
  assert.equal(clusterIdOf(c, 99), null);
});

test('그 사람의 가장 늦은 기록', () => {
  const list = [s({ id: 1, time: '08:00' }), s({ id: 2, time: '18:00', kind: 'OUT' }), s({ id: 3, personKey: '9' })];
  assert.equal(latestScanOf(list, '7')?.id, 2);
  assert.equal(latestScanOf(list, '5'), null);
});
