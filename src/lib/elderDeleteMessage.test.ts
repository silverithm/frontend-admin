import test from 'node:test';
import assert from 'node:assert/strict';
import { elderDeleteWarning, elderDeleteFailureMessage, ELDER_DELETE_FAILED } from './elderDeleteMessage.ts';

test('서버가 한글 이유를 보냈으면 그대로 보여 준다', () => {
    const msg = '다른 기록과 연결되어 있어 삭제할 수 없습니다. 고객센터로 문의해 주세요.';
    assert.equal(elderDeleteFailureMessage(new Error(msg)), msg);
});

test('영어 예외나 상태 문구는 일반 문구로 바꾼다', () => {
    assert.equal(elderDeleteFailureMessage(new Error('An unexpected error occurred: DataIntegrityViolationException')), ELDER_DELETE_FAILED);
    assert.equal(elderDeleteFailureMessage(new Error('백엔드 서버 오류: 500')), ELDER_DELETE_FAILED);
    assert.equal(elderDeleteFailureMessage('x'), ELDER_DELETE_FAILED);
});

test('삭제 확인 경고는 출석 기록 건수를 보여 준다', () => {
    assert.match(elderDeleteWarning(12), /지난 출석 기록 12건도 함께 지워/);
    assert.match(elderDeleteWarning(null), /과거 출석 기록도 함께 지워/);
    assert.match(elderDeleteWarning(0), /케어 정보도 함께 지워/);
});
