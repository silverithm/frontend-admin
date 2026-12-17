/**
 * 2026년 방문요양 수가 — `node --test src/lib/ltcHomeCare.test.ts`
 *
 * 기대값은 원문 규칙을 손으로 적용한 값이다(코드에서 베끼지 않는다).
 * - 제18조 표(그림 flSeq=169768523, 공단 현행 전문 PDF·연혁 제2025-247호판 그림 161513941과 일치): 가-1 30분 17,450 ·
 *   가-2 60분 25,320 · 가-3 90분 34,120 ·
 *   가-4 120분 43,430 · 가-5 150분 50,640 · 가-6 180분 57,020 · 가-7 210분 63,530 · 가-8 240분 70,080 (원)
 * - 제13조제1항 월 한도액: 1등급 2,512,900 · 2등급 2,331,200 · 3등급 1,528,200 · 4등급 1,409,700 (원)
 * - 제19조의2: 1회 60분 이상 120분 미만 2,000원, 120분 이상 180분 미만 4,000원, 180분 이상 6,000원, 1일 6,000원 상한
 * - 제19조제2항: 가-7·가-8은 1·2등급만
 * - 시행령 제15조의8: 재가급여 본인부담 100분의 15, 제13조제6항: 한도 초과분은 수급자 전부 부담
 * - 2025년 제18조 표(2026-12-09): 보건복지부고시 제2024-295호(2025.1.1. 시행) 일부개정고시 PDF(공단 건강Law 연혁 첨부) 글자
 *   "제18조 표를 다음과 같이 한다" — 가-1 16,940 · 가-2 24,580 · 가-3 33,120 · 가-4 42,160 · 가-5 49,160 · 가-6 55,350 ·
 *   가-7 61,670 · 가-8 68,030 (원). 국가법령정보센터 연혁 세 판(제2024-295호·제2025-27호·제2025-115호)의 그림도 같다.
 * - 2025년 중증 가산·종일 방문요양(2026-12-14): 연혁 세 판 본문 글자 — 제19조의2제1항 "1회 180분 이상 제공하는 경우 수급자 1인당
 *   일 3,000원을 가산한다", 제36조의2제1항 "연간 11일 이내", 제36조의3제2항제1호 "1회당 기본 95,960원", 제2호 "1회 제공 당
 *   76,510원을 가산금으로". 제2025-247호 개정문이 "11일"→"12일", "95,960원"→"98,860원", "76,510원"→"78,820원"으로 고쳤다.
 * - 원거리교통비용(2026-12-16): 제21조 표 — 보건복지부 제2024-295호 고시 전문 HWPX의 그림·연혁 2016~2024년 판 그림에서 읽은 값.
 *   5km 이상 10km 미만 3,400 · 15km 미만 5,100 · 20km 미만 6,800 · 25km 미만 8,500 · 30km 미만 10,200 · 35km 미만 11,900 ·
 *   35km 이상 13,600 (원, 방문당). 별표 1 육지지역: 대중교통 이용지점 거리·1일 운행횟수·기관까지 거리 1~5점, 7점 이상이 대상.
 */
import test from 'node:test';
import assert from 'node:assert/strict';

import {
  ALL_DAY_HOME_CARE,
  ALL_DAY_HOME_CARE_2025,
  ALL_DAY_RAISE_ROWS,
  HOME_CARE_FEES_2025,
  HOME_CARE_FEES_2026,
  REMOTE_SCORE_ISLAND,
  REMOTE_SCORE_LAND,
  REMOTE_TRAVEL_FEES,
  REMOTE_TRAVEL_ISLAND_DAILY,
  REMOTE_TRAVEL_MIN_SCORE,
  SEVERE_ADD_ON_2025,
  codeAllowedForGrade,
  raisePercentOf,
  severeAddOnPerDay2025,
  homeCareFee,
  homeCareMonth,
  homeCareRaise,
  homeCareRaisePercent,
  landRemoteScore,
  remoteTravelRow,
  rowForMinutes,
  severeAddOnPerDay,
  severeAddOnPerVisit,
  visitsWithinLimit,
} from './ltcHomeCare.ts';

