import { test } from 'node:test';
import assert from 'node:assert/strict';
import { hasAnyFormValue } from './composeSkin.ts';

test('값이 없으면 쓴 것이 없다', () => {
  assert.equal(hasAnyFormValue(null), false);
  assert.equal(hasAnyFormValue(undefined), false);
  assert.equal(hasAnyFormValue({}), false);
  assert.equal(hasAnyFormValue({ name: '', qty: '', flags: [], items: [{ a: '', b: '' }] }), false);
});

test('글자·숫자·선택이 하나라도 있으면 쓴 것이다', () => {
  assert.equal(hasAnyFormValue({ name: '김담당' }), true);
  assert.equal(hasAnyFormValue({ qty: 0 }), true);
  assert.equal(hasAnyFormValue({ flags: ['u'] }), true);
  assert.equal(hasAnyFormValue({ items: [{ a: '', b: '종이' }] }), true);
});
