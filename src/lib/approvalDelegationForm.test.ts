import test from 'node:test';
import assert from 'node:assert/strict';
import { canRevoke, delegationRange, formatDelegationPeriod, splitKey, validateDelegation, type DelegationFormValue } from './approvalDelegationForm.ts';

const base: DelegationFormValue = { scope: 'ALL', toKey: 'MEMBER:7', startDate: '2026-12-15', endDate: '2026-12-20', templateId: '', reason: '' };

test('정상 입력은 통과한다', () => {
  assert.equal(validateDelegation(base, 'MEMBER:1'), null);
});

test('맡길 사람 필수·본인 불가', () => {
  assert.match(validateDelegation({ ...base, toKey: '' }, 'MEMBER:1')!, /골라/);
  assert.match(validateDelegation({ ...base, toKey: 'MEMBER:1' }, 'MEMBER:1')!, /나에게/);
});

test('위임전결은 양식이 있어야 한다, 대결은 필요 없다', () => {
  assert.match(validateDelegation({ ...base, scope: 'TEMPLATE' }, 'MEMBER:1')!, /양식/);
  assert.equal(validateDelegation({ ...base, scope: 'TEMPLATE', templateId: '3' }, 'MEMBER:1'), null);
});

test('기간 — 같은 날 가능, 거꾸로 불가, 1년 초과 불가', () => {
  assert.equal(validateDelegation({ ...base, endDate: '2026-12-15' }, 'MEMBER:1'), null);
  assert.match(validateDelegation({ ...base, endDate: '2026-12-14' }, 'MEMBER:1')!, /늦어야/);
  assert.match(validateDelegation({ ...base, startDate: '' }, 'MEMBER:1')!, /입력/);
  assert.equal(validateDelegation({ ...base, startDate: '2026-12-15', endDate: '2027-12-14' }, 'MEMBER:1'), null);
  assert.match(validateDelegation({ ...base, startDate: '2026-12-15', endDate: '2028-01-20' }, 'MEMBER:1')!, /1년/);
});

test('사유 길이 상한', () => {
  assert.match(validateDelegation({ ...base, reason: 'a'.repeat(201) }, 'MEMBER:1')!, /200자/);
});

test('기간은 시작 0시~종료일 끝까지로 보낸다', () => {
  assert.deepEqual(delegationRange('2026-12-15', '2026-12-20'), { startAt: '2026-12-15T00:00:00', endAt: '2026-12-20T23:59:59' });
});

test('선택기 값 나누기', () => {
  assert.deepEqual(splitKey('ADMIN:3'), { type: 'ADMIN', id: 3 });
  assert.equal(splitKey('X:3'), null);
  assert.equal(splitKey('MEMBER:'), null);
});

test('기간 표시 — 올해는 연도 생략, 같은 날은 하루만', () => {
  const now = new Date('2026-12-14T00:00:00');
  assert.equal(formatDelegationPeriod('2026-12-15T00:00:00', '2026-12-20T23:59:59', now), '12.15 ~ 12.20');
  assert.equal(formatDelegationPeriod('2026-12-15T00:00:00', '2026-12-15T23:59:59', now), '12.15');
  assert.equal(formatDelegationPeriod('2026-12-30T00:00:00', '2027-01-03T23:59:59', now), '12.30 ~ 2027.01.03');
});

test('철회는 예정·진행 중만', () => {
  assert.equal(canRevoke('예정'), true);
  assert.equal(canRevoke('진행 중'), true);
  assert.equal(canRevoke('끝남'), false);
  assert.equal(canRevoke('철회'), false);
});
