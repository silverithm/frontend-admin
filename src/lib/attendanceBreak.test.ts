import test from 'node:test';
import assert from 'node:assert/strict';
import { sameBreak, breakRuleText, breakDraftProblem, hoursText, hoursToMin } from './attendanceBreak.ts';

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

test('시간 단위 입력 — 0.5시간 간격', () => {
  assert.equal(hoursText(240), '4');
  assert.equal(hoursText(270), '4.5');
  assert.equal(hoursToMin('4', 0), 240);
  assert.equal(hoursToMin('4.5', 0), 270);
  assert.equal(hoursToMin('4.3', 0), 270);
  assert.equal(hoursToMin('', 240), 0);
});
