/**
 * 2026년 방문목욕·방문간호 수가 — `node --test src/lib/ltcHomeBathNursing.test.ts`
 *
 * 기대값은 원문 규칙을 손으로 적용한 값이다(코드에서 베끼지 않는다).
 * - 제25조제1항 표(그림 flSeq=169768215): 나-1 차량 내 목욕 88,990 · 나-2 가정 내 목욕 80,230 · 나-3 차량 미이용 50,100 (원)
 * - 제28조제1항 표(그림 169768527): 다-1 15분 이상~30분 미만 42,880 · 다-2 30분 이상~60분 미만 53,770 · 다-3 60분 이상 64,690
 * - 제78조제1항 표 자-2(그림 169768549): 의료기관 — 대상자 방문 23,180 · 의사 가정 방문 71,280 /
 *   보건소·보건지소 — 대상자 방문 6,260 · 의사 가정 방문 13,500
 *   (세 표 모두 연혁 제2025-247호판 그림 161513943·161513945·161513965, 공단 건강Law 현행 고시 전문 PDF 글자와 같다 — 2026-12-03)
 * - 제26조제1항: 60분 이상 산정, 40분 이상 60분 미만 80% / 제2항 단서: 나-3의 80%, 40분 이상 60분 미만 70%
 * - 제26조의2: 1·2등급 60분 이상 요양보호사 1인당 3,000원, 1일 최대 6,000원
 * - 제58조제6항: 팀장급 요양보호사 포함 2인 방문목욕 50%
 * - 제29조: 간호사 방문당 3,000원, (요건을 갖춘) 간호조무사 1,500원
 * - 시행령 제15조의8제1호: 재가급여 본인부담 100분의 15 / 시행규칙 제36조제2항제4호: 지시서 발급비용 100분의 20
 */
import test from 'node:test';
import assert from 'node:assert/strict';

import {
  BATH_FEES_2026,
  BATH_PER_WEEK,
  BATH_SEVERE_ADD_ON,
  BATH_SOLO_WASH,
  BATH_TIME_RULE,
  DEMENTIA_FIRST_NURSING,
  FAMILY_NURSE_DAYS_PER_MONTH,
  FIRST_NURSING_FREE_VISITS,
  GRADE5_NURSING,
  NURSING_FEES_2026,
  NURSING_ORDER_COPAY_PERCENT,
  NURSING_ORDER_FEES_2026,
  NURSING_ORDER_VALID_DAYS,
  NURSING_STAFF_ADD_ON,
  TEAM_LEADER_BATH_PERCENT,
  bathFee,
  bathFeeForMinutes,
  bathSevereAddOn,
  copayExact,
  hasFraction,
  monthlyLimit,
  nursingFee,
  nursingRowForMinutes,
  percentOfWhole,
  visitsTotal,
} from './ltcHomeBathNursing.ts';

test('제25조제1항 표 — 세 칸 분류번호·금액 (원문 순서)', () => {
  assert.deepEqual(
    BATH_FEES_2026.map((r) => [r.code, r.fee]),
    [
      ['나-1', 88990],
      ['나-2', 80230],
      ['나-3', 50100],
    ]
  );
  assert.equal(BATH_FEES_2026[0].label, '방문목욕 차량을 이용한 경우(차량 내 목욕)');
  assert.equal(BATH_FEES_2026[1].label, '방문목욕 차량을 이용한 경우(가정 내 목욕)');
  assert.equal(BATH_FEES_2026[2].label, '방문목욕 차량을 이용하지 아니한 경우');
});

test('제28조제1항 표 — 세 칸 분류번호·시간·금액 (원문 순서)', () => {
  assert.deepEqual(
    NURSING_FEES_2026.map((r) => [r.code, r.fromMinutes, r.toMinutes, r.fee]),
    [
      ['다-1', 15, 30, 42880],
      ['다-2', 30, 60, 53770],
      ['다-3', 60, null, 64690],
    ]
  );
});