test('제18조 표 — 여덟 칸 금액과 시간', () => {
  assert.deepEqual(
    HOME_CARE_FEES_2026.map((r) => [r.code, r.minutes, r.fee]),
    [
      ['가-1', 30, 17450],
      ['가-2', 60, 25320],
      ['가-3', 90, 34120],
      ['가-4', 120, 43430],
      ['가-5', 150, 50640],
      ['가-6', 180, 57020],
      ['가-7', 210, 63530],
      ['가-8', 240, 70080],
    ]
  );
});

test('2025년 제18조 표 — 여덟 칸', () => {
  assert.deepEqual(HOME_CARE_FEES_2025, {
    '가-1': 16940,
    '가-2': 24580,
    '가-3': 33120,
    '가-4': 42160,
    '가-5': 49160,
    '가-6': 55350,
    '가-7': 61670,
    '가-8': 68030,
  });
});

test('2025년 대비 인상액·인상률 (손으로 뺀 값)', () => {
  // 17,450−16,940=510 · 25,320−24,580=740 · 34,120−33,120=1,000 · 43,430−42,160=1,270
  // 50,640−49,160=1,480 · 57,020−55,350=1,670 · 63,530−61,670=1,860 · 70,080−68,030=2,050
  assert.deepEqual(
    HOME_CARE_FEES_2026.map((r) => homeCareRaise(r.code)),
    [510, 740, 1000, 1270, 1480, 1670, 1860, 2050]
  );
  // 510/16,940=3.0106% → 3.01 · 740/24,580=3.0106% → 3.01 · 1,000/33,120=3.0193% → 3.02 · 1,270/42,160=3.0123% → 3.01
  // 1,480/49,160=3.0106% → 3.01 · 1,670/55,350=3.0172% → 3.02 · 1,860/61,670=3.0161% → 3.02 · 2,050/68,030=3.0134% → 3.01
  assert.deepEqual(
    HOME_CARE_FEES_2026.map((r) => homeCareRaisePercent(r.code)),
    [3.01, 3.01, 3.02, 3.01, 3.01, 3.02, 3.02, 3.01]
  );
});

test('급여제공시간 → 표의 행 ("N분 이상")', () => {
  assert.equal(rowForMinutes(29), null);
  assert.equal(rowForMinutes(30)?.code, '가-1');
  assert.equal(rowForMinutes(59)?.code, '가-1');
  assert.equal(rowForMinutes(60)?.code, '가-2');
  assert.equal(rowForMinutes(179)?.code, '가-5');
  assert.equal(rowForMinutes(180)?.code, '가-6');
  assert.equal(rowForMinutes(269)?.code, '가-8');
});

test('중증 수급자 가산 — 구간 경계와 1일 상한', () => {
  assert.equal(severeAddOnPerVisit(59), 0);
  assert.equal(severeAddOnPerVisit(60), 2000);
  assert.equal(severeAddOnPerVisit(119), 2000);
  assert.equal(severeAddOnPerVisit(120), 4000);
  assert.equal(severeAddOnPerVisit(179), 4000);
  assert.equal(severeAddOnPerVisit(180), 6000);
  assert.equal(severeAddOnPerVisit(240), 6000);
  // 하루 90분 두 번 = 2,000 + 2,000 = 4,000 (상한 아래)
  assert.equal(severeAddOnPerDay([90, 90]), 4000);
  // 하루 120분 두 번 = 4,000 + 4,000 = 8,000 → 상한 6,000
  assert.equal(severeAddOnPerDay([120, 120]), 6000);
  // 60분 세 번 = 6,000 (상한과 같음)
  assert.equal(severeAddOnPerDay([60, 60, 60]), 6000);
});

