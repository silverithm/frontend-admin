import test from 'node:test';
import assert from 'node:assert/strict';
import { shouldKeepPoint, shouldFlush, takeBatch, requeue, parseQueue, pathLengthM, elapsedText, MAX_BATCH } from './transportTrack.ts';
import type { TripPoint } from './transportAttendTypes.ts';

const P = (lat: number, lng: number, at: number, acc = 10): TripPoint => ({ latitude: lat, longitude: lng, accuracyM: acc, at });

test('정확도 100m 넘는 점은 거른다', () => {
  assert.equal(shouldKeepPoint(null, P(35.17, 128.08, 0, 100)), true);
  assert.equal(shouldKeepPoint(null, P(35.17, 128.08, 0, 101)), false);
});

test('첫 점은 쌓고, 25m 넘게 움직이거나 60초 지났을 때만 쌓는다', () => {
  const a = P(35.17, 128.08, 0);
  assert.equal(shouldKeepPoint(a, P(35.17001, 128.08, 5_000)), false); // 약 1m
  assert.equal(shouldKeepPoint(a, P(35.1704, 128.08, 5_000)), true); // 약 44m
  assert.equal(shouldKeepPoint(a, P(35.17001, 128.08, 59_999)), false);
  assert.equal(shouldKeepPoint(a, P(35.17001, 128.08, 60_000)), true);
});

test('숫자가 아닌 좌표는 버린다', () => {
  assert.equal(shouldKeepPoint(null, P(Number.NaN, 128, 0)), false);
});

test('보낼 때: 10개 차면 바로, 아니면 30초 뒤, 비었으면 안 보냄', () => {
  assert.equal(shouldFlush(0, 0, 999_999), false);
  assert.equal(shouldFlush(10, 1000, 1001), true);
  assert.equal(shouldFlush(3, 1000, 30_999), false);
  assert.equal(shouldFlush(3, 1000, 31_000), true);
});

test('묶음은 200개까지 떼고 나머지를 남긴다', () => {
  const q = Array.from({ length: 450 }, (_, i) => P(35, 128, i));
  const { batch, rest } = takeBatch(q);
  assert.equal(batch.length, MAX_BATCH);
  assert.equal(rest.length, 250);
  assert.equal(rest[0].at, 200);
});

test('못 보낸 점은 시각순으로 다시 붙고, 상한을 넘으면 오래된 것부터 버린다', () => {
  const r = requeue([P(1, 1, 30), P(1, 1, 40)], [P(1, 1, 10), P(1, 1, 20)]);
  assert.deepEqual(r.map((p) => p.at), [10, 20, 30, 40]);
  const cut = requeue([P(1, 1, 3), P(1, 1, 4)], [P(1, 1, 1), P(1, 1, 2)], 3);
  assert.deepEqual(cut.map((p) => p.at), [2, 3, 4]);
});

test('저장된 큐 읽기 — 깨진 글자·모양 틀린 항목은 버린다', () => {
  assert.deepEqual(parseQueue(null), []);
  assert.deepEqual(parseQueue('{oops'), []);
  assert.deepEqual(parseQueue('{"a":1}'), []);
  const good = P(35.1, 128.1, 5);
  assert.deepEqual(parseQueue(JSON.stringify([good, { latitude: 'x' }, null])), [good]);
});

test('점을 이은 거리', () => {
  assert.equal(pathLengthM([]), 0);
  const d = pathLengthM([P(35.17, 128.08, 0), P(35.18, 128.08, 1)]);
  assert.ok(d > 1100 && d < 1120);
});

test('경과 시간 글', () => {
  assert.equal(elapsedText(0, 30_000), '방금');
  assert.equal(elapsedText(0, 12 * 60_000), '12분');
  assert.equal(elapsedText(0, 65 * 60_000), '1시간 5분');
  assert.equal(elapsedText(0, 120 * 60_000), '2시간');
});
