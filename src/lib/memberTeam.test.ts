import test from 'node:test';
import assert from 'node:assert/strict';
import { effectiveTeam, formatTeamLabel, teamFromPosition, departmentPayload } from './memberTeam.ts';

test('직책으로 팀을 정한다', () => {
  assert.equal(teamFromPosition('요양보호사'), '요양팀');
  assert.equal(teamFromPosition('간호조무사'), '간호팀');
  assert.equal(teamFromPosition('사회복지사'), '사무팀');
  assert.equal(teamFromPosition('운전원'), '지원팀');
  assert.equal(teamFromPosition('시설장'), null);
  assert.equal(teamFromPosition('대표'), null);
  assert.equal(teamFromPosition(undefined), null);
});

test('직접 정한 팀이 직책보다 앞선다', () => {
  assert.deepEqual(effectiveTeam({ department: '방문팀', position: '요양보호사' }), { name: '방문팀', derived: false });
});

test('서버가 준 팀이 직책 기본값보다 앞선다 (출퇴근 현황)', () => {
  // 관리자가 사회복지사를 지원팀으로 정해 두면 서버 team=지원팀 — 직책 기본값(사무팀)으로 덮지 않는다
  assert.deepEqual(effectiveTeam({ team: '지원팀', position: '사회복지사' }), { name: '지원팀', derived: false });
  // 서버 값이 직책 기본값과 같으면 직책 기준
  assert.deepEqual(effectiveTeam({ team: '요양팀', position: '요양보호사' }), { name: '요양팀', derived: true });
  // 서버 값이 없으면 직책
  assert.deepEqual(effectiveTeam({ team: null, position: '간호사' }), { name: '간호팀', derived: true });
});

test('빈 department는 없는 것으로 본다', () => {
  assert.deepEqual(effectiveTeam({ department: '  ', position: '간호사' }), { name: '간호팀', derived: true });
});

test('직책 기준 팀은 목록에서 (직책 기준)을 붙인다', () => {
  assert.equal(formatTeamLabel({ position: '요양보호사' }), '요양팀 (직책 기준)');
  assert.equal(formatTeamLabel({ department: '사무팀', position: '요양보호사' }), '사무팀');
  assert.equal(formatTeamLabel({ position: '대표' }), '-');
});

test('직책 기준(자동)은 빈 문자열로 보낸다', () => {
  assert.equal(departmentPayload(null), '');
  assert.equal(departmentPayload(' 요양팀 '), '요양팀');
});
