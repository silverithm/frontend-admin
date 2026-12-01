import test from 'node:test';
import assert from 'node:assert/strict';
import { checkResultSentence, resultReason, geoErrorSentence, friendlyError, isSuccessCode, ATTEND_METHOD_LABEL, ATTEND_METHOD_INFO } from './transportAttendText.ts';
import type { CheckResult } from './transportAttendTypes.ts';

const base: CheckResult = { result: 'CHECK_IN', mode: 'IN', time: '08:05', distanceM: null, detail: null, checkInTime: null, checkOutTime: null, nearest: null };
const ctx = { homeRadiusM: 150, areaKm: 10 };

test('성공 문장', () => {
  assert.deepEqual(checkResultSentence({ ...base, detail: '김OO 어르신 댁 80m' }, ctx), { ok: true, text: '08:05 출근했어요 (김OO 어르신 댁 80m)' });
  assert.equal(checkResultSentence({ ...base, result: 'CHECK_OUT', mode: 'OUT', time: '17:30' }, ctx).text, '17:30 퇴근했어요');
  const already = checkResultSentence({ ...base, result: 'ALREADY_IN', checkInTime: '07:50' }, ctx);
  assert.equal(already.ok, true);
  assert.match(already.text, /07:50/);
});

test('반경 밖은 가장 가까운 댁과 거리를 알려 준다', () => {
  const r = checkResultSentence({ ...base, result: 'OUT_OF_RANGE', nearest: { name: '김OO', distanceM: 420 } }, ctx);
  assert.equal(r.ok, false);
  assert.equal(r.text, '가장 가까운 어르신 댁(김OO)까지 420m예요. 150m 안에서 눌러 주세요');
});

test('송영 구역 밖 문장은 거리가 있으면 거리를 쓴다', () => {
  assert.match(checkResultSentence({ ...base, result: 'OUT_OF_AREA', distanceM: 12400 }, ctx).text, /12km 떨어져/);
  assert.match(checkResultSentence({ ...base, result: 'OUT_OF_AREA' }, ctx).text, /10km/);
});

test('모든 실패 코드가 쉬운 말 문장을 갖는다', () => {
  for (const code of ['NO_HOME', 'LOW_ACCURACY', 'NO_LOCATION', 'BAD_PHOTO', 'PHOTO_TOO_OLD', 'SITE_NOT_SET', 'NOT_EXEMPT', 'BAD_QR', 'OFF', 'WHAT']) {
    const r = checkResultSentence({ ...base, result: code }, ctx);
    assert.equal(r.ok, false, code);
    assert.ok(r.text.length > 8, code);
    assert.doesNotMatch(r.text, /[A-Z_]{4,}/, code);
  }
});

test('관리자 사유 글과 성공 판정', () => {
  assert.equal(resultReason('OUT_OF_AREA'), '송영 구역 밖');
  assert.equal(resultReason('???'), '기록되지 않음');
  assert.equal(isSuccessCode('CHECK_IN'), true);
  assert.equal(isSuccessCode('ALREADY_IN'), false);
});

test('위치 오류와 서버 오류 문장', () => {
  assert.match(geoErrorSentence(1), /허용/);
  assert.match(geoErrorSentence(3), /오래/);
  assert.match(geoErrorSentence(2), /가져오지/);
  assert.equal(friendlyError('API 오류: 500', '다시 해 주세요'), '다시 해 주세요');
  assert.equal(friendlyError('Failed to fetch', '다시 해 주세요'), '다시 해 주세요');
  assert.equal(friendlyError('이미 등록된 댁이에요', 'x'), '이미 등록된 댁이에요');
});

test('방식 다섯 개 모두 이름과 설명이 있다', () => {
  for (const m of ['HOME', 'PHOTO', 'FREE', 'VEHICLE_QR', 'TRIP'] as const) {
    assert.ok(ATTEND_METHOD_LABEL[m]);
    assert.ok(ATTEND_METHOD_INFO[m].summary && ATTEND_METHOD_INFO[m].pro && ATTEND_METHOD_INFO[m].con);
  }
});

test('송영 출발·끝 결과는 성공으로 본다', () => {
  assert.equal(isSuccessCode('TRIP_START'), true);
  assert.equal(isSuccessCode('TRIP_END'), true);
  assert.equal(checkResultSentence({ ...base, result: 'TRIP_START' }, ctx).text, '08:05 송영을 시작했어요');
  assert.equal(checkResultSentence({ ...base, result: 'TRIP_END', time: '09:10' }, ctx).ok, true);
  assert.equal(resultReason('ALREADY_IN'), '이미 출근해 있었어요');
});

test('사진 저장 실패는 따로 알려 준다', () => {
  assert.match(checkResultSentence({ ...base, result: 'BAD_PHOTO', detail: '사진을 저장하지 못했어요' }, ctx).text, /저장하지 못했어요/);
  assert.match(checkResultSentence({ ...base, result: 'BAD_PHOTO' }, ctx).text, /읽지 못했어요/);
});
