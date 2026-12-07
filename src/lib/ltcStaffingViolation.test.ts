/**
 * 인력배치기준 위반 감액 계산 — `node --test src/lib/ltcStaffingViolation.test.ts`
 *
 * 기대값은 원문 규칙을 손으로 적용한 값이다(코드에서 베끼지 않는다).
 * - 고시 제66조제1항 식(그림): 감액 = (해당 감산 기준금액) × (직종별 감산점수의 합/입소자 수) × 감산유형점수,
 *   제1호 감산 기준금액 = 수급자별 급여비용의 100%.
 * - 제3호 표(그림): 결원 0.1~0.2명 0.3점, 0.3~0.5명 1점, 1명 3점. 1명 초과는 결원수별 감산점수 합산.
 *   ※ 직종별 결원수 = 배치의무인원수 − 근무인원수.
 * - 제4호 표(그림): 주야간보호 10명 미만 1.2·10명 이상 50명 미만 1.5·50명 이상 2, 단기보호 1.5, 공동생활가정 1,
 *   노인요양시설 30명 미만 1·30~50명 1.2·50~70명 1.4·70명 이상 1.6.
 * - 제3항: 2개월 이상 연속 위반 — 입소자 30명 미만 1.2배, 30명 이상 1.5배, 소수점 둘째자리 이하 절사.
 * - 제51조제1항·제3항제2호: 월 기준 근무시간 이상 1명, 미달자 근무시간 합 ÷ 월 기준 근무시간은 소수점 둘째자리 버리고
 *   첫째자리가 4 이하면 첫째자리도 버림.
 * - 제52조제2항: 10원 미만 반올림.
 */
import test from 'node:test';
import assert from 'node:assert/strict';

import {
  PENALTY_JOB_TYPES,
  SHORTFALL_SCORE_ROWS,
  TYPE_SCORE_ROWS,
  consecutiveMultiplierTenths,
  consecutiveScoreTenths,
  penaltyHeadcountTenths,
  reductionPercentLabel,
  reductionWon,
  shortfallScoreTenths,
  shortfallTenths,
  typeScoreTenthsFor,
} from './ltcStaffingViolation.ts';

test('제66조①2 — 9개 직종, 사무원은 없다', () => {
  assert.equal(PENALTY_JOB_TYPES.length, 9);
  assert.ok(!PENALTY_JOB_TYPES.includes('사무원'));
  assert.deepEqual(
    [PENALTY_JOB_TYPES[0], PENALTY_JOB_TYPES[1], PENALTY_JOB_TYPES[8]],
    ['시설장', '요양보호사', '보조원(운전사)'],
  );
});

test('제66조①3 표 — 0.3점·1점·3점', () => {
  assert.deepEqual(
    SHORTFALL_SCORE_ROWS.map((r) => [r.label, r.scoreTenths]),
    [
      ['0.1명 ~ 0.2명', 3],
      ['0.3명 ~ 0.5명', 10],
      ['1명', 30],
    ],
  );
});

test('제66조①4 표 — 아홉 행', () => {
  assert.deepEqual(
    TYPE_SCORE_ROWS.map((r) => [r.kindLabel, r.sizeLabel, r.typeScoreTenths]),
    [
      ['주·야간보호', '10명 미만', 12],
      ['주·야간보호', '10명 이상 50명 미만', 15],
      ['주·야간보호', '50명 이상', 20],
      ['단기보호', null, 15],
      ['노인요양공동생활가정', null, 10],
      ['노인요양시설', '30명 미만', 10],
      ['노인요양시설', '30명 이상 50명 미만', 12],
      ['노인요양시설', '50명 이상 70명 미만', 14],
      ['노인요양시설', '70명 이상', 16],
    ],
  );
});

test('감산유형점수 — 경계(이상·미만)', () => {
  assert.equal(typeScoreTenthsFor('daycare', 9), 12);
  assert.equal(typeScoreTenthsFor('daycare', 10), 15);
  assert.equal(typeScoreTenthsFor('daycare', 49), 15);
  assert.equal(typeScoreTenthsFor('daycare', 50), 20);
  assert.equal(typeScoreTenthsFor('shortTerm', 30), 15);
  assert.equal(typeScoreTenthsFor('groupHome', 9), 10);
  assert.equal(typeScoreTenthsFor('nursingHome', 29), 10);
  assert.equal(typeScoreTenthsFor('nursingHome', 30), 12);
  assert.equal(typeScoreTenthsFor('nursingHome', 49), 12);
  assert.equal(typeScoreTenthsFor('nursingHome', 50), 14);
  assert.equal(typeScoreTenthsFor('nursingHome', 69), 14);
  assert.equal(typeScoreTenthsFor('nursingHome', 70), 16);
});

test('감액용 근무인원 — 월 기준 160시간', () => {
  // 전일 3명 → 3.0명
  assert.equal(penaltyHeadcountTenths([160, 160, 160], 160), 30);
  // 단시간 60+60 = 120시간 → 0.75 → 둘째 자리 버림 0.7 → 첫째 자리 7(5 이상)이라 남김 → 3.7명
  assert.equal(penaltyHeadcountTenths([160, 160, 160, 60, 60], 160), 37);
  // 단시간 40+30 = 70시간 → 0.4375 → 0.4 → 첫째 자리 4(4 이하)라 버림 → 3.0명
  assert.equal(penaltyHeadcountTenths([160, 160, 160, 40, 30], 160), 30);
  // 단시간 80시간 → 0.5 → 3.5명
  assert.equal(penaltyHeadcountTenths([160, 160, 160, 80], 160), 35);
  // 단시간 79.5시간 → 0.496875 → 0.4 → 버림 → 3.0명
  assert.equal(penaltyHeadcountTenths([160, 160, 160, 79.5], 160), 30);
});