test('2025년 중증 가산·종일 방문요양 — 원문 글자 그대로', () => {
  assert.deepEqual({ ...SEVERE_ADD_ON_2025 }, { minMinutes: 180, wonPerDay: 3000 });
  assert.deepEqual({ ...ALL_DAY_HOME_CARE_2025 }, { daysPerYear: 11, baseWon: 95960, extraWon: 76510 });
  // 2026년(제2025-247호부터): 연간 12일, 기본 98,860원, 가산금 78,820원
  assert.equal(ALL_DAY_HOME_CARE.daysPerYear, 12);
  assert.equal(ALL_DAY_HOME_CARE.baseWon, 98860);
  assert.equal(ALL_DAY_HOME_CARE.extraWon, 78820);
});

test('2025년 규정의 하루 중증 가산 — 1회 180분 이상 방문이 있는 날만 일 3,000원', () => {
  assert.equal(severeAddOnPerDay2025([240]), 3000);
  assert.equal(severeAddOnPerDay2025([180]), 3000);
  assert.equal(severeAddOnPerDay2025([179]), 0);
  // 120분 한 번: 2025년 0원 → 2026년 4,000원
  assert.equal(severeAddOnPerDay2025([120]), 0);
  assert.equal(severeAddOnPerDay([120]), 4000);
  // 60분 세 번: 2025년 0원 → 2026년 6,000원
  assert.equal(severeAddOnPerDay2025([60, 60, 60]), 0);
  assert.equal(severeAddOnPerDay([60, 60, 60]), 6000);
  // 예시 2(1등급 240분 30일): 2025년 3,000 × 30 = 90,000원, 2026년 6,000 × 30 = 180,000원
  assert.equal(severeAddOnPerDay2025([240]) * 30, 90000);
  assert.equal(severeAddOnPerDay([240]) * 30, 180000);
});

test('종일 방문요양 2025년 대비 인상액·인상률 (손으로 뺀 값)', () => {
  assert.deepEqual(
    ALL_DAY_RAISE_ROWS.map((r) => [r.basis, r.won2025, r.won2026]),
    [
      ['제36조의3제2항제1호', 95960, 98860],
      ['제36조의3제2항제2호', 76510, 78820],
    ]
  );
  // 98,860 − 95,960 = 2,900 · 78,820 − 76,510 = 2,310
  assert.deepEqual(
    ALL_DAY_RAISE_ROWS.map((r) => r.won2026 - r.won2025),
    [2900, 2310]
  );
  // 2,900 / 95,960 = 3.0221% → 3.02 · 2,310 / 76,510 = 3.0192% → 3.02
  assert.equal(raisePercentOf(95960, 98860), 3.02);
  assert.equal(raisePercentOf(76510, 78820), 3.02);
});

test('가-7·가-8은 1·2등급만, 5등급·인지지원등급은 일반 방문요양 표 밖', () => {
  assert.equal(codeAllowedForGrade('가-8', '1'), true);
  assert.equal(codeAllowedForGrade('가-7', '2'), true);
  assert.equal(codeAllowedForGrade('가-8', '3'), false);
  assert.equal(codeAllowedForGrade('가-7', '4'), false);
  assert.equal(codeAllowedForGrade('가-6', '4'), true);
  assert.equal(codeAllowedForGrade('가-2', '5'), false);
  assert.equal(codeAllowedForGrade('가-2', 'cognitive'), false);
});

