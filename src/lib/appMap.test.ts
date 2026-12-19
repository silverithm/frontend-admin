import test from 'node:test';
import assert from 'node:assert/strict';
import { parseAppMapPayload, appMapFitPoints, circleExtent } from './appMap.ts';

const sample = {
  center: { lat: 35.18, lng: 128.1, radiusM: 100, label: '숲속센터' },
  homes: [
    { id: 1, lat: 35.181, lng: 128.101, name: '김순자', address: '경남 진주시 주약동 1' },
    { id: 2, lat: 35.182, lng: 128.102, name: '박말순' },
    { id: 2, lat: 35.2, lng: 128.2, name: '중복' },
    { id: 3, lat: 'x', lng: 128.1, name: '좌표 틀림' },
  ],
  selectedId: 1,
  homeRadiusM: 150,
  me: { lat: 35.1805, lng: 128.1005, accuracyM: 25 },
};

test('payload: 객체와 JSON 문자열을 같게 읽고 틀린 줄은 버린다', () => {
  const a = parseAppMapPayload(sample)!;
  const b = parseAppMapPayload(JSON.stringify(sample))!;
  assert.deepEqual(a, b);
  assert.deepEqual(a.homes.map((h) => h.id), [1, 2]);
  assert.equal(a.homes[1].address, '');
  assert.equal(a.selectedId, 1);
  assert.equal(a.fit, 'all');
  assert.deepEqual(a.me, { at: [35.1805, 128.1005], accuracyM: 25 });
  assert.equal(a.center?.label, '숲속센터');
});

test('payload: 읽을 수 없으면 null, 없는 selectedId·나쁜 반경은 무시', () => {
  assert.equal(parseAppMapPayload('not json'), null);
  assert.equal(parseAppMapPayload([1]), null);
  assert.equal(parseAppMapPayload(null), null);
  const s = parseAppMapPayload({ homes: [], selectedId: 9, homeRadiusM: -1, center: { lat: 1, lng: 2, radiusM: 0 }, fit: 'weird' })!;
  assert.equal(s.selectedId, null);
  assert.equal(s.homeRadiusM, null);
  assert.equal(s.center, null);
  assert.equal(s.fit, 'all');
});

test('화면 맞춤 점: all / selected / me / none', () => {
  const s = parseAppMapPayload(sample)!;
  assert.equal(appMapFitPoints({ ...s, fit: 'none' }).length, 0);
  const sel = appMapFitPoints({ ...s, fit: 'selected' });
  assert.deepEqual(sel[0], [35.181, 128.101]);
  assert.equal(sel.length, 5); // 점 + 반경 네 점
  const me = appMapFitPoints({ ...s, fit: 'me' });
  assert.deepEqual(me[0], [35.1805, 128.1005]);
  assert.ok(me.some((p) => p[0] === 35.181 && p[1] === 128.101)); // 고른 댁도 같이
  assert.equal(appMapFitPoints({ ...s, fit: 'all' }).length, 2 + 5 + 5 + 4); // 댁 2 + 센터 5 + 내 위치 5 + 고른 댁 반경 4
  // 고른 댁이 없으면 selected는 all로
  assert.ok(appMapFitPoints({ ...s, selectedId: null, fit: 'selected' }).length > 5);
});

test('반경 네 점은 중심에서 대략 그 거리', () => {
  const [n] = circleExtent([35.18, 128.1], 111_320);
  assert.ok(Math.abs(n[0] - 36.18) < 1e-9);
});

test('payload: 출퇴근 핀(scans)을 읽고 틀린 줄·중복은 버린다, 거절은 화면 맞추기에서 뺀다', () => {
  const a = parseAppMapPayload({
    scans: [
      { id: 'in:1', lat: 35.17, lng: 128.08, kind: 'in', count: 3, label: '홍길동 · 출근 08:09' },
      { id: 'in:1', lat: 35.2, lng: 128.2, kind: 'in' },
      { id: 'bad', lat: 'x', lng: 128.1, kind: 'in' },
      { id: 'k', lat: 35.1, lng: 128.1, kind: 'zzz' },
      { id: 'rej:1', lat: 36.5, lng: 129.5, kind: 'rejected', label: '거절' },
    ],
    selectedScanId: 'in:1',
  })!;
  assert.deepEqual(a.scans.map((x) => x.id), ['in:1', 'rej:1']);
  assert.equal(a.scans[0].count, 3);
  assert.equal(a.selectedScanId, 'in:1');
  assert.deepEqual(appMapFitPoints(a), [[35.17, 128.08]]);
  assert.equal(parseAppMapPayload({ scans: [], selectedScanId: 'nope' })!.selectedScanId, null);
});
