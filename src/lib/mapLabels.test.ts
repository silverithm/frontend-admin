import test from 'node:test';
import assert from 'node:assert/strict';
import { estimateLabelWidth, pickLabelIds, type LabelCandidate } from './mapLabels.ts';

const w = (n: string) => estimateLabelWidth(n);

test('라벨 너비: 한글이 영문보다 넓다', () => {
  assert.ok(w('김순자') > w('abc'));
  assert.equal(w('김순자'), 14 + 34.5);
});

test('멀리 있어 서로 안 겹치면 모두 오른쪽에 보인다', () => {
  const cands: LabelCandidate[] = [
    { id: 1, x: 50, y: 50, width: w('김순자') },
    { id: 2, x: 50, y: 200, width: w('박말순') },
    { id: 3, x: 300, y: 50, width: w('이영희') },
  ];
  const got = pickLabelIds(cands, { view: { w: 600, h: 400 } });
  assert.deepEqual([...got.keys()].sort(), [1, 2, 3]);
  assert.ok([...got.values()].every((p) => p === 'r'));
});

test('지도 오른쪽 끝에서는 왼쪽으로 붙는다', () => {
  const got = pickLabelIds([{ id: 1, x: 580, y: 100, width: w('김순자') }], { view: { w: 600, h: 400 } });
  assert.equal(got.get(1), 'l');
});

test('한 자리에 몰리면 일부만 보인다(위치 네 곳까지)', () => {
  const cands: LabelCandidate[] = [1, 2, 3, 4, 5, 6].map((id) => ({ id, x: 100, y: 100 + id, width: w('김순자') }));
  const got = pickLabelIds(cands);
  assert.ok(got.size >= 1 && got.size < 6);
  // 보이는 알약끼리는 겹치지 않는다는 것은 자리가 서로 다르다는 뜻
  assert.equal(new Set([...got.values()]).size, got.size);
});

test('고른 댁은 알약 대신 말풍선 자리를 비워 두고, 지도 밖 점은 라벨이 없다', () => {
  const cands: LabelCandidate[] = [
    { id: 1, x: 200, y: 200, width: w('김순자'), selected: true },
    { id: 2, x: 190, y: 160, width: w('박말순') },
    { id: 3, x: 500, y: 200, width: w('이영희') },
    { id: 4, x: 700, y: 200, width: w('최정숙') },
  ];
  const got = pickLabelIds(cands, { view: { w: 600, h: 400 } });
  assert.ok(!got.has(1));
  assert.ok(got.has(3));
  assert.ok(!got.has(4));
  // 2는 말풍선(위쪽)을 피해 다른 자리에 놓이거나 빠진다
  assert.notEqual(got.get(2), 't');
});
