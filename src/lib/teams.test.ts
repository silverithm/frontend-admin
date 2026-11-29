import test from 'node:test';
import assert from 'node:assert/strict';
import {
  validateTeamName, isDuplicateTeamName, moveTeamId, buildPickerRows, teamNamesOfMember, formatTeamNames, type Team, type TeamPerson,
} from './teams.ts';

const p = (memberId: number, name: string, position = '요양보호사'): TeamPerson => ({ memberId, userId: String(memberId), name, position });
const teams: Team[] = [
  { id: 1, name: '요양팀', sortOrder: 0, members: [p(1, '김가'), p(2, '이나')] },
  { id: 2, name: '간호팀', sortOrder: 1, members: [p(2, '이나'), p(3, '박다', '간호사')] },
];
const unassigned = [p(4, '최라')];

test('팀 이름 — 서버 규칙과 같다', () => {
  assert.equal(validateTeamName('방문팀'), null);
  assert.equal(validateTeamName('  방문팀  '), null);
  assert.ok(validateTeamName('   '));
  assert.ok(validateTeamName('가'.repeat(21)));
  assert.equal(validateTeamName('가'.repeat(20)), null);
  assert.match(validateTeamName('방문 팀')!, /띄어쓰기/);
  assert.match(validateTeamName('방@문')!, /@/);
  assert.match(validateTeamName('방,문')!, /쉼표/);
});

test('중복 이름 — 자기 자신은 제외', () => {
  assert.equal(isDuplicateTeamName(teams, '요양팀'), true);
  assert.equal(isDuplicateTeamName(teams, ' 요양팀 '), true);
  assert.equal(isDuplicateTeamName(teams, '요양팀', 1), false);
  assert.equal(isDuplicateTeamName(teams, '방문팀'), false);
});

test('순서 바꾸기 — 한 칸씩, 끝에서는 null', () => {
  assert.deepEqual(moveTeamId(teams, 2, -1), [2, 1]);
  assert.deepEqual(moveTeamId(teams, 1, 1), [2, 1]);
  assert.equal(moveTeamId(teams, 1, -1), null);
  assert.equal(moveTeamId(teams, 2, 1), null);
  assert.equal(moveTeamId(teams, 9, 1), null);
});

test('사람 고르기 — 다른 팀 표시·이름순·검색', () => {
  const rows = buildPickerRows(teams, unassigned, 1, '');
  assert.deepEqual(rows.map((r) => r.person.name), ['김가', '박다', '이나', '최라']);
  assert.deepEqual(rows.find((r) => r.person.memberId === 2)!.otherTeams, ['간호팀']);
  assert.deepEqual(rows.find((r) => r.person.memberId === 1)!.otherTeams, []);
  assert.deepEqual(buildPickerRows(teams, unassigned, 1, '간호사').map((r) => r.person.name), ['박다']);
  assert.deepEqual(buildPickerRows(teams, unassigned, 1, '라').map((r) => r.person.name), ['최라']);
});

test('표의 팀 줄', () => {
  assert.deepEqual(teamNamesOfMember(teams, '2'), ['요양팀', '간호팀']);
  assert.deepEqual(teamNamesOfMember(teams, 4), []);
  assert.equal(formatTeamNames(['요양팀', '간호팀']), '요양팀 · 간호팀');
  assert.equal(formatTeamNames([]), null);
});
