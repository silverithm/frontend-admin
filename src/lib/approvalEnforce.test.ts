import test from 'node:test';
import assert from 'node:assert/strict';
import { RECIPIENT_MAX, validateRecipient } from './approvalEnforce.ts';

test('수신처 — 비면 안 되고, 공백만도 안 되고, 상한을 넘으면 안 된다', () => {
  assert.match(validateRecipient('')!, /적어/);
  assert.match(validateRecipient('   ')!, /적어/);
  assert.equal(validateRecipient('○○구청장'), null);
  assert.equal(validateRecipient('가'.repeat(RECIPIENT_MAX)), null);
  assert.match(validateRecipient('가'.repeat(RECIPIENT_MAX + 1))!, /500자/);
});
