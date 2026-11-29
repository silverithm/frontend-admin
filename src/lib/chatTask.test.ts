import test from 'node:test';
import assert from 'node:assert/strict';
import { taskPillText, taskActions, myTeamNames, applyTaskUpdate, orderAssignCandidates, buildMentionSections, draftHasTeamMention, taskDueChip, dueChoices, isTaskAssignee, canMakeTask, effectiveAsTask, type ChatTask, type TaskViewer } from './chatTask.ts';

const base: ChatTask = { id: 1, teams: ['요양팀'], status: 'OPEN' };
const hm = () => '14:20';

test('꼬리줄 알약 글 — 상태별', () => {
  assert.equal(taskPillText(base, hm), '담당 대기');
  assert.equal(taskPillText({ ...base, status: 'ASSIGNED', assigneeId: '5', assigneeName: '김미숙' }, hm), '담당 김미숙');
  assert.equal(taskPillText({ ...base, status: 'ASSIGNED', assigneeId: '5', assigneeName: '김미숙' }, hm, '5'), '내가 맡음');
  assert.equal(taskPillText({ ...base, status: 'DONE', completedByName: '김미숙', completedAt: 'x' }, hm), '완료 · 김미숙 · 14:20');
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


test('알약 글 — 담당 여럿·수행도', () => {
  const t: ChatTask = { ...base, status: 'ASSIGNED', assigneeId: '5', assigneeName: '김민지',
    assignees: [{ id: '5', name: '김민지' }, { id: '9', name: '이서연' }], progress: 60 };
  assert.equal(taskPillText(t, hm), '담당 김민지 외 1 · 60%');
  assert.equal(taskPillText(t, hm, '9'), '내가 맡음 외 1 · 60%');
  assert.equal(taskPillText({ ...t, progress: 0 }, hm), '담당 김민지 외 1');
  assert.equal(taskPillText({ ...t, progress: 100 }, hm), '담당 김민지 외 1');
  assert.equal(taskPillText({ ...t, assignees: [{ id: '5', name: '김민지' }], progress: 30 }, hm), '담당 김민지 · 30%');
});

test('담당자 권한 — 여럿 중 누구든', () => {
  const t: ChatTask = { ...base, status: 'ASSIGNED', assigneeId: '5', assignees: [{ id: '5', name: 'a' }, { id: '9', name: 'b' }] };
  assert.equal(isTaskAssignee(t, '9'), true);
  assert.equal(isTaskAssignee(t, '7'), false);
  const viewer = (myId: string): TaskViewer => ({ myId, isAdmin: false, requesterId: '1', myTeams: [] });
  assert.deepEqual(taskActions(t, viewer('9')), ['complete', 'assign']);
  assert.deepEqual(taskActions(t, viewer('7')), []);
});

test('기한 칩 — 날짜·기한 지남·끝난 업무', () => {
  const t: ChatTask = { ...base, status: 'ASSIGNED', dueDate: '2026-11-30' };
  assert.deepEqual(taskDueChip(t, '2026-11-29'), { text: '~11/30', overdue: false });
  assert.deepEqual(taskDueChip(t, '2026-11-30'), { text: '~11/30', overdue: false });
  assert.deepEqual(taskDueChip(t, '2026-12-01'), { text: '기한 지남', overdue: true });
  assert.equal(taskDueChip({ ...t, status: 'DONE' }, '2026-12-01'), null);
  assert.equal(taskDueChip({ ...t, dueDate: null }, '2026-12-01'), null);
});

test('기한 고르기 — 이번 주 금은 오늘·내일과 겹치면 뺀다', () => {
  const keys = (d: string) => dueChoices(d).map((c) => `${c.key}:${c.value}`);
  // 2026-11-29는 일요일 → 금요일은 12/4
  assert.deepEqual(keys('2026-11-29'), ['none:null', 'today:2026-11-29', 'tomorrow:2026-11-30', 'friday:2026-12-04']);
  // 목요일 → 금요일이 내일과 같다
  assert.deepEqual(keys('2026-12-03'), ['none:null', 'today:2026-12-03', 'tomorrow:2026-12-04']);
  // 금요일 → 오늘과 같다
  assert.deepEqual(keys('2026-12-04'), ['none:null', 'today:2026-12-04', 'tomorrow:2026-12-05']);
});
