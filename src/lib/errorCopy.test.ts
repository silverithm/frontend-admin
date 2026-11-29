import { test } from 'node:test';
import assert from 'node:assert/strict';
import { withNextStep } from './errorCopy.ts';

test('실패로 끝나는 알림 뒤에 할 일을 한 문장 더한다 — 기존 문구는 그대로', () => {
  assert.equal(withNextStep('공지사항 삭제에 실패했습니다.'), '공지사항 삭제에 실패했습니다. 잠시 후 다시 시도해 주세요.');
  assert.equal(withNextStep('팀을 바꾸지 못했어요'), '팀을 바꾸지 못했어요. 잠시 후 다시 시도해 주세요.');
  assert.equal(withNextStep('로그아웃 중 오류가 발생했습니다.'), '로그아웃 중 오류가 발생했습니다. 잠시 후 다시 시도해 주세요.');
});

test('불러오기 실패는 새로고침을 권한다', () => {
  assert.equal(withNextStep('공지사항을 불러오는데 실패했습니다.'), '공지사항을 불러오는데 실패했습니다. 새로고침해 주세요.');
});

test('이미 할 일을 말하거나 실패 문구가 아니면 그대로 둔다', () => {
  for (const m of [
    '이름을 바꾸지 못했어요. 잠시 후 다시 시도해주세요',
    '휴무 목록을 불러오지 못했습니다. 페이지를 새로고침해 주세요.',
    '이미 있는 팀 이름이에요',
    '제목과 내용을 입력해주세요.',
    '휴무 승인 중 오류가 발생했습니다: 권한이 없습니다',
    '',
  ]) {
    assert.equal(withNextStep(m), m);
  }
});
