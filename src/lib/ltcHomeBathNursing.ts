/**
 * 2026년 방문목욕·방문간호 급여비용(수가) — /ltc/home-bath-nursing-fee-2026 페이지의 원장.
 *
 * 금액 하나가 틀리면 이용 상담·청구를 잘못 안내하게 된다. 값을 고칠 때는 반드시 아래 원문을 다시 열어 대조한다.
 * - 「장기요양급여 제공기준 및 급여비용 산정방법 등에 관한 고시」(보건복지부고시 제2026-189호, 2026.10.1. 시행)
 *   제25조제1항 표(방문목욕, 그림 flSeq=169768215)·제28조제1항 표(방문간호, 그림 169768527)·제78조제1항 표(의사소견서·
 *   방문간호지시서 발급비용, 그림 169768549) — 국가법령정보센터 본문에 그림(GIF)으로만 실려 있다.
 *   2026-12-03에 세 그림을 내려받아 3배 확대해 칸마다 읽고, 흐린 숫자(6과 8, 9와 8)는 원본 화소를 글자 그림으로 찍어 갈랐다.
 *   2026년 1월 1일 시행분은 연혁 제2025-247호판(admRulSeq=2100000271110)의 같은 자리 그림(161513943·161513945·161513965)을
 *   따로 내려받아 같은 방법으로 읽었다 — 금액이 현행과 같다. 같은 날 국민건강보험공단 건강Law에서 다시 받은 현행 고시 전문 PDF
 *   (부칙 "2026년 10월 1일부터 시행" — 2026-11-18에 받은 파일과 바이트까지 같음)의 글자와도 10칸 모두 일치한다.
 *   두 판의 제2조·제13조~제16조·제20조·제21조·제24조~제29조·제32조·제57조·제58조·제78조 글자는 공백을 빼면 같고,
 *   제22조제4항(섬 지역 1일 원거리교통비용: 연혁 '거-3' → 현행 15,000원)만 다르다.
 * - 산정 규칙: 제24조·제26조·제26조의2(방문목욕), 제27조~제29조(방문간호), 제20조(심야·일요일·유급휴일 — 제28조 표에 적용),
 *   제14조(동일시간 중복), 제32조제2항(주·야간보호와 같은 날), 제58조제6항(팀장급 요양보호사 포함 2인 방문목욕 50%),
 *   제2조제2항·제3항(이용할 수 있는 등급), 제13조제2항(월 한도액에 포함되지 않는 비용).
 * - 제공 인력: 노인장기요양보험법 시행령 제11조제1항제2호·제3호. 급여 정의: 법 제23조제1항제1호나목·다목.
 *   산정 기준 단위: 시행규칙 제32조제1호가목(방문간호 — 방문당 제공시간)·나목(방문목욕 — 방문횟수).
 * - 본인부담률: 시행령 제15조의8제1호(재가급여 100분의 15). 방문간호지시서 발급비용 부담: 시행규칙 제36조제2항.
 * - 월 한도액: 같은 고시 제13조제1항 — ltc2026.MONTHLY_LIMIT_2026.
 * 2026-12-13: 2025년 금액(BATH_FEES_2025·NURSING_FEES_2025·NURSING_ORDER_FEES_2025)과 인상액 비교 행(BATH_NURSING_RAISE_ROWS),
 * 2026년에 새로 생긴 규정(제26조의2, 제28조제8항)의 신설 근거를 더했다 — 근거는 그 상수 주석.
 *
 * 급여비용은 원 단위 정수다(표 금액이 모두 10원 단위, 80%·70%·50%를 곱해도 원 단위).
 * 본인부담 15%는 88,990원처럼 0.5원이 생기는 금액이 있다. 2026-12-17: 한 달 치(visitsTotal)는 처리기준 제14조·별첨 1에 따라
 * 10원 미만을 버리고(ltcCopayRounding.ts), 1회치(copayExact)는 버리기 전 계산값으로 둔다.
 * 제20조 시간·날짜 가산은 계산법을 공단 이사장이 정하므로(제20조제2항) 금액을 계산하지 않는다.
 */

import { MONTHLY_LIMIT_2026, type CareGrade } from './ltc2026.ts';
import { CLAIM_RULE_SOURCE, claimCopay } from './ltcCopayRounding.ts';
import { percentOfWhole, raisePercent } from './ltcShortTermCare.ts';

export { copayExact, hasFraction, percentOfWhole, raisePercent } from './ltcShortTermCare.ts';

