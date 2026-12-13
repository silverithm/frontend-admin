import test from 'node:test';
import assert from 'node:assert/strict';
import { REMIND_OPTIONS, remindHoursFromValue, remindOptionsFor, remindValue } from './approvalRemind.ts';

test('선택지는 끔·4·8·24·48', () => {
  assert.deepEqual(REMIND_OPTIONS.map((o) => o.value), ['off', '4', '8', '24', '48']);
});

test('끔은 null, 숫자는 그대로, 범위 밖은 끔', () => {
  assert.equal(remindHoursFromValue('off'), null);
  assert.equal(remindHoursFromValue('24'), 24);
  assert.equal(remindHoursFromValue('0'), null);
  assert.equal(remindHoursFromValue('169'), null);
  assert.equal(remindHoursFromValue('abc'), null);
  assert.equal(remindValue(null), 'off');
  assert.equal(remindValue(8), '8');
});

test('목록에 없는 시간(예: 12)도 선택지에 나타난다', () => {
  assert.equal(remindOptionsFor(12).some((o) => o.value === '12'), true);
  assert.equal(remindOptionsFor(24), REMIND_OPTIONS);
  assert.equal(remindOptionsFor(null), REMIND_OPTIONS);
});
