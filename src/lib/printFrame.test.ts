import test from 'node:test';
import assert from 'node:assert/strict';

import { infoRows, infoValue, printContentWidthMm, PRINT_PAGE_MARGIN_MM } from './printFrame.ts';

test('기본정보 칸은 두 칸씩 한 줄이고 홀수면 마지막 둘째 칸이 빈다', () => {
  const rows = infoRows([{ label: 'a', value: '1' }, { label: 'b', value: '2' }, { label: 'c', value: '3' }]);
  assert.equal(rows.length, 2);
  assert.equal(rows[0][1]?.label, 'b');
  assert.equal(rows[1][1], null);
});

test('빈 값은 - 로 찍는다', () => {
  assert.equal(infoValue(''), '-');
  assert.equal(infoValue('  '), '-');
  assert.equal(infoValue(null), '-');
  assert.equal(infoValue('관리자'), '관리자');
});

test('본문 폭은 종이 폭에서 좌우 여백을 뺀 값', () => {
  assert.equal(printContentWidthMm(210), 210 - PRINT_PAGE_MARGIN_MM * 2);
  assert.equal(printContentWidthMm(297, 10), 277);
});
