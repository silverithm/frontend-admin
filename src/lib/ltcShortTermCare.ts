/**
 * 2026년 단기보호 급여비용(수가) — /ltc/short-term-care-fee-2026 페이지의 원장.
 *
 * 금액 하나가 틀리면 이용 상담·청구를 잘못 안내하게 된다. 값을 고칠 때는 반드시 아래 원문을 다시 열어 대조한다.
 * - 「장기요양급여 제공기준 및 급여비용 산정방법 등에 관한 고시」(보건복지부고시 제2026-189호, 2026.10.1. 시행)
 *   제37조제1항 표(그림 flSeq=169768533) — 국가법령정보센터 본문에 그림(GIF)으로만 실려 있다.
 *   2026-11-30에 그림을 내려받아 3배·6배 확대해 칸마다 읽고, 국민건강보험공단 건강Law에 올라 있는 고시 전문 PDF
 *   (dl/2026-11-18/nhis-pdf — 부칙이 "2026년 10월 1일부터 시행"이라 제2026-189호 전문이다. 11/18~11/28 기록의
 *   '제2025-247호 개정전문'은 잘못 붙인 이름)의 같은 표(글자)와 5칸 모두 일치함을 확인했다.
 *   2026년 1월 1일 시행분은 국가법령정보센터 연혁 제2025-247호판(admRulSeq=2100000271110)의 제37조 그림(161513949)·
 *   제13조 그림(161513939)을 따로 내려받아 읽었다 — 금액이 현행과 같고, 두 판의 제13조·제32조·제36조~제38조의2·
 *   제52조·제55조 글자도 공백을 빼면 같다. 제2026-189호 개정이유(제4조·제11조의8·별표 2·제22조)에도 제37조가 없다.
 * - 재가급여 월 한도액: 같은 고시 제13조제1항 표(그림 169768521) — 2026-11-30에 다시 읽어 공단 PDF 글자와 6칸 일치,
 *   ltc2026.ts의 MONTHLY_LIMIT_2026과 같다. 한도에서 빠지는 비용은 제13조제2항제5호(제36조제3항 단서의 연장분, 제36조의3).
 * - 이용 기간: 노인장기요양보험법 시행규칙 제11조(월 9일, 2017.12.31. 이전 지정 기관 등은 월 15일), 고시 제36조제3항.
 * - 산정 규칙: 고시 제38조(일 단위·입퇴소 당일 12시간·동일부지·병설·91일 이후 감산), 제36조의2·제36조의3(가족휴가제, 인지지원등급 마-5),
 *   제38조의2와 부칙 <제2023-289호> 제2조(한시적 지원금), 제2조제3항(인지지원등급).
 * - 본인부담률: 노인장기요양보험법 시행령 제15조의8제1호(재가급여 100분의 15), 법 제23조제1항제1호마목(단기보호는 재가급여), 법 제40조.
 * - 비급여대상: 시행규칙 제14조제1항, 게시 의무 제15조.
 * 2026-12-12: 2025년 금액(SHORT_TERM_FEES_2025)과 인상액 비교 행, 2025년 가족휴가제 일수를 더했다 — 근거는 그 상수 주석.
 *
 * 급여비용은 원 단위 정수다(표 금액이 모두 10원 단위, 50%를 곱해도 5원 단위).
 * 본인부담 15%는 3등급(63,350원)처럼 0.5원이 생기는 금액이 있다. 2026-12-17: 처리기준 제14조·별첨 1을 찾아, 한 달 명세서
 * 금액(shortTermStay)은 10원 미만을 버리고(ltcCopayRounding.ts) 하루치(copayExact)는 버리기 전 계산값으로 둔다.
 * copayExact는 0.5원 단위가 아닌 값이 나오면(계산 실수) 멈춘다.
 * 제38조제5항 감산(5%·15%)은 감산한 금액의 단수 처리 조문을 확인하지 않아 금액을 계산하지 않는다.
 */

import { MONTHLY_LIMIT_2026 } from './ltc2026.ts';
import { CLAIM_RULE_SOURCE, claimCopay } from './ltcCopayRounding.ts';

/** 원문을 마지막으로 대조한 날. 페이지의 "원문 대조"와 구조화 데이터 dateModified로 쓴다. */
export const SHORT_TERM_VERIFIED_AT = '2026-11-30';

export type ShortTermGrade = '1' | '2' | '3' | '4' | '5';

export type ShortTermFeeCode = '마-1' | '마-2' | '마-3' | '마-4' | '마-5';