/** 원문을 마지막으로 대조한 날. 페이지의 "원문 대조"와 구조화 데이터 dateModified로 쓴다. */
export const HOME_BATH_NURSING_VERIFIED_AT = '2026-12-03';

/** 재가급여 본인부담률(%) — 시행령 제15조의8제1호 */
export const HOME_CARE_COPAY_PERCENT = 15;

export type BathCode = '나-1' | '나-2' | '나-3';

export interface BathFeeRow {
  code: BathCode;
  /** 표의 '분류' 원문 */
  label: string;
  /** 짧은 이름(화면 문장용) */
  short: string;
  /** 1회 방문당 금액(원) */
  fee: number;
}

/** 방문목욕 1회 방문당 급여비용 — 고시 제25조제1항 표 (분류번호 나-1~나-3). 원문 순서 그대로. */
export const BATH_FEES_2026: ReadonlyArray<BathFeeRow> = [
  { code: '나-1', label: '방문목욕 차량을 이용한 경우(차량 내 목욕)', short: '차량 이용(차량 내 목욕)', fee: 88990 },
  { code: '나-2', label: '방문목욕 차량을 이용한 경우(가정 내 목욕)', short: '차량 이용(가정 내 목욕)', fee: 80230 },
  { code: '나-3', label: '방문목욕 차량을 이용하지 아니한 경우', short: '차량 미이용', fee: 50100 },
];

export function bathFee(code: BathCode): number {
  const row = BATH_FEES_2026.find((r) => r.code === code);
  if (!row) throw new RangeError(`없는 분류번호: ${code}`);
  return row.fee;
}

/** 제26조제1항 — 2인 이상이 60분 이상 제공하면 산정, 40분 이상 60분 미만은 각 분류의 80%. */
export const BATH_TIME_RULE = { fullMinutes: 60, partialFromMinutes: 40, partialPercent: 80 } as const;

/**
 * 제26조제2항 단서 — 차량 미이용 방문목욕에서 수치심을 사유로 몸 씻기만 1인이 제공한 경우 나-3의 80%,
 * 소요시간 40분 이상 60분 미만이면 나-3의 70%. (과정 전체를 1인이 단독으로 제공하면 일체 산정하지 않는다 — 본문)
 */
export const BATH_SOLO_WASH = { code: '나-3' as BathCode, percent: 80, shortPercent: 70 } as const;

/** 제26조제3항 — 주 1회까지(변실금·요실금 등 불가피한 경우 초과 산정, 사유 기록). */
export const BATH_PER_WEEK = 1;

/**
 * 제26조의2 — 1·2등급에게 1회 60분 이상: 요양보호사 1인당 3,000원, 수급자 1인당 1일 최대 6,000원. 수급자 부담 없음.
 * 2026.1.1. 시행 제2025-247호 개정문 "제26조의2를 다음과 같이 신설한다"(개정이유 주요내용 마목 '방문목욕 중증 수급자 가산 신설').
 * 2025년에 시행된 세 판(제2024-295호·제2025-27호·제2025-115호) 본문에는 제26조의2가 없다(2026-12-13 국가법령정보센터).
 */
export const BATH_SEVERE_ADD_ON = { perCaregiver: 3000, dailyCap: 6000, minMinutes: 60 } as const;

/** 제58조제6항 — 제5항(가산 대상 팀장급은 기관 요양보호사의 부득이한 사정으로 계획된 급여를 못 할 때만 대신 제공, 그 급여비용은
 *  산정하지 않음)의 예외로, 팀장급 요양보호사 1인을 포함해 요양보호사 2인이 방문목욕을 제공하면 제25조·제26조 금액의 50%.
 *  제52조제2항(가산·감액 금액 10원 미만 반올림) 적용 여부는 원문으로 판단 못 함 — 페이지는 '계산값'으로 표시. */
export const TEAM_LEADER_BATH_PERCENT = 50;

/**
 * 방문목욕 1회 급여비용(원) — 소요시간에 따라(제26조제1항). 2인 이상이 제공한 경우.
 * 40분 미만은 제26조제1항에 산정 규정이 없어 null.
 */
export function bathFeeForMinutes(code: BathCode, minutes: number): number | null {
  if (!Number.isFinite(minutes) || minutes < 0) throw new RangeError(`소요시간은 0 이상이어야 한다: ${minutes}`);
  if (minutes >= BATH_TIME_RULE.fullMinutes) return bathFee(code);
  if (minutes >= BATH_TIME_RULE.partialFromMinutes) return percentOfWhole(bathFee(code), BATH_TIME_RULE.partialPercent);
  return null;
}