test('분류번호로 금액 찾기, 없는 번호는 에러', () => {
  assert.equal(bathFee('나-2'), 80230);
  assert.equal(nursingFee('다-3'), 64690);
  // @ts-expect-error 없는 분류번호
  assert.throws(() => bathFee('나-4'), RangeError);
  // @ts-expect-error 없는 분류번호
  assert.throws(() => nursingFee('다-4'), RangeError);
});

test('방문목욕 소요시간 — 60분 이상 100%, 40분 이상 60분 미만 80%, 40분 미만 산정 규정 없음', () => {
  // 88,990×0.8=71,192 / 80,230×0.8=64,184 / 50,100×0.8=40,080
  assert.deepEqual(
    (['나-1', '나-2', '나-3'] as const).map((c) => bathFeeForMinutes(c, 50)),
    [71192, 64184, 40080]
  );
  assert.equal(bathFeeForMinutes('나-2', 70), 80230);
  assert.equal(bathFeeForMinutes('나-2', 60), 80230);
  assert.equal(bathFeeForMinutes('나-2', 59), 64184);
  assert.equal(bathFeeForMinutes('나-2', 40), 64184);
  assert.equal(bathFeeForMinutes('나-2', 39), null);
  assert.deepEqual(BATH_TIME_RULE, { fullMinutes: 60, partialFromMinutes: 40, partialPercent: 80 });
});

test('수치심 사유로 몸 씻기만 1인 — 나-3의 80% = 40,080원, 40분 이상 60분 미만 70% = 35,070원', () => {
  assert.equal(BATH_SOLO_WASH.code, '나-3');
  assert.equal(percentOfWhole(bathFee(BATH_SOLO_WASH.code), BATH_SOLO_WASH.percent), 40080);
  assert.equal(percentOfWhole(bathFee(BATH_SOLO_WASH.code), BATH_SOLO_WASH.shortPercent), 35070);
});

test('팀장급 요양보호사 포함 2인 방문목욕 50% — 44,495 · 40,115 · 25,050원', () => {
  assert.equal(TEAM_LEADER_BATH_PERCENT, 50);
  assert.deepEqual(
    [88990, 80230, 50100].map((f) => percentOfWhole(f, TEAM_LEADER_BATH_PERCENT)),
    [44495, 40115, 25050]
  );
});

test('1·2등급 방문목욕 중증 가산 — 1인당 3,000원, 1일 6,000원 상한, 60분 미만은 없음', () => {
  assert.equal(bathSevereAddOn(1, 60), 3000);
  assert.equal(bathSevereAddOn(2, 70), 6000);
  assert.equal(bathSevereAddOn(3, 90), 6000);
  assert.equal(bathSevereAddOn(2, 59), 0);
  assert.deepEqual(BATH_SEVERE_ADD_ON, { perCaregiver: 3000, dailyCap: 6000, minMinutes: 60 });
  assert.equal(BATH_PER_WEEK, 1);
});

test('방문간호 급여제공시간 → 분류 — 15분 미만은 표에 없음, 경계는 "이상 ~ 미만"', () => {
  assert.equal(nursingRowForMinutes(14), null);
  assert.deepEqual(
    [15, 29, 30, 59, 60, 120].map((m) => nursingRowForMinutes(m)?.code),
    ['다-1', '다-1', '다-2', '다-2', '다-3', '다-3']
  );
});

test('1회 본인부담 15% — 여섯 칸 손계산 (0.5원이 생기는 칸이 있다)', () => {
  // 88,990×15=1,334,850 → 13,348.5 / 80,230 → 12,034.5 / 50,100 → 7,515
  // 42,880×15=643,200 → 6,432 / 53,770 → 8,065.5 / 64,690 → 9,703.5
  assert.deepEqual(
    [88990, 80230, 50100, 42880, 53770, 64690].map((f) => copayExact(f)),
    [13348.5, 12034.5, 7515, 6432, 8065.5, 9703.5]
  );
  assert.equal(hasFraction(copayExact(88990)), true);
  assert.equal(hasFraction(copayExact(50100)), false);
});