export interface ShortTermFeeRow {
  code: ShortTermFeeCode;
  grade: ShortTermGrade;
  /** 1일당 급여비용(원) */
  fee: number;
}

/** 고시 제37조제1항 표 — 원문 순서 그대로. 인지지원등급 행은 표에 없다(가족휴가제 이용 시 마-5, 제36조의3제1항). */
export const SHORT_TERM_FEES_2026: ReadonlyArray<ShortTermFeeRow> = [
  { code: '마-1', grade: '1', fee: 74060 },
  { code: '마-2', grade: '2', fee: 68580 },
  { code: '마-3', grade: '3', fee: 63350 },
  { code: '마-4', grade: '4', fee: 61680 },
  { code: '마-5', grade: '5', fee: 60000 },
];

/**
 * 2025년 1일당 급여비용(원) — 2025년에 시행된 같은 고시 제37조제1항 표. 2025년 대비 인상액 비교용.
 * - 2025.1.1. 시행 보건복지부고시 제2024-295호가 "제37조제1항 표를 다음과 같이 한다"로 정한 금액이다.
 *   2026-12-12: 국민건강보험공단 건강Law 연혁(SEQ_HISTORY=593772)에 첨부된 '일부개정고시' PDF(FILE_SEQ 1966193, sha256 f113e4aa…)의
 *   글자(개정문 263~270행, 신·구조문대비표 개정안 칸 981~988행)와, 국가법령정보센터 연혁 세 판의 제37조제1항 그림을 3배 확대해
 *   읽은 값이 5칸 모두 같다 — 148666611(제2024-295호)·149037291(제2025-27호, 148666611과 sha256 같음)·153964957(제2025-115호).
 *   다섯 판(2025년 세 판·제2025-247호·현행)의 제36조·제37조·제38조·제38조의2 표 밖 글자도 같다(scripts/diff-1212.py).
 *   국가법령정보센터 연혁 목록에서 2025년에 시행된 판은 이 셋뿐이다(2026-12-12 admRulHstListR.do — 현행은 제2026-189호).
 * - 2026년 금액(SHORT_TERM_FEES_2026)은 건강Law 연혁 제2025-247호판(SEQ_HISTORY=595646) 고시 전문 PDF(FILE_SEQ 2101856) 글자
 *   2173~2177행과도 같다. 제2025-247호 개정이유는 제37조를 '2026년 급여유형별 급여비용을 고시'에만 넣었다(칸별 인상 이유 없음).
 */
export const SHORT_TERM_FEES_2025: Readonly<Record<ShortTermFeeCode, number>> = {
  '마-1': 71970,
  '마-2': 66640,
  '마-3': 61560,
  '마-4': 59940,
  '마-5': 58300,
};

/** 2025년 대비 비교 행 하나 — 페이지의 비교 표·첫 문단·FAQ가 같은 행을 쓴다. */
export interface ShortTermRaiseRow {
  code: ShortTermFeeCode;
  grade: ShortTermGrade;
  fee2025: number;
  fee2026: number;
  /** 인상액(원) = 2026년 금액 − 2025년 금액 */
  raise: number;
  /** 인상률(%) = 인상액 ÷ 2025년 금액, 소수 둘째 자리 반올림. 케어브이 계산값(고시에 인상률 표는 없다). */
  percent: number;
}

export function raisePercent(before: number, after: number): number {
  return Math.round(((after - before) * 10000) / before) / 100;
}

/** 제37조제1항 다섯 칸의 2025년·2026년 금액과 인상액 — 원문 순서. */
export const SHORT_TERM_RAISE_ROWS: ReadonlyArray<ShortTermRaiseRow> = SHORT_TERM_FEES_2026.map((row) => {
  const fee2025 = SHORT_TERM_FEES_2025[row.code];
  return {
    code: row.code,
    grade: row.grade,
    fee2025,
    fee2026: row.fee,
    raise: row.fee - fee2025,
    percent: raisePercent(fee2025, row.fee),
  };
});

export function shortTermFee(code: ShortTermFeeCode): number {
  const row = SHORT_TERM_FEES_2026.find((r) => r.code === code);
  if (!row) throw new RangeError(`없는 분류번호: ${code}`);
  return row.fee;
}

/** 인지지원등급 수급자가 장기요양 가족휴가제로 단기보호를 이용하면 마-5를 산정한다(제36조의3제1항 단서). */
export const COGNITIVE_FAMILY_RESPITE_CODE: ShortTermFeeCode = '마-5';