/** 1·2등급 방문목욕 1회의 중증 가산(원) — 60분 이상일 때 요양보호사 수 × 3,000원, 1일 6,000원 상한. */
export function bathSevereAddOn(caregivers: number, minutes: number): number {
  if (!Number.isInteger(caregivers) || caregivers < 0) throw new RangeError(`요양보호사 수는 0 이상의 정수여야 한다: ${caregivers}`);
  if (minutes < BATH_SEVERE_ADD_ON.minMinutes) return 0;
  return Math.min(BATH_SEVERE_ADD_ON.dailyCap, BATH_SEVERE_ADD_ON.perCaregiver * caregivers);
}

export type NursingCode = '다-1' | '다-2' | '다-3';

export interface NursingFeeRow {
  code: NursingCode;
  /** 표의 '분류' 원문 */
  label: string;
  fromMinutes: number;
  /** 이 분 미만까지(마지막 행은 null) */
  toMinutes: number | null;
  /** 1회 방문당 금액(원) */
  fee: number;
}

/** 방문간호 1회 방문당 급여비용 — 고시 제28조제1항 표 (분류번호 다-1~다-3). 원문 순서 그대로. */
export const NURSING_FEES_2026: ReadonlyArray<NursingFeeRow> = [
  { code: '다-1', label: '15분 이상 ~ 30분 미만', fromMinutes: 15, toMinutes: 30, fee: 42880 },
  { code: '다-2', label: '30분 이상 ~ 60분 미만', fromMinutes: 30, toMinutes: 60, fee: 53770 },
  { code: '다-3', label: '60분 이상', fromMinutes: 60, toMinutes: null, fee: 64690 },
];

export function nursingFee(code: NursingCode): number {
  const row = NURSING_FEES_2026.find((r) => r.code === code);
  if (!row) throw new RangeError(`없는 분류번호: ${code}`);
  return row.fee;
}

/** 1회 급여제공시간(분)이 들어가는 방문간호 분류. 15분 미만은 표에 없어 null. */
export function nursingRowForMinutes(minutes: number): NursingFeeRow | null {
  if (!Number.isFinite(minutes) || minutes < 0) throw new RangeError(`급여제공시간은 0 이상이어야 한다: ${minutes}`);
  return (
    NURSING_FEES_2026.find((r) => minutes >= r.fromMinutes && (r.toMinutes === null || minutes < r.toMinutes)) ?? null
  );
}

/** 제29조 — 방문간호 간호(조무)사 가산(방문당). 수급자 부담 없음, 해당 간호(조무)사에게 지급. 월 한도액 밖(제13조제2항제3호). */
export const NURSING_STAFF_ADD_ON = {
  /** 제1호 — 간호사(시설장(관리책임자)인 경우 제외) */
  nurse: 3000,
  /** 제2호 — 간호조무사가 치매전문교육을 이수하고 제27조제5항 급여를 제공한 경우 및 5등급 수급자에게 제공한 경우 */
  nursingAide: 1500,
} as const;

/** 제27조제5항·제28조제3항·제4항 — 처음 등급을 받은 1~5등급 치매수급자: 60일 이내 총 4회·월 2회, 다-1(최초 1회는 다-2까지), 수급자 부담 없음. */
export const DEMENTIA_FIRST_NURSING = { withinDays: 60, totalVisits: 4, perMonth: 2, code: '다-1' as NursingCode, firstVisitUpTo: '다-2' as NursingCode } as const;

/** 제27조제3항 — 월 1회 예방관리 방문간호(월 한도액과 관계없이, 본인부담 있음). */
export const PREVENTIVE_NURSING_PER_MONTH = 1;

/** 제27조제4항 — 5등급 수급자: 최초 방문간호지시서 발급일부터 6개월 동안 매월 1회 이상 제공. */
export const GRADE5_NURSING = { months: 6, perMonth: 1 } as const;

/** 제28조제5항 — 가족인 간호사 등: 1일 1회, 월 8일 범위, 제20조제1항·제29조 가산 미적용. */
export const FAMILY_NURSE_DAYS_PER_MONTH = 8;

