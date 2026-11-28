import test from 'node:test';
import assert from 'node:assert/strict';
import { orderDashboardNotices } from './dashboardNotices.ts';

const NOW = Date.parse('2026-11-28T09:00:00+09:00');
const day = (n: number) => new Date(NOW - n * 86400000).toISOString();

const c = (id: string, extra: Record<string, unknown> = {}) => ({ id, createdAt: day(1), ...extra });
const o = (id: number, daysAgo: number) => ({ id, createdAt: day(daysAgo) });
const ids = (rows: ReturnType<typeof orderDashboardNotices<any, any>>) =>
  rows.map((r) => `${r.source[0]}${r.notice.id}`);

test('기관 고정·긴급 공지가 케어브이 운영 글보다 앞에 온다', () => {
  const rows = orderDashboardNotices(
    [c('1'), c('2', { priority: 'HIGH' }), c('3', { isPinned: true })],
    [o(10, 1), o(11, 2), o(12, 3)],
    4, NOW,
  );
  assert.deepEqual(ids(rows), ['c3', 'c2', 'o10', 'c1']);
});

test('운영 글은 최대 1개 — 가장 최근 것', () => {
  const rows = orderDashboardNotices([], [o(1, 5), o(2, 2), o(3, 9)], 5, NOW);
  assert.deepEqual(ids(rows), ['o2']);
});

test('14일이 지난 운영 글은 올리지 않는다', () => {
  assert.deepEqual(ids(orderDashboardNotices([c('1')], [o(1, 15)], 2, NOW)), ['c1']);
  assert.deepEqual(ids(orderDashboardNotices([c('1')], [o(1, 14)], 2, NOW)), ['o1', 'c1']);
});

test('줄 수 한도 안에서 자른다 — 고정 2건이면 운영 글은 밀려난다', () => {
  const rows = orderDashboardNotices(
    [c('1', { isPinned: true }), c('2', { isPinned: true }), c('3')],
    [o(9, 1)], 2, NOW,
  );
  assert.deepEqual(ids(rows), ['c1', 'c2']);
});

test('고정이 긴급보다 먼저, 같은 단계는 최신순', () => {
  const rows = orderDashboardNotices(
    [
      c('old-high', { priority: 'HIGH', createdAt: day(5) }),
      c('new-high', { priority: 'HIGH', createdAt: day(1) }),
      c('pin', { isPinned: true, createdAt: day(9) }),
    ],
    [], 5, NOW,
  );
  assert.deepEqual(ids(rows), ['cpin', 'cnew-high', 'cold-high']);
});

test('나머지 기관 공지는 최신순, 날짜가 없으면 들어온 순서를 지킨다', () => {
  const rows = orderDashboardNotices(
    [{ id: 'a' }, { id: 'b' }, { id: 'c', createdAt: day(1) }],
    [], 5, NOW,
  );
  assert.deepEqual(ids(rows), ['cc', 'ca', 'cb']);
});

test('한도가 0이면 비어 있다', () => {
  assert.deepEqual(orderDashboardNotices([c('1')], [o(1, 1)], 0, NOW), []);
});