/** 재가급여 본인부담률(%) — 시행령 제15조의8제1호 */
export const HOME_CARE_COPAY_PERCENT = 15;

/** 시행규칙 제11조제1항·고시 제36조제3항 — 월 9일 이내, 연장은 1회 9일 이내 연간 4회 */
export const STAY_LIMIT = { daysPerMonth: 9, extensionDays: 9, extensionsPerYear: 4 } as const;

/** 시행규칙 제11조제2항 — 2017.12.31. 이전 지정 기관 또는 설치 신고 재가장기요양기관: 월 15일 이내, 연장 1회 15일 이내 연간 2회 */
export const STAY_LIMIT_PRE2018 = { daysPerMonth: 15, extensionDays: 15, extensionsPerYear: 2 } as const;

/** 제36조의2제1항 — 장기요양 가족휴가제 연간 12일 이내 */
export const FAMILY_RESPITE_DAYS_PER_YEAR = 12;

/**
 * 2025년의 제36조의2제1항 — 연간 11일 이내. 2026.1.1. 시행 제2025-247호 개정문 "제36조의2제1항 중 "11일"을 "12일"로 한다"
 * (개정이유 주요내용 '바. 장기요양 가족휴가제 확대(안 제36조의2)'). 2025년에 시행된 세 판 본문 글자가 모두 "연간 11일 이내"이고
 * (2026-12-12 국가법령정보센터), 제2024-295호 개정문이 "10일"을 "11일"로 바꿨다(건강Law 연혁 PDF 글자 249행).
 */
export const FAMILY_RESPITE_DAYS_PER_YEAR_2025 = 11;

/** 제38조제2항 — 입·퇴소 당일 급여제공 12시간 이상 100%, 미만 50% */
export const ADMISSION_DAY = { fullHours: 12, shortPercent: 50 } as const;

/** 제38조제5항 — 시행규칙 제11조제2항 기관: 이용일 91~150일 5%, 151~210일 15% 감산 */
export const LONG_STAY_REDUCTION = [
  { fromDay: 91, toDay: 150, percent: 5 },
  { fromDay: 151, toDay: 210, percent: 15 },
] as const;

/** 제38조의2제1항 — 수급자 1인당 월 100,000원, 이용일수 월 4일 이하 50,000원, 최초 산정 월부터 36개월 */
export const TEMPORARY_SUPPORT = { monthly: 100000, shortMonthly: 50000, shortMaxDays: 4, months: 36 } as const;

/** 급여비용의 n%(원). 반드시 원 단위 정수가 나와야 하는 계산(50% 등)에 쓴다. 원 미만이 생기면 멈춘다. */
export function percentOfWhole(amount: number, percent: number): number {
  const scaled = amount * percent;
  if (scaled % 100 !== 0) throw new RangeError(`원 미만 단수 발생: ${amount} × ${percent}%`);
  return scaled / 100;
}

/**
 * 하루치·1회치 본인부담 계산값(원). 10원 미만 절사는 한 달 명세서 금액에 하므로(claimCopay) 여기서는 0.5원도 그대로 돌려준다.
 * 0.5원 단위가 아니면 입력이 잘못된 것이므로 멈춘다.
 */
export function copayExact(totalFee: number, percent: number = HOME_CARE_COPAY_PERCENT): number {
  if (!Number.isInteger(totalFee) || totalFee < 0) throw new RangeError(`급여비용은 0 이상의 정수여야 한다: ${totalFee}`);
  const scaled = totalFee * percent;
  if (scaled % 50 !== 0) throw new RangeError(`0.5원 단위가 아니다: ${totalFee} × ${percent}%`);
  return scaled / 100;
}

/** 원 미만이 있는 계산값인지 — 화면에서 안내 문구를 붙일지 정한다. */
export function hasFraction(value: number): boolean {
  return !Number.isInteger(value);
}

export interface ShortTermStayInput {
  /** 1일당 급여비용(원) */
  dailyFee: number;
  /** 1일 급여비용을 다 산정하는 날 수 */
  fullDays: number;
  /** 입·퇴소 당일 12시간 미만이라 50%를 산정하는 날 수 */
  shortDays?: number;
}

export interface ShortTermStay {
  totalFee: number;
  copay: number;
  insurerShare: number;
}