/**
 * 제28조제8항 — 1·2등급이 방문간호를 최초로 이용하면 3회 이용 시까지 수급자가 부담하지 아니할 수 있다.
 * 2026.1.1. 시행 제2025-247호 개정문 "제28조에 제8항을 다음과 같이 신설한다"(개정이유 주요내용 마목 '방문간호급여 중증 수급자 지원 확대').
 * 2025년에 시행된 세 판의 제28조는 제7항까지다(2026-12-13 국가법령정보센터).
 */
export const FIRST_NURSING_FREE_VISITS = 3;

export type OrderProvider = 'hospital' | 'publicHealth';
export type OrderVisit = 'patientVisits' | 'doctorVisits';

export interface NursingOrderFeeRow {
  provider: OrderProvider;
  providerLabel: string;
  visit: OrderVisit;
  visitLabel: string;
  fee: number;
}

/** 방문간호지시서 발급비용(1회당) — 고시 제78조제1항 표 '자-2'. 원문 순서 그대로. */
export const NURSING_ORDER_FEES_2026: ReadonlyArray<NursingOrderFeeRow> = [
  {
    provider: 'hospital',
    providerLabel: '「의료법」에 따른 의료기관(보건의료원 포함)',
    visit: 'patientVisits',
    visitLabel: '대상자가 의료기관을 방문하는 경우',
    fee: 23180,
  },
  {
    provider: 'hospital',
    providerLabel: '「의료법」에 따른 의료기관(보건의료원 포함)',
    visit: 'doctorVisits',
    visitLabel: '의사가 가정을 방문하는 경우',
    fee: 71280,
  },
  {
    provider: 'publicHealth',
    providerLabel: '「지역보건법」에 따른 보건소 및 보건지소',
    visit: 'patientVisits',
    visitLabel: '대상자가 보건기관을 방문하는 경우',
    fee: 6260,
  },
  {
    provider: 'publicHealth',
    providerLabel: '「지역보건법」에 따른 보건소 및 보건지소',
    visit: 'doctorVisits',
    visitLabel: '의사가 가정을 방문하는 경우',
    fee: 13500,
  },
];

/** 시행규칙 제36조제2항제4호 — 일반 수급자는 방문간호지시서 발급비용의 100분의 20을 본인이 부담. */
export const NURSING_ORDER_COPAY_PERCENT = 20;

/** 제78조제4항 — 방문간호지시서 유효기간(일). */
export const NURSING_ORDER_VALID_DAYS = 180;

/*
 * 2025년 금액 — 2025년에 시행된 같은 고시의 제25조제1항·제28조제1항·제78조제1항 표. 2025년 대비 인상액 비교용.
 * - 2025.1.1. 시행 보건복지부고시 제2024-295호가 "제25조제1항 표를 다음과 같이 한다", "제28조제1항 표를 다음과 같이 한다",
 *   "제78조제1항 표를 다음과 같이 하고 …"로 정한 금액이다.
 *   2026-12-13: 국민건강보험공단 건강Law 연혁(SEQ_HISTORY=593772)에 첨부된 '일부개정고시' PDF(FILE_SEQ 1966193, sha256 f113e4aa…)의
 *   글자(개정문 155~160행·176~181행·498~513행, 신·구조문대비표 개정안 칸 791~801행·819~826행·1389~1411행)와,
 *   국가법령정보센터 연혁 세 판의 그림을 3배 확대해 읽은 값이 10칸 모두 같다.
 *   제25조: 148668737(제2024-295호)·149037285(제2025-27호, 148668737과 sha256 같음)·153964951(제2025-115호)
 *   제28조: 148669389·149037287(148669389와 sha256 같음)·153964953
 *   제78조: 148670075·149036453·153966135 (세 파일은 서로 다르지만 자-2 네 칸의 값은 같다)
 *   그림-조문 짝은 <img> 바로 앞 문장(각 조 제1항 "… 다음과 같다.")과 바로 뒤 문장(제2항)으로 확인했다(scripts/fetch-1213.py).
 *   다섯 판(2025년 세 판·제2025-247호·현행)의 제14·16·20·21·24~27·29조 글자는 같다(scripts/diff-1213.py). 제28조는 제2025-247호가
 *   제8항을 신설한 것 말고 같고, 제78조는 제3항(의사소견서 발급비용 관련 금액)만 다르다.
 *   국가법령정보센터 연혁 목록에서 2025년에 시행된 판은 이 셋뿐이다(2026-12-13 admRulHstListR.do — 현행은 제2026-189호).
 * - 2026년 금액(BATH_FEES_2026 등)은 건강Law 연혁 제2025-247호판(SEQ_HISTORY=595646) 고시 전문 PDF(FILE_SEQ 2101856) 글자
 *   1450~1454행·1591~1593행·3922~3930행과도 같다. 제2025-247호 개정이유는 제25조·제28조·제78조의 표를 '장기요양위원회에서
 *   심의ㆍ의결한 2026년 급여유형별 급여비용을 고시'(주요내용 가목)에만 넣었다(칸별 인상 이유 없음).
 */