test('월 4회 — 급여비용과 본인부담 15%', () => {
  // 355,960→53,394 / 320,920→48,138 / 200,400→30,060 / 171,520→25,728 / 215,080→32,262 / 258,760→38,814
  const fees = [88990, 80230, 50100, 42880, 53770, 64690];
  assert.deepEqual(
    fees.map((f) => visitsTotal(f, 4).totalFee),
    [355960, 320920, 200400, 171520, 215080, 258760]
  );
  assert.deepEqual(
    fees.map((f) => visitsTotal(f, 4).copay),
    [53394, 48138, 30060, 25728, 32262, 38814]
  );
  // 가장 비싼 나-1 4회도 5등급 월 한도액 1,208,900원보다 적다
  assert.ok(visitsTotal(88990, 4).totalFee < monthlyLimit('5'));
  assert.equal(monthlyLimit('5'), 1208900);
});

test('예시 1 — 2등급, 나-2 70분·요양보호사 2명, 한 달 4회 + 중증 가산', () => {
  // 80,230×4=320,920 · 15%=48,138 · 공단 272,782 · 가산 6,000×4=24,000(수급자 부담 없음)
  assert.deepEqual(visitsTotal(bathFeeForMinutes('나-2', 70) as number, 4), {
    totalFee: 320920,
    copay: 48138,
    insurerShare: 272782,
  });
  assert.equal(bathSevereAddOn(2, 70) * 4, 24000);
});

test('예시 2 — 4등급, 나-3 50분, 한 달 4회', () => {
  // 50,100×80%=40,080 ×4=160,320 · 15%=24,048 · 공단 136,272
  assert.deepEqual(visitsTotal(bathFeeForMinutes('나-3', 50) as number, 4), {
    totalFee: 160320,
    copay: 24048,
    insurerShare: 136272,
  });
});

test('예시 3 — 3등급, 간호사 40분(다-2) 월 2회 + 간호사 가산', () => {
  // 53,770×2=107,540 · 15%=16,131 · 공단 91,409 · 간호사 가산 3,000×2=6,000(수급자 부담 없음)
  const row = nursingRowForMinutes(40);
  assert.equal(row?.code, '다-2');
  assert.deepEqual(visitsTotal(row!.fee, 2), { totalFee: 107540, copay: 16131, insurerShare: 91409 });
  assert.equal(NURSING_STAFF_ADD_ON.nurse * 2, 6000);
});

test('방문간호지시서 발급비용(자-2) 네 칸과 본인부담 20%', () => {
  assert.deepEqual(
    NURSING_ORDER_FEES_2026.map((r) => [r.provider, r.visit, r.fee]),
    [
      ['hospital', 'patientVisits', 23180],
      ['hospital', 'doctorVisits', 71280],
      ['publicHealth', 'patientVisits', 6260],
      ['publicHealth', 'doctorVisits', 13500],
    ]
  );
  // 23,180×0.2=4,636 / 71,280×0.2=14,256 / 6,260×0.2=1,252 / 13,500×0.2=2,700
  assert.deepEqual(
    NURSING_ORDER_FEES_2026.map((r) => percentOfWhole(r.fee, NURSING_ORDER_COPAY_PERCENT)),
    [4636, 14256, 1252, 2700]
  );
  assert.equal(NURSING_ORDER_VALID_DAYS, 180);
});

test('방문간호 규칙 상수 — 원문 숫자', () => {
  assert.deepEqual(NURSING_STAFF_ADD_ON, { nurse: 3000, nursingAide: 1500 });
  assert.deepEqual(DEMENTIA_FIRST_NURSING, { withinDays: 60, totalVisits: 4, perMonth: 2, code: '다-1', firstVisitUpTo: '다-2' });
  assert.deepEqual(GRADE5_NURSING, { months: 6, perMonth: 1 });
  assert.equal(FAMILY_NURSE_DAYS_PER_MONTH, 8);
  assert.equal(FIRST_NURSING_FREE_VISITS, 3);
});

test('잘못된 입력은 에러', () => {
  assert.throws(() => bathFeeForMinutes('나-1', -1), RangeError);
  assert.throws(() => nursingRowForMinutes(Number.NaN), RangeError);
  assert.throws(() => bathSevereAddOn(1.5, 60), RangeError);
  assert.throws(() => visitsTotal(80230, -1), RangeError);
  assert.throws(() => visitsTotal(80230, 2.5), RangeError);
});
