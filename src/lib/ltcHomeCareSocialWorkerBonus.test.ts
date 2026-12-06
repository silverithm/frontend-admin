/**
 * 방문요양 사회복지사 등 배치 가산 — `node --test src/lib/ltcHomeCareSocialWorkerBonus.test.ts`
 *
 * 기대값은 원문 규칙을 손으로 적용한 값이다(코드에서 베끼지 않는다).
 * - 고시 제58조제1항제3호: 의무 사회복지사 1.8점, 팀장급 요양보호사·간호(조무)사 1점, 사회복지사 1.2점,
 *   가산인정 인원수 2명 이상이면 0.2점 추가 / 제4호: 서비스유형점수 1.8점 / 제2호: 기준금액 = 급여비용 합의 85%
 * - 제56조제1항 계산식(그림 169768541): 가산금액 = 기준금액 × [가산점수의 합/입소자수] × 서비스유형점수
 * - 제58조제2항: 모든 가정 100%, 수급자수의 90% 이상 80%, 80% 이상 50%
 * - 제52조제2항: 10원 미만 반올림
 *
 * 손 계산
 * - 20명·2,400만 원·1.8점·100%: 24,000,000 × 0.85 = 20,400,000 → × 1.8/20 = 1,836,000 → × 1.8 = 3,304,800원
 * - 같은 기관 18가정 방문(90%) → 가산점수 80% = 1.44점: 20,400,000 × 1.44/20 = 1,468,800 → × 1.8 = 2,643,840원
 * - 16가정 방문(80%) → 50% = 0.9점: 20,400,000 × 0.9/20 = 918,000 → × 1.8 = 1,652,400원
 * - 40명·4,800만 원·의무 사회복지사 + 팀장급 요양보호사(1.8 + 1.0 + 0.2 = 3.0점)·100%:
 *   48,000,000 × 0.85 = 40,800,000 → × 3.0/40 = 3,060,000 → × 1.8 = 5,508,000원
 * - 평균 급여비용 1,000,000원이면 1,000,000 × 0.85 × 1.8 × 1.8 = 2,754,000원
 * - 23명·1,999,999원·1.8점: 1,999,999 × 0.85 = 1,699,999.15 → × 1.8/23 = 133,043.41… → × 1.8 = 239,478.14… → 239,480원
 */
import test from 'node:test';
import assert from 'node:assert/strict';

import {
  BASE_AMOUNT_PERCENT,
  MIN_RECIPIENTS,
  POINTS_PER_PERSON,
  SERVICE_TYPE_POINTS,
  amountByAverageCost,
  minVisits,
  pointsSum,
  swBonusAmountWon,
  visitRatePercent,
  visitThresholdRows,
} from './ltcHomeCareSocialWorkerBonus.ts';

test('제58조제1항 — 직종별 점수·서비스유형점수·기준금액 비율·수급자 하한', () => {
  assert.equal(POINTS_PER_PERSON.mandatorySocialWorker, 18);
  assert.equal(POINTS_PER_PERSON.socialWorker, 12);
  assert.equal(POINTS_PER_PERSON.teamLeaderCaregiver, 10);
  assert.equal(POINTS_PER_PERSON.nurse, 10);
  assert.equal(SERVICE_TYPE_POINTS, 18);
  assert.equal(BASE_AMOUNT_PERCENT, 85);
  assert.equal(MIN_RECIPIENTS, 15);
});

test('제58조제1항제3호 — 1명이면 그 사람 점수, 2명 이상이면 0.2점 한 번 더', () => {
  assert.equal(pointsSum(['mandatorySocialWorker']), 18);
  assert.equal(pointsSum(['teamLeaderCaregiver']), 10);
  assert.equal(pointsSum(['mandatorySocialWorker', 'teamLeaderCaregiver']), 30);
  assert.equal(pointsSum(['mandatorySocialWorker', 'nurse', 'socialWorker']), 42); // 1.8 + 1.0 + 1.2 + 0.2
});

test('제58조제2항 — 방문 비율별 산정 비율', () => {
  assert.equal(visitRatePercent(20, 20), 100);
  assert.equal(visitRatePercent(19, 20), 80);
  assert.equal(visitRatePercent(18, 20), 80); // 90% 정확히
  assert.equal(visitRatePercent(17, 20), 50); // 85%
  assert.equal(visitRatePercent(16, 20), 50); // 80% 정확히
  assert.equal(visitRatePercent(15, 20), null); // 75% — 제2항에 비율 없음
  assert.equal(visitRatePercent(13, 15), 50); // 86.7%
  assert.equal(visitRatePercent(14, 15), 80); // 93.3%
  assert.equal(visitRatePercent(11, 15), null); // 73.3%
  assert.throws(() => visitRatePercent(21, 20), RangeError);
});

test('최소 방문 수 — 90%·80%를 넘는 가장 작은 정수(가정 1곳 = 수급자 1명)', () => {
  assert.equal(minVisits(15, 90), 14); // 13.5
  assert.equal(minVisits(15, 80), 12);
  assert.equal(minVisits(20, 90), 18);
  assert.equal(minVisits(25, 90), 23); // 22.5
  assert.equal(minVisits(25, 80), 20);
  assert.equal(minVisits(29, 90), 27); // 26.1
  assert.equal(minVisits(29, 80), 24); // 23.2
  assert.deepEqual(visitThresholdRows([17, 22]), [
    { recipients: 17, for80: 16, for50: 14 }, // 15.3 → 16, 13.6 → 14
    { recipients: 22, for80: 20, for50: 18 }, // 19.8 → 20, 17.6 → 18
  ]);
});

test('가산금액 — 손 계산 예시', () => {
  assert.equal(swBonusAmountWon(24_000_000, 18, 20, 100), 3_304_800);
  assert.equal(swBonusAmountWon(24_000_000, 18, 20, 80), 2_643_840);
  assert.equal(swBonusAmountWon(24_000_000, 18, 20, 50), 1_652_400);
  assert.equal(swBonusAmountWon(48_000_000, 30, 40, 100), 5_508_000);
  assert.equal(swBonusAmountWon(1_999_999, 18, 23, 100), 239_480); // 239,478.14… → 10원 미만 반올림
});

test('평균 급여비용으로 본 가산금액 — 평균 × 2.754', () => {
  assert.equal(amountByAverageCost(600_000), 1_652_400);
  assert.equal(amountByAverageCost(1_000_000), 2_754_000);
  assert.equal(amountByAverageCost(1_200_000), 3_304_800);
  assert.equal(amountByAverageCost(1_400_000), 3_855_600);
});