/** 2025년 방문목욕 1회 방문당 급여비용(원) — 제2024-295호 제25조제1항 표 */
export const BATH_FEES_2025: Readonly<Record<BathCode, number>> = {
  '나-1': 86480,
  '나-2': 77970,
  '나-3': 48690,
};

/** 2025년 방문간호 1회 방문당 급여비용(원) — 제2024-295호 제28조제1항 표 */
export const NURSING_FEES_2025: Readonly<Record<NursingCode, number>> = {
  '다-1': 41710,
  '다-2': 52310,
  '다-3': 62930,
};

export type NursingOrderKey = `${OrderProvider}-${OrderVisit}`;

/** 2025년 방문간호지시서 발급비용(원, 1회당) — 제2024-295호 제78조제1항 표 '자-2' */
export const NURSING_ORDER_FEES_2025: Readonly<Record<NursingOrderKey, number>> = {
  'hospital-patientVisits': 22680,
  'hospital-doctorVisits': 70030,
  'publicHealth-patientVisits': 6090,
  'publicHealth-doctorVisits': 13140,
};

export type RaiseGroup = 'bath' | 'nursing' | 'order';

/** 2025년 대비 비교 행 하나 — 페이지의 비교 표·첫 문단·FAQ가 같은 행을 쓴다. */
export interface BathNursingRaiseRow {
  group: RaiseGroup;
  /** 분류번호(나-1 … 다-3, 자-2) */
  code: string;
  /** 화면 문장용 짧은 이름 */
  label: string;
  fee2025: number;
  fee2026: number;
  /** 인상액(원) = 2026년 금액 − 2025년 금액 */
  raise: number;
  /** 인상률(%) = 인상액 ÷ 2025년 금액, 소수 둘째 자리 반올림. 케어브이 계산값(고시에 인상률 표는 없다). */
  percent: number;
}

function raiseRow(group: RaiseGroup, code: string, label: string, fee2025: number, fee2026: number): BathNursingRaiseRow {
  return { group, code, label, fee2025, fee2026, raise: fee2026 - fee2025, percent: raisePercent(fee2025, fee2026) };
}

const ORDER_SHORT: Readonly<Record<NursingOrderKey, string>> = {
  'hospital-patientVisits': '의료기관 — 대상자가 의료기관을 방문',
  'hospital-doctorVisits': '의료기관 — 의사가 가정을 방문',
  'publicHealth-patientVisits': '보건소·보건지소 — 대상자가 보건기관을 방문',
  'publicHealth-doctorVisits': '보건소·보건지소 — 의사가 가정을 방문',
};

/** 방문목욕 3칸·방문간호 3칸·방문간호지시서 4칸의 2025년·2026년 금액과 인상액 — 원문 순서. */
export const BATH_NURSING_RAISE_ROWS: ReadonlyArray<BathNursingRaiseRow> = [
  ...BATH_FEES_2026.map((r) => raiseRow('bath', r.code, `방문목욕 ${r.short}`, BATH_FEES_2025[r.code], r.fee)),
  ...NURSING_FEES_2026.map((r) => raiseRow('nursing', r.code, `방문간호 ${r.label}`, NURSING_FEES_2025[r.code], r.fee)),
  ...NURSING_ORDER_FEES_2026.map((r) => {
    const key: NursingOrderKey = `${r.provider}-${r.visit}`;
    return raiseRow('order', '자-2', `방문간호지시서 ${ORDER_SHORT[key]}`, NURSING_ORDER_FEES_2025[key], r.fee);
  }),
];

export function raiseRowsOf(group: RaiseGroup): ReadonlyArray<BathNursingRaiseRow> {
  return BATH_NURSING_RAISE_ROWS.filter((row) => row.group === group);
}

/** 방문목욕·방문간호를 이용할 수 있는 등급(제2조제2항). 인지지원등급은 제2조제3항에 따라 이용할 수 없다. */
export const BATH_NURSING_GRADES: ReadonlyArray<Exclude<CareGrade, 'cognitive'>> = ['1', '2', '3', '4', '5'];

