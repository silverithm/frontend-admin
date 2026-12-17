/**
 * 본인부담금 10원 미만 절사 테스트 — `node --test src/lib/ltcCopayRounding.test.ts`
 *
 * 기대값은 코드에서 베끼지 않고 원문 문장을 손으로 적용한 값이다.
 * 「장기요양급여비용 청구 및 심사·지급업무 처리기준」(보건복지부고시 제2026-113호) 별첨 1 '서' 3):
 *   "본인부담금은 산정총액에 본인부담률을 곱한 금액에서 10원 미만을 절사한 금액을 기재하며, 청구액은 장기요양급여비용 총액에서
 *    본인부담금을 공제한 금액을 기재한다."
 * 제14조: "전액이 10원 미만일 때에도 그 전액은 계산하지 아니한다."
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { calcDaycareCopay, dailyFee } from './ltc2026.ts';
import { claimCopay, claimDaycareCopay, rawCopay } from './ltcCopayRounding.ts';

test('10원 미만은 올리거나 반올림하지 않고 버린다', () => {
  // 1,160,200×9%=104,418 → 104,410 / ×6%=69,612 → 69,610 / ×15%=174,030 그대로
  assert.equal(claimCopay(1160200, 9), 104410);
  assert.equal(claimCopay(1160200, 6), 69610);
  assert.equal(claimCopay(1160200, 15), 174030);
  // 570,150×15%=85,522.5 → 85,520 (소수가 있어도 한 번에 버린다)
  assert.equal(rawCopay(570150, 15), 85522.5);
  assert.equal(claimCopay(570150, 15), 85520);
  // 555,120×15%=83,268 → 83,260 (반올림이면 83,270)
  assert.equal(claimCopay(555120, 15), 83260);
});

test('전액이 10원 미만이면 0원, 본인부담률 0%도 0원', () => {
  assert.equal(claimCopay(60, 15), 0); // 9원
  assert.equal(claimCopay(1160200, 0), 0);
  assert.equal(claimCopay(0, 15), 0);
});

test('하루치를 먼저 버려 더한 값과 한 달 금액에서 한 번 버린 값은 다르다', () => {
  // 93,070×20%=18,614 → 하루치를 버리면 18,610×31=576,910, 한 달 2,885,170×20%=577,034 → 577,030
  assert.equal(claimCopay(93070, 20) * 31, 576910);
  assert.equal(claimCopay(93070 * 31, 20), 577030);
});

test('주·야간보호 — 한도 안 본인부담금만 버리고 초과분은 그대로 더한다', () => {
  // 인지지원등급 8~10시간 20일: 56,360×20=1,127,200, 한도 676,320 → 초과 450,880
  // 676,320×15%=101,448 → 101,440, 공단 676,320−101,440=574,880, 합 552,320
  const r = claimDaycareCopay({ grade: 'cognitive', unit: 'general', band: 'h8to10', days: 20, copayClass: 'standard' });
  assert.ok(r);
  assert.equal(r.overLimit, 450880);
  assert.equal(r.copayWithinLimit, 101440);
  assert.equal(r.insurerShare, 574880);
  assert.equal(r.totalCopay, 552320);
});

test('주·야간보호 감경 9%·6% — 4등급 8~10시간 20일', () => {
  const base = { grade: '4', unit: 'general', band: 'h8to10', days: 20 } as const;
  assert.equal(claimDaycareCopay({ ...base, copayClass: 'reduced40' })?.totalCopay, 104410);
  assert.equal(claimDaycareCopay({ ...base, copayClass: 'reduced60' })?.totalCopay, 69610);
  assert.equal(claimDaycareCopay({ ...base, copayClass: 'medicalAid' })?.totalCopay, 0);
  assert.equal(claimDaycareCopay({ ...base, copayClass: 'standard' })?.totalCopay, 174030);
});

test('본인부담금을 뺀 나머지는 calcDaycareCopay와 같고, 없는 칸은 null', () => {
  const input = { grade: '3', unit: 'general', band: 'h8to10', days: 23, copayClass: 'reduced40' } as const;
  const a = calcDaycareCopay(input);
  const b = claimDaycareCopay(input);
  assert.ok(a && b);
  assert.deepEqual({ ...b, copayWithinLimit: 0, insurerShare: 0, totalCopay: 0 }, { ...a, copayWithinLimit: 0, insurerShare: 0, totalCopay: 0 });
  assert.equal(b.copayWithinLimit + b.insurerShare, b.coveredFee);
  assert.equal(claimDaycareCopay({ grade: '1', unit: 'dementia', band: 'h8to10', days: 20, copayClass: 'standard' }), null);
});

test('한도 초과분에 1원 단위가 생기는 경우 — 인지지원등급 치매전담실 30% 추가 산정', () => {
  // 676,320×130%=879,216. 초과분 = 1일 금액×20 − 879,216 → 끝자리 4
  const fee = dailyFee('cognitive', 'dementia', 'h8to10') as number;
  const r = claimDaycareCopay({ grade: 'cognitive', unit: 'dementia', band: 'h8to10', days: 20, copayClass: 'standard' });
  assert.ok(r);
  assert.equal(r.appliedLimit, 879216);
  assert.equal(r.overLimit, fee * 20 - 879216);
  assert.equal(r.overLimit % 10, 4);
  // 879,216×15%=131,882.4 → 131,880
  assert.equal(r.copayWithinLimit, 131880);
});

test('음수·소수 급여비용, 정수가 아닌 본인부담률은 오류', () => {
  assert.throws(() => claimCopay(-10, 15), RangeError);
  assert.throws(() => claimCopay(100.5, 15), RangeError);
  assert.throws(() => claimCopay(1000, 7.5), RangeError);
});
