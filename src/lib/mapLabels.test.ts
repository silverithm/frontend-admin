import test from 'node:test';
import assert from 'node:assert/strict';
import { estimateLabelWidth, pickLabelIds, type LabelCandidate } from './mapLabels.ts';

const w = (n: string) => estimateLabelWidth(n);

test('라벨 너비: 한글이 영문보다 넓다', () => {
  assert.ok(w('김순자') > w('abc'));
  assert.equal(w('김순자'), 16 + 36);
});

test('멀리 있어 서로 안 겹치면 모두 보인다', () => {
  const cands: LabelCandidate[] = [
    { id: 1, x: 50, y: 50, width: w('김순자') },
    { id: 2, x: 50, y: 200, width: w('박말순') },
    { id: 3, x: 300, y: 50, width: w('이영희') },
  ];
  assert.deepEqual([...pickLabelIds(cands, { view: { w: 600, h: 400 } })].sort(), [1, 2, 3]);
});

test('겹치면 먼저 온 것만 보인다 (멀리서 보면 점만)', () => {
  const cands: LabelCandidate[] = [
    { id: 1, x: 100, y: 100, width: w('김순자') },
    { id: 2, x: 100, y: 110, width: w('박말순') },
    { id: 3, x: 100, y: 118, width: w('이영희') },
  ];
  assert.deepEqual([...pickLabelIds(cands)], [1]);
});

test('다른 점을 가리는 자리에는 라벨을 놓지 않는다', () => {
  const cands: LabelCandidate[] = [
    { id: 1, x: 100, y: 100, width: w('김순자') },
    { id: 2, x: 120, y: 100, width: w('박말순') }, // 1의 알약 자리에 점이 있다
  ];
  assert.deepEqual([...pickLabelIds(cands)], [2]);
});

test('고른 댁은 알약 대신 말풍선 자리를 비워 두고, 지도 밖 점은 라벨이 없다', () => {
  const cands: LabelCandidate[] = [
    { id: 1, x: 200, y: 200, width: w('김순자'), selected: true },
    { id: 2, x: 190, y: 160, width: w('박말순') }, // 말풍선 자리
    { id: 3, x: 500, y: 200, width: w('이영희') },
    { id: 4, x: 700, y: 200, width: w('최정숙') }, // 지도 밖
  ];
  const got = pickLabelIds(cands, { view: { w: 600, h: 400 } });
  assert.ok(!got.has(1));
  assert.ok(!got.has(2));
  assert.ok(got.has(3));
  assert.ok(!got.has(4));
});
