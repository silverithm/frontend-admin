import test from 'node:test';
import assert from 'node:assert/strict';
import {
  sameBreak, breakRuleText, breakDraftProblem, hoursText, hoursToMin, windowsTotalMin, windowsProblem, breakProblem,
  windowText, clockToMin, rosterFilter,
} from './attendanceBreak.ts';

test('근무 시간 기준 글과 검사', () => {
  assert.equal(breakRuleText({ afterMin: 480, deductMin: 60 }), '8시간 이상이면 1시간 빼기');
  assert.equal(breakDraftProblem([{ afterMin: 240, deductMin: 30 }, { afterMin: 480, deductMin: 60 }]), null);
  assert.ok(breakDraftProblem([]));
  assert.ok(breakDraftProblem([{ afterMin: 60, deductMin: 60 }]));
  assert.ok(breakDraftProblem([{ afterMin: 240, deductMin: 30 }, { afterMin: 240, deductMin: 60 }]));
});

test('시간 단위 입력 — 0.5시간 간격', () => {
  assert.equal(hoursText(240), '4');
  assert.equal(hoursText(270), '4.5');
  assert.equal(hoursToMin('4.3', 0), 270);
  assert.equal(hoursToMin('', 240), 0);
});

test('휴게시간대 — 글·합계(겹침은 한 번)·검사', () => {
  assert.equal(clockToMin('12:00'), 720);
  assert.equal(clockToMin('24:00'), 1440);
  assert.equal(clockToMin('25:00'), null);
  assert.equal(windowText({ name: '점심', start: '12:00', end: '13:00' }), '점심 12:00~13:00 (1시간)');
  const ws = [{ name: '점심', start: '12:00', end: '13:00' }, { name: '연장', start: '12:30', end: '13:30' }, { name: '오후', start: '15:00', end: '15:15' }];
  assert.equal(windowsTotalMin(ws), 105);
  assert.equal(windowsProblem(ws, true), null);
  assert.ok(windowsProblem([], true));
  assert.equal(windowsProblem([], false), null);
  assert.ok(windowsProblem([{ name: '점심', start: '13:00', end: '12:00' }], true));
  assert.ok(windowsProblem([{ name: '', start: '12:00', end: '13:00' }], true));
});

test('방식별 저장 검사 — 안 쓰는 방식은 보지 않는다', () => {
  const base = { rules: [{ afterMin: 240, deductMin: 30 }], windows: [] };
  assert.equal(breakProblem({ ...base, mode: 'OFF' }), null);
  assert.equal(breakProblem({ ...base, mode: 'HOURS' }), null);
  assert.ok(breakProblem({ ...base, mode: 'WINDOW' }));
  assert.equal(breakProblem({ rules: [], windows: [{ name: '점심', start: '12:00', end: '13:00' }], mode: 'WINDOW' }), null);
});

test('바뀐 곳이 없으면 같은 설정', () => {
  const a = { mode: 'WINDOW' as const, rules: [{ afterMin: 240, deductMin: 30 }], windows: [{ name: '점심', start: '12:00', end: '13:00' }] };
  assert.equal(sameBreak(a, JSON.parse(JSON.stringify(a))), true);
  assert.equal(sameBreak(a, { ...a, mode: 'OFF' }), false);
  assert.equal(sameBreak(a, { ...a, windows: [{ name: '점심', start: '12:00', end: '13:30' }] }), false);
});

test('명단 보기 거르기', () => {
  const rows = [
    { name: '김도형', excluded: true, team: null, position: '이사장' },
    { name: '강민서', excluded: false, team: '요양팀', position: '요양보호사' },
    { name: '권지우', excluded: false, team: '지원팀', position: '운전원' },
  ];
  assert.deepEqual(rosterFilter(rows, 'all', '').map((r) => r.name), ['김도형', '강민서', '권지우']);
  assert.deepEqual(rosterFilter(rows, 'in', '').map((r) => r.name), ['강민서', '권지우']);
  assert.deepEqual(rosterFilter(rows, 'out', '').map((r) => r.name), ['김도형']);
  assert.deepEqual(rosterFilter(rows, 'all', '요양').map((r) => r.name), ['강민서']);
});