test('감액용 근무인원 — 기준 이상 일한 사람은 1명(초과 시간은 다른 사람 몫이 되지 않는다)', () => {
  assert.equal(penaltyHeadcountTenths([176, 200], 176), 20);
  // 87.5 + 87.5 = 175시간 ÷ 176 = 0.994… → 0.9명
  assert.equal(penaltyHeadcountTenths([87.5, 87.5], 176), 9);
});

test('결원 = 배치의무인원수 − 근무인원수', () => {
  assert.equal(shortfallTenths(4, 37), 3);
  assert.equal(shortfallTenths(4, 30), 10);
  assert.equal(shortfallTenths(4, 45), 0); // 채웠으면 0
});

test('감산점수 — 결원별', () => {
  assert.equal(shortfallScoreTenths(0), 0);
  assert.equal(shortfallScoreTenths(1), 3); // 0.1명 0.3점
  assert.equal(shortfallScoreTenths(2), 3); // 0.2명 0.3점
  assert.equal(shortfallScoreTenths(3), 10); // 0.3명 1점
  assert.equal(shortfallScoreTenths(5), 10); // 0.5명 1점
  assert.equal(shortfallScoreTenths(10), 30); // 1명 3점
  assert.equal(shortfallScoreTenths(12), 33); // 1.2명 = 3 + 0.3
  assert.equal(shortfallScoreTenths(15), 40); // 1.5명 = 3 + 1
  assert.equal(shortfallScoreTenths(20), 60); // 2명 = 3 + 3
  assert.throws(() => shortfallScoreTenths(6)); // 0.6명은 표에 없다
});

test('연속 위반 배수 — 30명 미만 1.2배, 30명 이상 1.5배, 둘째 자리 이하 절사', () => {
  assert.equal(consecutiveMultiplierTenths(29), 12);
  assert.equal(consecutiveMultiplierTenths(30), 15);
  assert.equal(consecutiveScoreTenths(30, 25), 36); // 3 × 1.2 = 3.6
  assert.equal(consecutiveScoreTenths(30, 30), 45); // 3 × 1.5 = 4.5
  assert.equal(consecutiveScoreTenths(3, 25), 3); // 0.3 × 1.2 = 0.36 → 0.3
  assert.equal(consecutiveScoreTenths(3, 40), 4); // 0.3 × 1.5 = 0.45 → 0.4
  assert.equal(consecutiveScoreTenths(10, 40), 15); // 1 × 1.5 = 1.5
  assert.equal(consecutiveScoreTenths(63, 60), 94); // 6.3 × 1.5 = 9.45 → 9.4
});

test('감액률 — 점수 합 × 유형점수 ÷ 입소자 수', () => {
  assert.equal(reductionPercentLabel(30, 15, 25), '18%'); // 3 × 1.5 ÷ 25 = 0.18
  assert.equal(reductionPercentLabel(10, 15, 25), '6%'); // 1 × 1.5 ÷ 25 = 0.06
  assert.equal(reductionPercentLabel(36, 15, 25), '21.6%'); // 3.6 × 1.5 ÷ 25 = 0.216
  assert.equal(reductionPercentLabel(63, 14, 60), '14.7%'); // 6.3 × 1.4 ÷ 60 = 0.147
  assert.equal(reductionPercentLabel(30, 12, 49), '7.35%'); // 3.6 ÷ 49 = 0.07346…
  assert.equal(reductionPercentLabel(30, 10, 29), '10.34%'); // 3 ÷ 29 = 0.10344…
  assert.equal(reductionPercentLabel(30, 16, 70), '6.86%'); // 4.8 ÷ 70 = 0.06857…
});

test('감액 금액 — 10원 미만 반올림', () => {
  assert.equal(reductionWon(30_000_000, 30, 15, 25), 5_400_000);
  assert.equal(reductionWon(30_000_000, 10, 15, 25), 1_800_000);
  assert.equal(reductionWon(30_000_000, 36, 15, 25), 6_480_000);
  assert.equal(reductionWon(150_000_000, 63, 14, 60), 22_050_000);
  // 간호(조무)사 결원 1명 3점 + 조리원 결원 0.2명 0.3점 = 3.3점, 노인요양시설 60명 1.4점 → 4.62 ÷ 60 = 0.077
  assert.equal(shortfallScoreTenths(10) + shortfallScoreTenths(2), 33);
  assert.equal(reductionPercentLabel(33, 14, 60), '7.7%');
  assert.equal(reductionWon(150_000_000, 33, 14, 60), 11_550_000);
  // 공동생활가정 9명 결원 1명: 3 × 1 ÷ 9 = 0.3333…
  assert.equal(reductionPercentLabel(30, 10, 9), '33.33%');
  assert.equal(reductionWon(1_234_567, 30, 15, 25), 222_220); // 222,222.06 → 222,220
  assert.equal(reductionWon(1_234_600, 30, 15, 25), 222_230); // 222,228 → 222,230
});