/** 그달 이용한 단기보호의 급여비용과 본인부담금(15%, 10원 미만 절사). 가산·감액·감산·비급여는 넣지 않는다. */
export function shortTermStay({ dailyFee, fullDays, shortDays = 0 }: ShortTermStayInput): ShortTermStay {
  for (const n of [fullDays, shortDays]) {
    if (!Number.isInteger(n) || n < 0) throw new RangeError(`날 수는 0 이상의 정수여야 한다: ${n}`);
  }
  const totalFee = dailyFee * fullDays + percentOfWhole(dailyFee, ADMISSION_DAY.shortPercent) * shortDays;
  const copay = claimCopay(totalFee, HOME_CARE_COPAY_PERCENT);
  return { totalFee, copay, insurerShare: totalFee - copay };
}

/** 등급별 재가급여 월 한도액(원) — 고시 제13조제1항 */
export function monthlyLimit(grade: ShortTermGrade): number {
  return MONTHLY_LIMIT_2026[grade];
}

/** 단기보호만 n일 이용했을 때 그달 남는 재가급여 월 한도액(원). 다른 재가급여·가산은 넣지 않는다. */
export function limitLeftAfter(grade: ShortTermGrade, days: number): number {
  const row = SHORT_TERM_FEES_2026.find((r) => r.grade === grade);
  if (!row) throw new RangeError(`없는 등급: ${grade}`);
  return monthlyLimit(grade) - row.fee * days;
}

/** 원문 출처. 페이지 하단 출처 목록과 구조화 데이터 isBasedOn이 같은 값을 쓴다. */
export const SHORT_TERM_SOURCES: ReadonlyArray<{ name: string; url: string }> = [
  {
    name: '장기요양급여 제공기준 및 급여비용 산정방법 등에 관한 고시 (보건복지부고시 제2026-189호, 2026.10.1. 시행) 제2조·제13조·제32조·제36조~제38조의2·제45조·제52조·제55조·제59조·제60조·제62조·제65조·제66조, 부칙 <제2023-289호> 제2조',
    url: 'https://www.law.go.kr/행정규칙/장기요양급여제공기준및급여비용산정방법등에관한고시',
  },
  {
    name: '같은 고시 연혁 — 보건복지부고시 제2025-247호(2025.12.30. 발령, 2026.1.1. 시행) 제13조·제37조 표',
    url: 'https://www.law.go.kr/행정규칙/장기요양급여제공기준및급여비용산정방법등에관한고시/(2025-247,20251230)',
  },
  {
    name: '같은 고시 연혁 — 보건복지부고시 제2024-295호(2024.12.31. 발령, 2025.1.1. 시행) 제36조의2·제37조 표(2025년 금액)',
    url: 'https://www.law.go.kr/행정규칙/장기요양급여제공기준및급여비용산정방법등에관한고시/(2024-295,20241231)',
  },
  {
    name: '국민건강보험공단 건강Law — 같은 고시 현행(제2026-189호) 전문 PDF(제13조·제37조 표 대조)',
    url: 'https://www.nhis.or.kr/lm/lmxsrv/law/lawDetail.do?SEQ=1637',
  },
  {
    name: '국민건강보험공단 건강Law — 같은 고시 연혁 제2025-247호판(2026.1.1. 시행) 고시 전문 PDF(제37조 표)',
    url: 'https://www.nhis.or.kr/lm/lmxsrv/law/lawDetail.do?SEQ=1637&SEQ_HISTORY=595646',
  },
  {
    name: '국민건강보험공단 건강Law — 같은 고시 연혁 제2024-295호 일부개정고시 PDF(제37조제1항 표, 신·구조문대비표)',
    url: 'https://www.nhis.or.kr/lm/lmxsrv/law/lawDetail.do?SEQ=1637&SEQ_HISTORY=593772',
  },
  CLAIM_RULE_SOURCE,
  {
    name: '노인장기요양보험법 시행규칙 제11조(단기보호 급여기간)·제14조(장기요양급여의 범위 등)·제15조(수급자에 대한 안내)·제17조(장기요양급여 중복수급 금지)·제32조(재가 및 시설 급여비용의 산정방법 및 항목)',
    url: 'https://www.law.go.kr/법령/노인장기요양보험법시행규칙',
  },
  {
    name: '노인장기요양보험법 시행령 제15조의8(본인부담금)',
    url: 'https://www.law.go.kr/법령/노인장기요양보험법시행령/제15조의8',
  },
  {
    name: '노인장기요양보험법 제23조(장기요양급여의 종류)·제40조(본인부담금)·제64조(시효 등에 관한 준용)',
    url: 'https://www.law.go.kr/법령/노인장기요양보험법/제40조',
  },
];