test('월 한도액 ÷ 1회 금액 (소수점 버림)', () => {
  // 1등급 2,512,900 ÷ 25,320 = 99.24 → 99, ÷ 43,430 = 57.86 → 57, ÷ 57,020 = 44.07 → 44, ÷ 70,080 = 35.86 → 35
  assert.equal(visitsWithinLimit('1', '가-2'), 99);
  assert.equal(visitsWithinLimit('1', '가-4'), 57);
  assert.equal(visitsWithinLimit('1', '가-6'), 44);
  assert.equal(visitsWithinLimit('1', '가-8'), 35);
  // 2등급 2,331,200 ÷ 25,320 = 92.07 → 92, ÷ 43,430 = 53.68 → 53, ÷ 57,020 = 40.88 → 40, ÷ 70,080 = 33.26 → 33
  assert.equal(visitsWithinLimit('2', '가-2'), 92);
  assert.equal(visitsWithinLimit('2', '가-4'), 53);
  assert.equal(visitsWithinLimit('2', '가-6'), 40);
  assert.equal(visitsWithinLimit('2', '가-8'), 33);
  // 3등급 1,528,200 ÷ 25,320 = 60.36 → 60, ÷ 43,430 = 35.19 → 35, ÷ 57,020 = 26.80 → 26
  assert.equal(visitsWithinLimit('3', '가-2'), 60);
  assert.equal(visitsWithinLimit('3', '가-4'), 35);
  assert.equal(visitsWithinLimit('3', '가-6'), 26);
  assert.equal(visitsWithinLimit('3', '가-8'), null);
  // 4등급 1,409,700 ÷ 25,320 = 55.68 → 55, ÷ 43,430 = 32.46 → 32, ÷ 57,020 = 24.72 → 24
  assert.equal(visitsWithinLimit('4', '가-2'), 55);
  assert.equal(visitsWithinLimit('4', '가-4'), 32);
  assert.equal(visitsWithinLimit('4', '가-6'), 24);
});

test('한 달 본인부담 — 한도 안', () => {
  // 3등급, 180분(57,020원) 22회 = 1,254,440원 ≤ 1,528,200원 → 15% = 188,166원→188,160원(10원 미만 버림), 공단 1,254,440−188,160=1,066,280원
  const m = homeCareMonth('3', '가-6', 22);
  assert.equal(m.totalFee, 1254440);
  assert.equal(m.overLimit, 0);
  assert.equal(m.copayWithinLimit, 188160);
  assert.equal(m.insurerShare, 1066280);
  assert.equal(m.totalCopay, 188160);
});

test('한 달 본인부담 — 1·2등급 240분 매일', () => {
  // 1등급, 240분(70,080원) 30회 = 2,102,400원 ≤ 2,512,900원 → 15% = 315,360원
  const m = homeCareMonth('1', '가-8', 30);
  assert.equal(m.totalFee, 2102400);
  assert.equal(m.copayWithinLimit, 315360);
  // 31일 매일이어도 70,080 × 31 = 2,172,480원으로 2등급 한도 2,331,200원 안
  assert.equal(homeCareMonth('2', '가-8', 31).overLimit, 0);
  assert.equal(homeCareMonth('2', '가-8', 31).totalFee, 2172480);
});

test('한 달 본인부담 — 한도 초과', () => {
  // 4등급, 180분 26회 = 1,482,520원 > 1,409,700원 → 초과 72,820원, 한도 안 15% = 211,455원→211,450원(10원 미만 버림), 합 284,270원
  const m = homeCareMonth('4', '가-6', 26);
  assert.equal(m.totalFee, 1482520);
  assert.equal(m.coveredFee, 1409700);
  assert.equal(m.overLimit, 72820);
  assert.equal(m.copayWithinLimit, 211450);
  assert.equal(m.totalCopay, 284270);
});

test('homeCareFee — 없는 분류는 오류', () => {
  assert.equal(homeCareFee('가-5'), 50640);
  // @ts-expect-error 일부러 잘못된 분류번호
  assert.throws(() => homeCareFee('가-9'), RangeError);
});

test('원거리교통비용 — 제21조 표 일곱 칸', () => {
  assert.deepEqual(
    REMOTE_TRAVEL_FEES.map((r) => [r.code, r.fromKm, r.toKm, r.won]),
    [
      ['거-1', 5, 10, 3400],
      ['거-2', 10, 15, 5100],
      ['거-3', 15, 20, 6800],
      ['거-4', 20, 25, 8500],
      ['거-5', 25, 30, 10200],
      ['거-6', 30, 35, 11900],
      ['거-7', 35, null, 13600],
    ]
  );
  assert.equal(REMOTE_TRAVEL_ISLAND_DAILY, 15000);
});

