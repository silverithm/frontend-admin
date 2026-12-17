/**
 * 2026년 단기보호 수가 — `node --test src/lib/ltcShortTermCare.test.ts`
 *
 * 기대값은 원문 규칙을 손으로 적용한 값이다(코드에서 베끼지 않는다).
 * - 제37조제1항 표(그림 flSeq=169768533): 마-1 1등급 74,060 · 마-2 2등급 68,580 · 마-3 3등급 63,350 ·
 *   마-4 4등급 61,680 · 마-5 5등급 60,000 (원) — 공단 건강Law 현행 고시(제2026-189호) 전문 PDF 글자, 연혁 제2025-247호판
 *   (2026.1.1. 시행) 그림 161513949와도 같다
 * - 제13조제1항 표(그림 169768521): 월 한도액 1등급 2,512,900 · 2등급 2,331,200 · 3등급 1,528,200 · 4등급 1,409,700 · 5등급 1,208,900
 * - 시행령 제15조의8제1호: 재가급여 본인부담 100분의 15
 * - 제38조제2항: 입·퇴소 당일 12시간 미만 50%
 * - 제36조의3제1항 단서: 인지지원등급의 가족휴가제 단기보호는 마-5
 * - 2025년 금액(2026-12-12): 2025.1.1. 시행 제2024-295호 일부개정고시 PDF(건강Law 연혁 SEQ_HISTORY=593772) 글자에서 손으로 옮김
 *   개정문 "제37조제1항 표를 다음과 같이 한다": 마-1 71,970 · 마-2 66,640 · 마-3 61,560 · 마-4 59,940 · 마-5 58,300
 *   (국가법령정보센터 연혁 제2024-295호·제2025-27호·제2025-115호판 그림 3배 판독과도 같다)
 * - 2025년 가족휴가제: 연간 11일 — 제2025-247호 개정문 "제36조의2제1항 중 "11일"을 "12일"로 한다"
 */
import test from 'node:test';
import assert from 'node:assert/strict';

import {
  COGNITIVE_FAMILY_RESPITE_CODE,
  FAMILY_RESPITE_DAYS_PER_YEAR,
  FAMILY_RESPITE_DAYS_PER_YEAR_2025,
  LONG_STAY_REDUCTION,
  SHORT_TERM_FEES_2025,
  SHORT_TERM_FEES_2026,
  SHORT_TERM_RAISE_ROWS,
  STAY_LIMIT,
  STAY_LIMIT_PRE2018,
  TEMPORARY_SUPPORT,
  copayExact,
  hasFraction,
  limitLeftAfter,
  monthlyLimit,
  percentOfWhole,
  raisePercent,
  shortTermFee,
  shortTermStay,
} from './ltcShortTermCare.ts';

test('2025년 제37조제1항 다섯 칸 — 제2024-295호 PDF 글자에서 손으로 옮긴 값', () => {
  assert.deepEqual(SHORT_TERM_FEES_2025, {
    '마-1': 71970,
    '마-2': 66640,
    '마-3': 61560,
    '마-4': 59940,
    '마-5': 58300,
  });
});

test('2025년 대비 인상액 — 다섯 칸 손으로 뺀 값 (원문 순서)', () => {
  // 74,060−71,970=2,090 / 68,580−66,640=1,940 / 63,350−61,560=1,790 / 61,680−59,940=1,740 / 60,000−58,300=1,700
  assert.deepEqual(
    SHORT_TERM_RAISE_ROWS.map((r) => [r.code, r.grade, r.fee2025, r.fee2026, r.raise]),
    [
      ['마-1', '1', 71970, 74060, 2090],
      ['마-2', '2', 66640, 68580, 1940],
      ['마-3', '3', 61560, 63350, 1790],
      ['마-4', '4', 59940, 61680, 1740],
      ['마-5', '5', 58300, 60000, 1700],
    ]
  );
});

test('2025년 대비 인상률 — 소수 둘째 자리 반올림 (Decimal로 따로 셈)', () => {
  // 2,090÷71,970=2.9040% / 1,940÷66,640=2.9112% / 1,790÷61,560=2.9077% / 1,740÷59,940=2.9029% / 1,700÷58,300=2.9160%
  assert.equal(raisePercent(71970, 74060), 2.9);
  assert.equal(raisePercent(58300, 60000), 2.92);
  assert.deepEqual(
    SHORT_TERM_RAISE_ROWS.map((r) => r.percent),
    [2.9, 2.91, 2.91, 2.9, 2.92]
  );
});

test('가족휴가제 연간 일수 — 2025년 11일, 2026년 12일 (제36조의2제1항)', () => {
  assert.equal(FAMILY_RESPITE_DAYS_PER_YEAR_2025, 11);
  assert.equal(FAMILY_RESPITE_DAYS_PER_YEAR, 12);
});

test('제37조제1항 표 — 다섯 칸 분류번호·등급·금액 (원문 순서)', () => {
  assert.deepEqual(
    SHORT_TERM_FEES_2026.map((r) => [r.code, r.grade, r.fee]),
    [
      ['마-1', '1', 74060],
      ['마-2', '2', 68580],
      ['마-3', '3', 63350],
      ['마-4', '4', 61680],
      ['마-5', '5', 60000],
    ]
  );
});

test('분류번호로 금액 찾기, 인지지원등급 가족휴가제는 마-5 = 60,000원, 없는 번호는 에러', () => {
  assert.equal(shortTermFee('마-1'), 74060);
  assert.equal(shortTermFee('마-3'), 63350);
  assert.equal(shortTermFee(COGNITIVE_FAMILY_RESPITE_CODE), 60000);
  // @ts-expect-error 없는 분류번호
  assert.throws(() => shortTermFee('마-6'), RangeError);
});

