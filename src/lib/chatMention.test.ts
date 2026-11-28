import test from 'node:test';
import assert from 'node:assert/strict';
import { tokenizeMentions, mentionsMe } from './chatMention.ts';

const kinds = (t: string, n = {}) => tokenizeMentions(t, n).map((s) => `${s.kind}:${s.text}`);

test('팀·직원·어르신을 구분해 쪼갠다', () => {
  assert.deepEqual(
    kinds('@요양팀 오늘 목욕 순서 확인 부탁해요 @김복순 @박영희', { members: ['박영희'], elders: ['김복순'] }),
    ['team:@요양팀', 'text: 오늘 목욕 순서 확인 부탁해요 ', 'elder:@김복순', 'text: ', 'member:@박영희'],
  );
});

test('이름 바로 뒤가 글자·숫자면 그 이름이 아니다 (경계 규칙)', () => {
  const r = tokenizeMentions('@김복순님 안녕', { elders: ['김복순'] });
  // 알려진 어르신으로는 안 센다 — 예전 방식(멤버 호출)으로만 칠해진다
  assert.equal(r[0].kind, 'member');
  assert.equal(r[0].text, '@김복순님');
  assert.equal(tokenizeMentions('@요양팀은 확인', {})[0].kind, 'member');
  assert.equal(tokenizeMentions('@요양팀1', {})[0].kind, 'member');
});

test('이름 뒤가 공백·문장부호·끝이면 맞는다', () => {
  assert.equal(tokenizeMentions('@요양팀, 부탁', {})[0].kind, 'team');
  assert.equal(tokenizeMentions('확인 @간호팀', {})[1].kind, 'team');
  assert.equal(tokenizeMentions('@김복순.', { elders: ['김복순'] })[0].kind, 'elder');
});

test('내 이름을 부르면 me', () => {
  assert.deepEqual(kinds('@홍길동 확인', { members: ['홍길동'], myName: '홍길동' }), ['me:@홍길동', 'text: 확인']);
  // 알려진 목록에 없어도 내 이름이면 me
  assert.equal(tokenizeMentions('@홍길동', { myName: '홍길동' })[0].kind, 'me');
});

test('긴 이름이 먼저 맞는다', () => {
  assert.equal(tokenizeMentions('@김복순 할머니', { elders: ['김복', '김복순'] })[0].text, '@김복순');
});

test('팀 이름은 방 정보가 없어도 기본 네 팀이 칠해진다', () => {
  assert.equal(tokenizeMentions('@지원팀 와주세요')[0].kind, 'team');
});

test('방 안에만 있는 자유 입력 팀도 맞는다', () => {
  assert.equal(tokenizeMentions('@방문팀 확인', { teams: ['방문팀'] })[0].kind, 'team');
});

test('이메일의 @는 호출이 아니다', () => {
  assert.deepEqual(kinds('문의 hello@carev.kr 로'), ['text:문의 hello@carev.kr 로']);
});

test('@만 있거나 @ 뒤가 공백이면 그대로 둔다', () => {
  assert.deepEqual(kinds('@ 안녕 @'), ['text:@ 안녕 @']);
});

test('mentionsMe — 경계 규칙을 지킨다', () => {
  assert.equal(mentionsMe('@홍길동 확인', '홍길동'), true);
  assert.equal(mentionsMe('@홍길동님 확인', '홍길동'), false);
  assert.equal(mentionsMe('@김철수', '홍길동'), false);
});
