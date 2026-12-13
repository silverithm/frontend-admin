import test from 'node:test';
import assert from 'node:assert/strict';
import { AUDIT_ACTIONS, auditActionLabel, auditActionVariant, formatAuditTime } from './approvalAuditText.ts';

test('행동 열 개가 모두 한글 이름을 갖는다', () => {
  assert.equal(AUDIT_ACTIONS.length, 10);
  for (const action of AUDIT_ACTIONS) assert.match(auditActionLabel(action), /^[가-힣 ]+$/);
  assert.equal(auditActionLabel('FORCE'), '직권 처리');
  assert.equal(auditActionLabel('UNKNOWN'), 'UNKNOWN');
});

test('배지 색', () => {
  assert.equal(auditActionVariant('APPROVE'), 'teal');
  assert.equal(auditActionVariant('REJECT'), 'red');
  assert.equal(auditActionVariant('FORCE'), 'yellow');
  assert.equal(auditActionVariant('VIEW'), 'neutral');
});

test('시각 표기', () => {
  const now = new Date('2026-12-14T00:00:00');
  assert.equal(formatAuditTime('2026-12-14T09:05:03.123456', now), '12.14 09:05:03');
  assert.equal(formatAuditTime('2025-01-02 03:04:05', now), '2025.01.02 03:04:05');
  assert.equal(formatAuditTime('이상한 값', now), '이상한 값');
});