export interface VisitMonth {
  totalFee: number;
  /** 15%에서 10원 미만을 버린 금액 */
  copay: number;
  insurerShare: number;
}

/** 같은 금액으로 한 달 n회 받을 때의 급여비용과 본인부담금(15%, 10원 미만 절사). 가산·월 한도 초과·다른 재가급여는 넣지 않는다. */
export function visitsTotal(feePerVisit: number, visits: number): VisitMonth {
  if (!Number.isInteger(visits) || visits < 0) throw new RangeError(`횟수는 0 이상의 정수여야 한다: ${visits}`);
  const totalFee = feePerVisit * visits;
  const copay = claimCopay(totalFee, HOME_CARE_COPAY_PERCENT);
  return { totalFee, copay, insurerShare: totalFee - copay };
}

/** 등급별 재가급여 월 한도액(원) — 고시 제13조제1항 */
export function monthlyLimit(grade: Exclude<CareGrade, 'cognitive'>): number {
  return MONTHLY_LIMIT_2026[grade];
}

/** 원문 출처. 페이지 하단 출처 목록과 구조화 데이터 isBasedOn이 같은 값을 쓴다. */
export const HOME_BATH_NURSING_SOURCES: ReadonlyArray<{ name: string; url: string }> = [
  {
    name: '장기요양급여 제공기준 및 급여비용 산정방법 등에 관한 고시 (보건복지부고시 제2026-189호, 2026.10.1. 시행) 제2조·제13조~제16조·제20조~제22조·제24조~제29조·제32조·제58조·제78조',
    url: 'https://www.law.go.kr/행정규칙/장기요양급여제공기준및급여비용산정방법등에관한고시',
  },
  {
    name: '같은 고시 연혁 — 보건복지부고시 제2025-247호(2025.12.30. 발령, 2026.1.1. 시행) 제25조·제28조·제78조 표, 제26조의2·제28조제8항 신설(제정·개정문)',
    url: 'https://www.law.go.kr/행정규칙/장기요양급여제공기준및급여비용산정방법등에관한고시/(2025-247,20251230)',
  },
  {
    name: '같은 고시 연혁 — 보건복지부고시 제2024-295호(2024.12.31. 발령, 2025.1.1. 시행) 제25조·제28조·제78조 표(2025년 금액)',
    url: 'https://www.law.go.kr/행정규칙/장기요양급여제공기준및급여비용산정방법등에관한고시/(2024-295,20241231)',
  },
  {
    name: '국민건강보험공단 건강Law — 같은 고시 현행(제2026-189호) 전문 PDF(제25조·제28조·제78조 표 대조)',
    url: 'https://www.nhis.or.kr/lm/lmxsrv/law/lawDetail.do?SEQ=1637',
  },
  {
    name: '국민건강보험공단 건강Law — 같은 고시 연혁 제2025-247호판(2026.1.1. 시행) 고시 전문 PDF(제25조·제28조·제78조 표)',
    url: 'https://www.nhis.or.kr/lm/lmxsrv/law/lawDetail.do?SEQ=1637&SEQ_HISTORY=595646',
  },
  {
    name: '국민건강보험공단 건강Law — 같은 고시 연혁 제2024-295호 일부개정고시 PDF(제25조·제28조·제78조 표, 신·구조문대비표)',
    url: 'https://www.nhis.or.kr/lm/lmxsrv/law/lawDetail.do?SEQ=1637&SEQ_HISTORY=593772',
  },
  CLAIM_RULE_SOURCE,
  {
    name: '노인장기요양보험법 제23조(장기요양급여의 종류)·제40조(본인부담금)',
    url: 'https://www.law.go.kr/법령/노인장기요양보험법/제23조',
  },
  {
    name: '노인장기요양보험법 시행령 제11조(장기요양급여 종류별 장기요양요원의 범위)·제15조의8(본인부담금)',
    url: 'https://www.law.go.kr/법령/노인장기요양보험법시행령',
  },
  {
    name: '노인장기요양보험법 시행규칙 제17조(장기요양급여 중복수급 금지)·제32조(재가 및 시설 급여비용의 산정방법 및 항목)·제36조(방문간호지시서 발급비용 등)',
    url: 'https://www.law.go.kr/법령/노인장기요양보험법시행규칙',
  },
];
