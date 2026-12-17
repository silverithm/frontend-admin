/**
 * 본인부담금 끝수(10원 미만) 처리 — /ltc 수가표와 본인부담금 계산기가 함께 쓰는 원장.
 *
 * 원문(2026-12-17에 국가법령정보센터 본문과 별첨 1의 PDF·HWPX를 받아 글자로 읽음):
 * - 「장기요양급여비용 청구 및 심사·지급업무 처리기준」(보건복지부고시 제2026-113호, 2026.5.14. 시행)
 *   · 제14조(끝수계산): 청구서와 청구명세서에 기재하는 금액 중 "장기요양급여비용 총액, 본인부담금 및 청구액에 10원 미만의 끝수가
 *     있을 때에는 그 끝수는 계산하지 아니하고". 단서 — 가산·감액으로 산출된 유형별 금액의 합산금액 등은 반올림.
 *   · 별첨 1 '서' 3): "본인부담금은 산정총액에 본인부담률을 곱한 금액에서 10원 미만을 절사한 금액을 기재하며, 청구액은
 *     장기요양급여비용 총액에서 본인부담금을 공제한 금액을 기재한다."
 *   · 제6조제2호: '청구명세서'에 방문간호지시서 발급비용 청구명세서도 들어간다(2026.5.14. 시행판부터. 이전 판 제2025-66호에는 없다).
 *   · 제10조제2항·제3항: 방문요양·방문목욕·방문간호·주·야간보호·주·야간보호 내 치매전담실·단기보호 등을 각각 구분해 청구.
 *   · 제11조제1항: 동일 수급자에 대한 청구명세서는 월별로 통합하여 작성. 제2항: 등급·본인부담률 등이 바뀌면 구분해 작성.
 *   · 이전 판 제2025-66호(2026.5.13.까지 시행)의 제14조와 별첨 1의 위 문장도 글자가 같다 — 2026년 내내 같은 규칙이다.
 * - 근거 법령: 노인장기요양보험법 제64조(단수처리 준용) → 국민건강보험법 제107조 → 국고금관리법 제47조제1항(10원 미만 끝수).
 *
 * 그래서 끝수는 하루치·1회치가 아니라 급여종류별 한 달 명세서 금액에서 한 번 버린다. 1일·1회 본인부담은 버리기 전 계산값이다.
 * 금액은 정수로만 셈한다(0.15를 곱하면 부동소수 오차가 난다).
 */

import { calcDaycareCopay, type DaycareCopayInput, type DaycareCopayResult } from './ltc2026.ts';

/** 처리기준 원문을 받아 읽은 날. */
export const CLAIM_RULE_VERIFIED_AT = '2026-12-17';

export const CLAIM_RULE_SOURCE = {
  name: '장기요양급여비용 청구 및 심사·지급업무 처리기준 (보건복지부고시 제2026-113호, 2026.5.14. 시행) 제6조·제10조·제11조·제14조(끝수계산), 별첨 1 청구서·청구명세서 작성요령',
  url: 'https://www.law.go.kr/행정규칙/장기요양급여비용청구및심사ㆍ지급업무처리기준',
} as const;

function scaledCopay(fee: number, percent: number): number {
  if (!Number.isInteger(fee) || fee < 0) throw new RangeError(`급여비용은 0 이상의 정수여야 한다: ${fee}`);
  if (!Number.isInteger(percent) || percent < 0 || percent > 100) throw new RangeError(`본인부담률은 0~100의 정수여야 한다: ${percent}`);
  return fee * percent;
}

/** 급여비용 × 본인부담률(원). 10원 미만을 버리기 전 계산값이라 소수가 남을 수 있다. */
export function rawCopay(fee: number, percent: number): number {
  return scaledCopay(fee, percent) / 100;
}

/** 청구명세서의 본인부담금(원) — 급여비용 × 본인부담률에서 10원 미만을 버린다. */
export function claimCopay(fee: number, percent: number): number {
  const scaled = scaledCopay(fee, percent);
  return (scaled - (scaled % 1000)) / 100;
}

/**
 * 주·야간보호 한 달 본인부담금 — 한도 안 본인부담금에서 10원 미만을 버린 값.
 * calcDaycareCopay는 제품 화면(본인부담금 청구)도 쓰므로 고치지 않고, 기준표 쪽에서만 이 함수를 쓴다.
 * 한도 초과분은 그대로 더한다 — 월 한도액 추가 산정(고시 제13조제7항·제8항)은 비율만 있고 끝수 규정이 없다.
 * 표의 금액과 한도는 10원 단위라, 초과분에 10원 미만이 생기는 경우는 인지지원등급이 치매전담실에서 30% 추가 산정을 받을 때뿐이다.
 */
export function claimDaycareCopay(input: DaycareCopayInput): DaycareCopayResult | null {
  const result = calcDaycareCopay(input);
  if (result === null) return null;
  const copayWithinLimit = claimCopay(result.coveredFee, result.copayPercent);
  return {
    ...result,
    copayWithinLimit,
    insurerShare: result.coveredFee - copayWithinLimit,
    totalCopay: copayWithinLimit + result.overLimit,
  };
}