test('원거리교통비용 — 거리 경계(이상·미만)', () => {
  // 5km 미만은 표에 칸이 없다
  assert.equal(remoteTravelRow(4.9), null);
  assert.equal(remoteTravelRow(5)?.won, 3400);
  assert.equal(remoteTravelRow(9.9)?.won, 3400);
  assert.equal(remoteTravelRow(10)?.won, 5100);
  assert.equal(remoteTravelRow(19.9)?.code, '거-3');
  assert.equal(remoteTravelRow(20)?.code, '거-4');
  assert.equal(remoteTravelRow(34.9)?.won, 11900);
  assert.equal(remoteTravelRow(35)?.won, 13600);
  assert.equal(remoteTravelRow(80)?.won, 13600);
});

test('별표 1 육지지역 점수 — 손으로 매긴 값', () => {
  assert.equal(REMOTE_TRAVEL_MIN_SCORE, 7);
  // 대중교통 이용지점 3.5km(3점) + 하루 5회(3점) + 기관 12km(3점) = 9점 → 대상, 12km = 거-2 5,100원, 22회 = 112,200원
  assert.deepEqual(landRemoteScore({ transitKm: 3.5, transitRunsPerDay: 5, agencyKm: 12 }), { points: [3, 3, 3], total: 9 });
  assert.equal(remoteTravelRow(12)!.won * 22, 112200);
  // 1km(1점) + 10회(1점) + 12km(3점) = 5점 → 7점 미만
  assert.deepEqual(landRemoteScore({ transitKm: 1, transitRunsPerDay: 10, agencyKm: 12 }), { points: [1, 1, 3], total: 5 });
  // 경계: 2km → 2점, 8회 → 1점, 5km → 2점 / 5km → 5점, 1회 → 5점, 20km → 5점
  assert.deepEqual(landRemoteScore({ transitKm: 2, transitRunsPerDay: 8, agencyKm: 5 }).points, [2, 1, 2]);
  assert.deepEqual(landRemoteScore({ transitKm: 5, transitRunsPerDay: 1, agencyKm: 20 }), { points: [5, 5, 5], total: 15 });
  assert.deepEqual(landRemoteScore({ transitKm: 4, transitRunsPerDay: 2, agencyKm: 15 }).points, [4, 4, 4]);
  // 비고의 가산 구간은 셈하지 않는다
  assert.throws(() => landRemoteScore({ transitKm: 6, transitRunsPerDay: 1, agencyKm: 12 }), RangeError);
  assert.throws(() => landRemoteScore({ transitKm: 1, transitRunsPerDay: 1, agencyKm: 25 }), RangeError);
});

test('별표 1 기준요소 글자 — 육지 3개·섬 4개', () => {
  assert.deepEqual(
    REMOTE_SCORE_LAND.map((r) => r.points),
    [
      ['2km 미만', '2km 이상 3km 미만', '3km 이상 4km 미만', '4km 이상 5km 미만', '5km 이상'],
      ['8회 이상', '6회 이상 8회 미만', '4회 이상 6회 미만', '2회 이상 4회 미만', '1회 이하'],
      ['5km 미만', '5km 이상 10km 미만', '10km 이상 15km 미만', '15km 이상 20km 미만', '20km 이상'],
    ]
  );
  assert.deepEqual(
    REMOTE_SCORE_ISLAND.map((r) => r.points),
    [
      ['1시간 미만', '1시간 이상 2시간 미만', '2시간 이상 3시간 미만', '3시간 이상 4시간 미만', '4시간 이상'],
      ['2km 미만', '2km 이상 3km 미만', '3km 이상 4km 미만', '4km 이상 5km 미만', '5km 이상'],
      ['10회 이상', '6회 이상 9회 이하', '3회 이상 6회 미만', '1회 이상 3회 미만', '1회 미만'],
      ['6km 미만', '6km 이상 11km 미만', '11km 이상 16km 미만', '16km 이상 21km 미만', '21km 이상'],
    ]
  );
});
