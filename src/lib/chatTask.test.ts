import test from 'node:test';
import assert from 'node:assert/strict';
import { taskStripText, taskActions, applyTaskUpdate, orderAssignCandidates, buildMentionSections, type ChatTask } from './chatTask.ts';

const base: ChatTask = { id: 1, teams: ['요양팀'], status: 'OPEN' };
const hm = () => '14:20';

test('띠 글 — 상태별', () => {
  assert.equal(taskStripText(base, hm), '요양팀 업무');
  assert.equal(taskStripText({ ...base, teams: ['요양팀', '간호팀'] }, hm), '요양팀·간호팀 업무');
  assert.equal(taskStripText({ ...base, status: 'ASSIGNED', assigneeName: '김미숙' }, hm), '담당 김미숙');
  assert.equal(taskStripText({ ...base, status: 'DONE', completedByName: '김미숙', completedAt: 'x' }, hm), '완료 · 김미숙 · 14:20');
});

test('단추 — 상태별', () => {
  assert.deepEqual(taskActions(base), ['take', 'assign']);
  assert.deepEqual(taskActions({ ...base, status: 'ASSIGNED' }), ['complete', 'assign']);
  assert.deepEqual(taskActions({ ...base, status: 'DONE' }), ['reopen']);
});

test('TASK_UPDATED는 id로 찾아 바꾸고, 없으면 같은 배열을 돌려준다', () => {
  const list = [{ id: 1, content: 'a', task: null as ChatTask | null }, { id: 2, content: 'b', task: null as ChatTask | null }];
  const next = applyTaskUpdate(list, { id: 2, content: 'b', task: base });
  assert.equal(next[1].task, base);
  assert.equal(next[0], list[0]);
  assert.equal(applyTaskUpdate(list, { id: 9, content: 'z', task: base }), list);
});

test('TASK_UPDATED가 클라이언트 전용 값을 지우지 않는다', () => {
  const list = [{ id: 1, sendingStatus: 'sending' as string | undefined, task: null as ChatTask | null }];
  const next = applyTaskUpdate(list, { id: 1, task: base } as typeof list[number]);
  assert.equal(next[0].sendingStatus, 'sending');
});

test('전달 후보 — 팀 사람 먼저, 나는 제외', () => {
  const people = [
    { userId: 'a', userName: '가나' }, { userId: 'b', userName: '다라' }, { userId: 'me', userName: '나' }, { userId: 'c', userName: '마바' },
  ];
  const r = orderAssignCandidates(people, new Set(['c', 'me']), 'me').map((x) => x.person.userId);
  assert.deepEqual(r, ['c', 'a', 'b']);
});

test('호출 후보 — 팀·직원·어르신 거르기, 어르신은 8명까지·빈 입력엔 숨김', () => {
  const elders = Array.from({ length: 20 }, (_, i) => ({ id: i, name: `김어르신${i}` }));
  const targets = { teams: [{ name: '요양팀', members: [{ userId: 'a', name: 'x' }, { userId: 'b', name: 'y' }] }, { name: '간호팀', members: [] }], elders };
  const people = [{ userId: 'a', userName: '김요양' }, { userId: 'me', userName: '김나' }];
  const empty = buildMentionSections('', people, targets, 'me');
  assert.equal(empty.teams.length, 2);
  assert.deepEqual(empty.teams[0], { name: '요양팀', count: 2 });
  assert.equal(empty.elders.length, 0);
  assert.deepEqual(empty.members.map((m) => m.userId), ['a']);

  const kim = buildMentionSections('김', people, targets, 'me');
  assert.equal(kim.elders.length, 8);
  assert.equal(kim.teams.length, 0);

  assert.equal(buildMentionSections('요양', people, targets, 'me').teams[0].name, '요양팀');
  assert.equal(buildMentionSections('x', people, null, 'me').teams.length, 0);
});