test('1일 본인부담 15% — 다섯 칸 손계산 (3등급은 0.5원이 생긴다)', () => {
  // 74,060×0.15=11,109 / 68,580×0.15=10,287 / 63,350×0.15=9,502.5 / 61,680×0.15=9,252 / 60,000×0.15=9,000
  assert.deepEqual(
    [74060, 68580, 63350, 61680, 60000].map((f) => copayExact(f)),
    [11109, 10287, 9502.5, 9252, 9000]
  );
  assert.equal(hasFraction(copayExact(63350)), true);
  assert.equal(hasFraction(copayExact(74060)), false);
});

test('9일 이용 — 급여비용·본인부담·남는 월 한도액', () => {
  // 급여비용: 74,060×9=666,540 / 68,580×9=617,220 / 63,350×9=570,150 / 61,680×9=555,120 / 60,000×9=540,000
  // 본인부담(15%, 10원 미만 버림): 99,981→99,980 / 92,583→92,580 / 85,522.5→85,520 / 83,268→83,260 / 81,000
  const stays = SHORT_TERM_FEES_2026.map((r) => shortTermStay({ dailyFee: r.fee, fullDays: 9 }));
  assert.deepEqual(
    stays.map((s) => s.totalFee),
    [666540, 617220, 570150, 555120, 540000]
  );
  assert.deepEqual(
    stays.map((s) => s.copay),
    [99980, 92580, 85520, 83260, 81000]
  );
  // 남는 한도: 2,512,900−666,540=1,846,360 / 2,331,200−617,220=1,713,980 / 1,528,200−570,150=958,050
  //           1,409,700−555,120=854,580 / 1,208,900−540,000=668,900
  assert.deepEqual(
    (['1', '2', '3', '4', '5'] as const).map((g) => limitLeftAfter(g, 9)),
    [1846360, 1713980, 958050, 854580, 668900]
  );
});

test('월 한도액 — 제13조제1항 표 그대로', () => {
  assert.deepEqual(
    (['1', '2', '3', '4', '5'] as const).map((g) => monthlyLimit(g)),
    [2512900, 2331200, 1528200, 1409700, 1208900]
  );
});

test('월 15일(2017.12.31. 이전 지정 기관)도 단기보호만이면 모든 등급에서 한도 안', () => {
  // 74,060×15=1,110,900 < 2,512,900 / 68,580×15=1,028,700 < 2,331,200 / 63,350×15=950,250 < 1,528,200
  // 61,680×15=925,200 < 1,409,700 / 60,000×15=900,000 < 1,208,900
  assert.deepEqual(
    (['1', '2', '3', '4', '5'] as const).map((g) => limitLeftAfter(g, 15)),
    [1402000, 1302500, 577950, 484500, 308900]
  );
});

test('입·퇴소 당일 12시간 미만 50% — 다섯 칸', () => {
  // 37,030 / 34,290 / 31,675 / 30,840 / 30,000
  assert.deepEqual(
    [74060, 68580, 63350, 61680, 60000].map((f) => percentOfWhole(f, 50)),
    [37030, 34290, 31675, 30840, 30000]
  );
});

test('예시 1 — 1등급, 9일(입·퇴소일 모두 12시간 이상)', () => {
  // 74,060×9=666,540 · 15%=99,981→99,980 · 공단 666,540−99,980=566,560
  assert.deepEqual(shortTermStay({ dailyFee: 74060, fullDays: 9 }), {
    totalFee: 666540,
    copay: 99980,
    insurerShare: 566560,
  });
});

test('예시 2 — 3등급, 15시 입소(9시간) + 7일 + 10시 퇴소(10시간)', () => {
  // 63,350×7=443,450 + 31,675×2=63,350 → 506,800 · 15%=76,020 · 공단 430,780
  assert.deepEqual(shortTermStay({ dailyFee: 63350, fullDays: 7, shortDays: 2 }), {
    totalFee: 506800,
    copay: 76020,
    insurerShare: 430780,
  });
});

test('예시 3 — 인지지원등급, 가족휴가제 단기보호 3일(마-5)', () => {
  // 60,000×3=180,000 · 15%=27,000 · 공단 153,000
  assert.deepEqual(shortTermStay({ dailyFee: shortTermFee('마-5'), fullDays: 3 }), {
    totalFee: 180000,
    copay: 27000,
    insurerShare: 153000,
  });
});

test('이용 기간·감산·한시적 지원금 상수 — 원문 숫자', () => {
  assert.deepEqual(STAY_LIMIT, { daysPerMonth: 9, extensionDays: 9, extensionsPerYear: 4 });
  assert.deepEqual(STAY_LIMIT_PRE2018, { daysPerMonth: 15, extensionDays: 15, extensionsPerYear: 2 });
  assert.deepEqual(
    LONG_STAY_REDUCTION.map((r) => [r.fromDay, r.toDay, r.percent]),
    [
      [91, 150, 5],
      [151, 210, 15],
    ]
  );
  assert.deepEqual(TEMPORARY_SUPPORT, { monthly: 100000, shortMonthly: 50000, shortMaxDays: 4, months: 36 });
});

test('음수·소수 날 수, 0.5원 단위가 아닌 본인부담, 원 미만 50%는 에러', () => {
  assert.throws(() => shortTermStay({ dailyFee: 74060, fullDays: -1 }), RangeError);
  assert.throws(() => shortTermStay({ dailyFee: 74060, fullDays: 1.5 }), RangeError);
  // 31,675×15% = 4,751.25 — 0.5원 단위가 아니다
  assert.throws(() => copayExact(31675), RangeError);
  // 63,355×50% = 31,677.5
  assert.throws(() => percentOfWhole(63355, 50), RangeError);
});
