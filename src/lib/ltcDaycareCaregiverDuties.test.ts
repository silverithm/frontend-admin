/**
 * 주간보호센터 요양보호사 업무 범위 — `node --test src/lib/ltcDaycareCaregiverDuties.test.ts`
 *
 * 기대값은 원문 규칙을 손으로 적용한 값이다(코드에서 베끼지 않는다).
 * - 고시 제11조의6제1항제2호: "이용자 수 35명 이상인 주ㆍ야간보호기관 : 요양보호사로서 주ㆍ야간보호기관에서
 *   60개월(월 120시간 이상) 이상 근무한 자" + 공단 주관 승급교육 이수
 * - 제11조의7제1항: 선임 요양보호사 1명당 월 150,000원, 제3항제2호: "이용자 35명마다 1명"
 *   → 34명 0명, 35~69명 1명, 70~104명 2명, 105~139명 3명
 * - 제35조제1항: 목욕서비스 가산 수급자당 주 1회 3,000원
 * - 제30조제5항·제7항: 인지활동형 프로그램 주 3회 또는 월 12회, 1회 60분 이상
 * - 시행령 제11조의2제2항제2호: 보수교육 매 2년마다 8시간 이상
 */
import test from 'node:test';
import assert from 'node:assert/strict';

import {
  BATH_ADDON_WON,
  CONTINUING_EDU,
  DEMENTIA_PROGRAM_PER_MONTH,
  DEMENTIA_PROGRAM_PER_WEEK,
  HOME_VISIT_EDU_WON,
  LONG_STAY_RECORD_HOURS,
  PROGRAM_MIN_MINUTES,
  SENIOR_ALLOWANCE_WON,
  STANDARD_HOURS,
  seniorAllowanceBands,
  seniorAllowanceSlots,
  seniorCareerEligible,
} from './ltcDaycareCaregiverDuties.ts';

test('선임 요양보호사 경력 요건 — 이용자 35명 이상 기관, 주·야간보호기관 60개월 이상', () => {
  assert.equal(seniorCareerEligible(35, 60), true);
  assert.equal(seniorCareerEligible(80, 72), true);
  assert.equal(seniorCareerEligible(34, 60), false); // 이용자 35명 미만
  assert.equal(seniorCareerEligible(35, 59), false); // 60개월 미만
  assert.equal(seniorCareerEligible(0, 0), false);
});

test('선임 요양보호사 수당 산정인원 — 이용자 35명마다 1명', () => {
  assert.equal(seniorAllowanceSlots(0), 0);
  assert.equal(seniorAllowanceSlots(34), 0);
  assert.equal(seniorAllowanceSlots(35), 1);
  assert.equal(seniorAllowanceSlots(69), 1);
  assert.equal(seniorAllowanceSlots(70), 2);
  assert.equal(seniorAllowanceSlots(104), 2);
  assert.equal(seniorAllowanceSlots(105), 3);
  assert.equal(seniorAllowanceSlots(139), 3);
  assert.equal(seniorAllowanceSlots(140), 4);
});

test('선임 요양보호사 수당 — 1명당 월 150,000원', () => {
  // 이용자 70명, 요건을 모두 채운 선임 2명 → 2 × 150,000 = 300,000원
  assert.equal(SENIOR_ALLOWANCE_WON, 150000);
  assert.equal(seniorAllowanceSlots(70) * SENIOR_ALLOWANCE_WON, 300000);
});

test('산정인원 구간표 — 35~69명 1명, 70~104명 2명, 105~139명 3명', () => {
  assert.deepEqual(seniorAllowanceBands(139), [
    { from: 35, to: 69, slots: 1 },
    { from: 70, to: 104, slots: 2 },
    { from: 105, to: 139, slots: 3 },
  ]);
});

test('잘못된 입력은 거절한다', () => {
  assert.throws(() => seniorAllowanceSlots(-1), RangeError);
  assert.throws(() => seniorAllowanceSlots(35.5), RangeError);
  assert.throws(() => seniorCareerEligible(35, -1), RangeError);
});

test('원문 숫자 — 목욕 가산·인지활동형 프로그램·표준급여제공시간·보수교육', () => {
  assert.equal(BATH_ADDON_WON, 3000);
  assert.equal(PROGRAM_MIN_MINUTES, 60);
  assert.equal(DEMENTIA_PROGRAM_PER_WEEK, 3);
  assert.equal(DEMENTIA_PROGRAM_PER_MONTH, 12);
  assert.deepEqual(STANDARD_HOURS, { from: 8, to: 22 });
  assert.equal(LONG_STAY_RECORD_HOURS, 13);
  assert.deepEqual(CONTINUING_EDU, { everyYears: 2, minHours: 8 });
  assert.equal(HOME_VISIT_EDU_WON, 95000);
});
