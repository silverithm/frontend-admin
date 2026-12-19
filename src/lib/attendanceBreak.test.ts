import test from 'node:test';
import assert from 'node:assert/strict';
import { sameBreak, breakRuleText, breakDraftProblem } from './attendanceBreak.ts';

test('휴게 기준 글과 검사', () => {
  assert.equal(breakRuleText({ afterMin: 480, deductMin: 60 }), '8시간 이상이면 1시간 빼기');
  assert.equal(breakRuleText({ afterMin: 240, deductMin: 30 }), '4시간 이상이면 30분 빼기');
  assert.equal(breakDraftProblem([{ afterMin: 240, deductMin: 30 }, { afterMin: 480, deductMin: 60 }]), null);
  assert.ok(breakDraftProblem([]));
  assert.ok(breakDraftProblem([{ afterMin: 60, deductMin: 60 }]));
  assert.ok(breakDraftProblem([{ afterMin: 240, deductMin: 30 }, { afterMin: 240, deductMin: 60 }]));
});

test('바뀐 곳이 없으면 같은 설정', () => {
  const a = { on: true, rules: [{ afterMin: 240, deductMin: 30 }] };
  assert.equal(sameBreak(a, { on: true, rules: [{ afterMin: 240, deductMin: 30 }] }), true);
  assert.equal(sameBreak(a, { on: false, rules: a.rules }), false);
  assert.equal(sameBreak(a, { on: true, rules: [{ afterMin: 240, deductMin: 45 }] }), false);
});
