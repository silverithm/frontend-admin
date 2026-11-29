import test from 'node:test';
import assert from 'node:assert/strict';
import { taskStripText, taskActions, myTeamNames, applyTaskUpdate, orderAssignCandidates, buildMentionSections, draftHasTeamMention, canMakeTask, effectiveAsTask, type ChatTask, type TaskViewer } from './chatTask.ts';

const base: ChatTask = { id: 1, teams: ['요양팀'], status: 'OPEN' };
const hm = () => '14:20';

test('띠 글 — 상태별', () => {
  assert.equal(taskStripText(base, hm), '요양팀 업무');
  assert.equal(taskStripText({ ...base, teams: ['요양팀', '간호팀'] }, hm), '요양팀·간호팀 업무');
  assert.equal(taskStripText({ ...base, status: 'ASSIGNED', assigneeName: '김미숙' }, hm), '담당 김미숙');
  assert.equal(taskStripText({ ...base, status: 'DONE', completedByName: '김미숙', completedAt: 'x' }, hm), '완료 · 김미숙 · 14:20');
});

const viewer = (o: Partial<TaskViewer> = {}): TaskViewer => ({ myId: 'me', isAdmin: false, requesterId: 'req', myTeams: [], ...o });

test('단추 — 아무 관계 없는 방 사람은 맡기·전달만', () => {
  assert.deepEqual(taskActions(base, viewer()), ['take', 'assign']);
  assert.deepEqual(taskActions({ ...base, status: 'ASSIGNED', assigneeId: 'x' }, viewer()), []);
  assert.deepEqual(taskActions({ ...base, status: 'DONE', completedById: 'x' }, viewer()), []);
});

test('단추 — OPEN: 누구나 맡기·전달, 완료는 맡은 뒤에, 업무 아님은 요청한 사람·관리자만', () => {
  assert.deepEqual(taskActions(base, viewer({ requesterId: 'me' })), ['take', 'assign', 'dismiss']);
  assert.deepEqual(taskActions(base, viewer({ isAdmin: true })), ['take', 'assign', 'dismiss']);
  assert.deepEqual(taskActions(base, viewer({ myTeams: ['요양팀'] })), ['take', 'assign']);
  assert.deepEqual(taskActions(base, viewer({ myTeams: ['간호팀'] })), ['take', 'assign']);
});

test('단추 — ASSIGNED: 담당·요청한 사람·관리자만', () => {
  const t: ChatTask = { ...base, status: 'ASSIGNED', assigneeId: 'me' };
  assert.deepEqual(taskActions(t, viewer()), ['complete', 'assign']);
  assert.deepEqual(taskActions({ ...t, assigneeId: 'x' }, viewer({ requesterId: 'me' })), ['complete', 'assign']);
  assert.deepEqual(taskActions({ ...t, assigneeId: 'x' }, viewer({ isAdmin: true })), ['complete', 'assign']);
  assert.deepEqual(taskActions({ ...t, assigneeId: 'x' }, viewer({ myTeams: ['요양팀'] })), []);
});

test('단추 — DONE: 완료한 사람·담당·요청한 사람·관리자만 되돌린다', () => {
  const t: ChatTask = { ...base, status: 'DONE', assigneeId: 'a', completedById: 'c' };
  assert.deepEqual(taskActions(t, viewer({ myId: 'c' })), ['reopen']);
  assert.deepEqual(taskActions(t, viewer({ myId: 'a' })), ['reopen']);
  assert.deepEqual(taskActions(t, viewer({ requesterId: 'me' })), ['reopen']);
  assert.deepEqual(taskActions(t, viewer({ isAdmin: true })), ['reopen']);
  assert.deepEqual(taskActions(t, viewer()), []);
});

test('단추 — DISMISSED는 아무것도 없다', () => {
  assert.deepEqual(taskActions({ ...base, status: 'DISMISSED' }, viewer({ isAdmin: true })), []);
});

test('내 팀 — 호출 후보에서 내가 든 팀만', () => {
  const targets = { teams: [
    { name: '요양팀', members: [{ userId: '1', name: 'a' }, { userId: '2', name: 'b' }] },
    { name: '간호팀', members: [{ userId: '3', name: 'c' }] },
  ], elders: [] };
  assert.deepEqual(myTeamNames(targets, '2'), ['요양팀']);
  assert.deepEqual(myTeamNames(targets, '9'), []);
  assert.deepEqual(myTeamNames(null, '2'), []);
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

test('초안에 방의 팀 호출이 있어야 칩이 보인다', () => {
  const teams = ['요양팀', '간호팀'];
  assert.equal(draftHasTeamMention('@요양팀 오늘 목욕 순서 확인해 주세요', teams), true);
  assert.equal(draftHasTeamMention('확인 부탁 @간호팀', teams), true);
  assert.equal(draftHasTeamMention('@김복순 확인', teams), false);
  assert.equal(draftHasTeamMention('@요양팀장님 확인', teams), false);
  assert.equal(draftHasTeamMention('a@요양팀', teams), false);
  assert.equal(draftHasTeamMention('@사무팀 확인', teams), false);
  assert.equal(draftHasTeamMention('@요양팀', null), false);
  assert.equal(draftHasTeamMention('', teams), false);
});

test('칩이 켜져 있어도 팀 호출이 사라지면 업무로 보내지 않는다', () => {
  assert.equal(effectiveAsTask(true, '@요양팀 확인', ['요양팀']), true);
  assert.equal(effectiveAsTask(true, '확인', ['요양팀']), false);
  assert.equal(effectiveAsTask(false, '@요양팀 확인', ['요양팀']), false);
});

test('업무로 만들기는 보낸 사람·관리자의 글 메시지에서 업무가 없거나 업무 아님일 때만', () => {
  const me = { myId: '12', isAdmin: false };
  const msg = { type: 'TEXT', isDeleted: false, senderId: '12', task: null };
  assert.equal(canMakeTask(msg, me), true);
  assert.equal(canMakeTask({ ...msg, task: { status: 'DISMISSED' as const } }, me), true);
  assert.equal(canMakeTask({ ...msg, task: { status: 'OPEN' as const } }, me), false);
  assert.equal(canMakeTask({ ...msg, task: { status: 'DONE' as const } }, me), false);
  assert.equal(canMakeTask({ ...msg, senderId: '9' }, me), false);
  assert.equal(canMakeTask({ ...msg, senderId: '9' }, { myId: 'admin_3', isAdmin: true }), true);
  assert.equal(canMakeTask({ ...msg, type: 'IMAGE' }, me), false);
  assert.equal(canMakeTask({ ...msg, isDeleted: true }, me), false);
});

test('팀이 없는 업무 띠는 "업무"', () => {
  const hm = () => '14:20';
  assert.equal(taskStripText({ id: 1, teams: [], status: 'OPEN' }, hm), '업무');
});
