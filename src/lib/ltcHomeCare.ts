/**
 * 2026년 방문요양 급여비용(수가) — /ltc/home-care-fee-2026 페이지의 원장.
 *
 * 금액 하나가 틀리면 상담·청구를 잘못 안내하게 된다. 값을 고칠 때는 반드시 아래 원문을 다시 열어 대조한다.
 * - 「장기요양급여 제공기준 및 급여비용 산정방법 등에 관한 고시」(보건복지부고시 제2026-189호, 2026.10.1. 시행)
 *   제18조(방문요양 급여비용)의 표는 국가법령정보센터 본문에 그림(GIF, flSeq=169768523)으로만 실려 있다.
 *   2026-11-18에 그림을 내려받아 확대해 칸마다 읽고, 국민건강보험공단 건강Law에 올라 있는 고시 전문 PDF의 같은 표(글자)와
 *   여덟 칸 모두 일치함을 확인했다. 그 PDF는 부칙이 "2026년 10월 1일부터 시행"이라 현행 제2026-189호 전문이다
 *   (11/18~11/28 기록의 '제2025-247호 개정전문'은 잘못 붙인 이름 — 2026-11-30에 찾음).
 *   2026-12-01: 2026년 1월 1일 시행분은 국가법령정보센터 연혁 제2025-247호판(admRulSeq=2100000271110)의 제18조 그림(161513941)·
 *   제13조 그림(161513939)을 내려받아 3배 확대해 읽었다 — 금액이 현행과 같다. 두 판의 제2조·제13조~제23조·제36조의2·
 *   제36조의3 글자는 공백을 빼면 같고, 제22조제4항만 다르다(섬 지역 1일 원거리교통비용: 연혁 '제21조의 표 중 거-3의 급여비용'
 *   → 현행 '15,000원'). 제2026-189호 부칙 제2조: 제22조 개정규정은 "이 고시 시행 후 최초로 제공하는 급여분부터 적용"
 *   (= 2026.10.1. 이후 제공분). 제21조 거리별 표는 현행 그림(169768525)이 흐려 2026-12-16에야 실었다 — REMOTE_TRAVEL_FEES 주석.
 * - 2025년 비교: 제18조 표(2026-12-09), 제19조의2제1항·제36조의2제1항·제36조의3제2항(2026-12-14) — 각 상수 주석 참조.
 * - 산정 규칙: 제17조(제공기준·5등급 제한), 제19조(1일 3회·2시간 간격·가-7/가-8), 제19조의2(1·2등급 중증 가산),
 *   제20조(심야·일요일·유급휴일 가산), 제23조(가족인 요양보호사), 제36조의2·제36조의3(종일 방문요양), 제2조제3항(인지지원등급).
 * - 월 한도액: 같은 고시 제13조제1항(그림 flSeq=169768521, 공단 현행 전문 PDF·연혁판 그림과 일치) — ltc2026.MONTHLY_LIMIT_2026.
 *   월 한도액에 들어가지 않는 비용: 제13조제2항(원거리교통비용, 중증 수급자 가산 등). 초과분 전액 본인 부담: 제13조제6항.
 * - 본인부담률: 노인장기요양보험법 시행령 제15조의8제1호(재가급여 100분의 15). 10원 미만 절사는 처리기준 제14조·별첨 1
 *   (2026-12-17, ltcCopayRounding.ts).
 *
 * 금액은 원 단위 정수로 셈한다. 비율은 정수 퍼센트로 들고 있다가 /100 한다(0.15를 곱하면 부동소수 오차가 난다).
 */

import { MONTHLY_LIMIT_2026, type CareGrade } from './ltc2026.ts';
import { CLAIM_RULE_SOURCE, claimCopay } from './ltcCopayRounding.ts';

/** 원문을 마지막으로 대조한 날. 페이지의 "원문 대조"와 구조화 데이터 dateModified로 쓴다. */
export const HOME_CARE_VERIFIED_AT = '2026-11-18';

export type HomeCareCode = '가-1' | '가-2' | '가-3' | '가-4' | '가-5' | '가-6' | '가-7' | '가-8';

export interface HomeCareFeeRow {
  code: HomeCareCode;
  /** 표의 '분류' — "N분 이상" */
  minutes: number;
  /** 1회 방문당 금액(원) */
  fee: number;
}

/** 방문요양 1회 방문당 급여비용 — 고시 제18조 표 (분류번호 가-1~가-8). 원문 순서 그대로. */
export const HOME_CARE_FEES_2026: ReadonlyArray<HomeCareFeeRow> = [
  { code: '가-1', minutes: 30, fee: 17450 },
  { code: '가-2', minutes: 60, fee: 25320 },
  { code: '가-3', minutes: 90, fee: 34120 },
  { code: '가-4', minutes: 120, fee: 43430 },
  { code: '가-5', minutes: 150, fee: 50640 },
  { code: '가-6', minutes: 180, fee: 57020 },
  { code: '가-7', minutes: 210, fee: 63530 },
  { code: '가-8', minutes: 240, fee: 70080 },
];

/**
 * 2025년 방문요양 1회 방문당 급여비용(원) — 2025년에 시행된 같은 고시 제18조 표. 2025년 대비 인상액 비교용.
 * - 2025.1.1. 시행 보건복지부고시 제2024-295호가 "제18조 표를 다음과 같이 한다"로 정한 금액이다.
 *   2026-12-09: 국민건강보험공단 건강Law 연혁(SEQ_HISTORY=593772)에 첨부된 '일부개정고시' PDF의 글자(개정문의 제18조 표,
 *   신·구조문대비표 개정안 칸)와, 국가법령정보센터 연혁 세 판의 제18조 그림(제2024-295호 flSeq 148668629·제2025-27호 149037281 —
 *   두 파일 sha256 같음, 제2025-115호 153965859)을 3배 확대해 읽은 값이 8칸 모두 같다.
 * - 2025년 중 시행된 개정 두 번은 제18조를 고치지 않았다: 제2025-27호(2025.2.11.)는 제13조제7항제3호·제10항과
 *   제2024-295호 부칙 제3조(공단 첨부 일부개정 PDF), 제2025-115호(2025.7.1.)는 제56조의2만 고쳤다(공단 첨부 파일 이름은
 *   '일부개정고시안' PDF). 국가법령정보센터 본문 판끼리 조문 글자를 비교해도(scripts/article-diff.py ALL) 제2024-295호→제2025-27호는
 *   제13조, 제2025-27호→제2025-115호는 제56조의2만 다르다(제80조 차이는 부칙 링크 HTML 값).
 * - 2026년 금액(HOME_CARE_FEES_2026)은 2026.1.1. 시행 제2025-247호부터다. 공단 건강Law 연혁(SEQ_HISTORY=595646)에 첨부된
 *   그 판의 고시 전문 PDF(머리 "보건복지부고시 제2025－247호 (2025. 12. 30. 발령, 2026. 1. 1. 시행)") 제18조 표 글자와도 같다.
 */
export const HOME_CARE_FEES_2025: Readonly<Record<HomeCareCode, number>> = {
  '가-1': 16940,
  '가-2': 24580,
  '가-3': 33120,
  '가-4': 42160,
  '가-5': 49160,
  '가-6': 55350,
  '가-7': 61670,
  '가-8': 68030,
};

export function homeCareFee(code: HomeCareCode): number {
  const row = HOME_CARE_FEES_2026.find((r) => r.code === code);
  if (!row) throw new RangeError(`없는 분류번호: ${code}`);
  return row.fee;
}

/** 2025년 대비 1회 금액 인상액(원) = 2026년 금액 − 2025년 금액. */
export function homeCareRaise(code: HomeCareCode): number {
  return homeCareFee(code) - HOME_CARE_FEES_2025[code];
}

/** 2025년 대비 인상률(%) — 인상액 ÷ 2025년 금액, 소수 셋째 자리에서 반올림. 케어브이 계산값(고시에 인상률 표는 없다). */
export function homeCareRaisePercent(code: HomeCareCode): number {
  return raisePercentOf(HOME_CARE_FEES_2025[code], homeCareFee(code));
}

/**
 * 1회 급여제공시간(분)이 들어가는 표의 행 — "N분 이상" 중 가장 큰 N. 30분 미만은 표에 없어 null.
 * 등급별 제한(가-7·가-8은 1·2등급, 제19조②)과 270분 이상 분할 산정(제19조⑤)은 여기서 따지지 않는다.
 */
export function rowForMinutes(minutes: number): HomeCareFeeRow | null {
  let found: HomeCareFeeRow | null = null;
  for (const row of HOME_CARE_FEES_2026) {
    if (minutes >= row.minutes) found = row;
  }
  return found;
}

/** 제19조제1항 — 식사도움·외출 동행 등이 필요하면 가-1~가-6을 1일 3회까지, 방문 간격 2시간 이상. */
export const MAX_VISITS_PER_DAY = 3;
export const MIN_VISIT_GAP_HOURS = 2;

/** 제19조의2제1항 — 1·2등급 중증 수급자 가산(원). 1회 급여제공시간 구간별. */
export const SEVERE_ADD_ON_BANDS: ReadonlyArray<{ fromMinutes: number; toMinutes: number | null; won: number }> = [
  { fromMinutes: 60, toMinutes: 120, won: 2000 },
  { fromMinutes: 120, toMinutes: 180, won: 4000 },
  { fromMinutes: 180, toMinutes: null, won: 6000 },
];

/** 제19조의2제1항 후단 — 가산 비용은 수급자 1인당 1일 6,000원을 넘을 수 없다. */
export const SEVERE_ADD_ON_DAILY_CAP = 6000;

/** 1회 방문의 중증 가산(원). 60분 미만은 0. 1·2등급만 해당한다(호출하는 쪽에서 등급을 거른다). */
export function severeAddOnPerVisit(minutes: number): number {
  for (const band of SEVERE_ADD_ON_BANDS) {
    if (minutes >= band.fromMinutes && (band.toMinutes === null || minutes < band.toMinutes)) return band.won;
  }
  return 0;
}

/** 하루 방문들의 중증 가산 합(원) — 1일 6,000원 상한 적용. */
export function severeAddOnPerDay(visitMinutes: ReadonlyArray<number>): number {
  const sum = visitMinutes.reduce((acc, m) => acc + severeAddOnPerVisit(m), 0);
  return Math.min(SEVERE_ADD_ON_DAILY_CAP, sum);
}

/**
 * 2025년 제19조의2제1항 — 2025년에 시행된 세 판(제2024-295호 2025.1.1.·제2025-27호 2025.2.11.·제2025-115호 2025.7.1.)의
 * 본문 글자: "요양보호사가 1등급 또는 2등급 수급자에게 방문요양을 1회 180분 이상 제공하는 경우 수급자 1인당 일 3,000원을 가산한다."
 * 2026.1.1. 시행 제2025-247호 개정문 "제19조의2제1항을 다음과 같이 한다"가 지금의 구간(SEVERE_ADD_ON_BANDS)과
 * 1일 6,000원 상한으로 바꿨다(개정이유 주요내용 마목 '방문요양 중증 수급자 가산 확대'). 제2항(수급자 부담 없음, 요양보호사에게
 * 지급)과 제13조제2항제6호(월 한도액 밖)는 그대로다.
 * 2026-12-14: 국가법령정보센터 다섯 판 본문(admRulLsInfoR.do)을 받아 판끼리 조문 글자를 비교했다(scripts/chardiff-1214.py) —
 * 2025년 세 판끼리 같고, 제2025-115호 → 제2025-247호에서 제1항만 다르며, 제2025-247호 → 현행 제2026-189호는 같다.
 */
export const SEVERE_ADD_ON_2025 = { minMinutes: 180, wonPerDay: 3000 } as const;

/** 2025년 규정의 하루 중증 가산(원) — 그날 1회 180분 이상 제공한 방문이 있으면 수급자 1인당 일 3,000원, 없으면 0. */
export function severeAddOnPerDay2025(visitMinutes: ReadonlyArray<number>): number {
  return visitMinutes.some((m) => m >= SEVERE_ADD_ON_2025.minMinutes) ? SEVERE_ADD_ON_2025.wonPerDay : 0;
}

/** 제20조제1항 — 시간·날짜 가산(제18조 표 금액 기준 %). 동시에 해당해도 중복하지 않는다. 제1호는 삭제. */
export const TIME_SURCHARGES: ReadonlyArray<{ when: string; percent: number; basis: string; note?: string }> = [
  { when: '22시 이후 06시 이전', percent: 30, basis: '제20조제1항제2호', note: '인지활동형 방문요양은 가산하지 않음' },
  { when: '일요일', percent: 30, basis: '제20조제1항제3호' },
  {
    when: '유급휴일(근로기준법 제55조제2항 본문)·근로자의 날',
    percent: 50,
    basis: '제20조제1항제4호',
    note: '일요일과 겹치면 50%',
  },
];

/** 제23조 — 가족인 요양보호사. */
export const FAMILY_CAREGIVER = {
  /** ④ 1일 60분 이상 제공해도 가-2 */
  code: '가-2' as HomeCareCode,
  /** ⑤ 1일 1회, 매월 20일 범위 */
  daysPerMonth: 20,
  /** ⑥ 65세 이상 배우자, 문제행동이 있는 치매 수급자 — 가-3, 월 20일 초과 가능 */
  exceptionCode: '가-3' as HomeCareCode,
  /** ③ 다른 직장 근무시간 합이 월 160시간 이상이면 산정하지 않음 */
  otherJobHours: 160,
} as const;

/** 제36조의2·제36조의3 — 종일 방문요양(장기요양 가족휴가제). */
export const ALL_DAY_HOME_CARE = {
  /** 연간 12일 이내, 월 한도액과 관계없이 */
  daysPerYear: 12,
  /** 1회당 12시간, 2회 이용 = 1일 */
  hoursPerVisit: 12,
  /** 제36조의3제2항제1호 — 1회당 기본 급여비용 */
  baseWon: 98860,
  /** 제2호 — 1회 제공당 가산금, 수급자 부담 없음 */
  extraWon: 78820,
  /** 제3호 — 같은 가정의 수급자 2명을 요양보호사 1명이 돌보면 각 80% */
  twoRecipientsPercent: 80,
} as const;

/**
 * 2025년 종일 방문요양 — 2025년에 시행된 세 판의 제36조의2제1항 "연간 11일 이내", 제36조의3제2항제1호 "1회당 기본 95,960원",
 * 제2호 "1회 제공 당 76,510원을 가산금으로" (본문 글자, 세 판 같음). 두 금액은 2025.1.1. 시행 제2024-295호 일부개정고시 PDF
 * (공단 건강Law 연혁 SEQ_HISTORY=593772 첨부, FILE_SEQ 1966193) 개정문 "… "1회당 기본 95,960원"으로 하고, 같은 항 제2호 중
 * "75,090원"을 "76,510원"으로 …"에도 글자로 있다.
 * 2026.1.1. 시행 제2025-247호 개정문: "제36조의2제1항 중 "11일"을 "12일"로 한다.", "제36조의3제2항제1호 각 목 외의 부분 중
 * "95,960원"을 "98,860원"으로 하고, 같은 항 제2호 중 "76,510원"을 "78,820원"으로 한다." — 두 조문에서 바뀐 글자는 이것뿐이다
 * (2026-12-14 다섯 판 글자 비교). 개정이유 주요내용: 가목 '2026년 급여유형별 급여비용을 고시(안 … 제36조의3 …)', 바목 '장기요양
 * 가족휴가제 확대(안 제36조의2)'.
 */
export const ALL_DAY_HOME_CARE_2025 = {
  daysPerYear: 11,
  baseWon: 95960,
  extraWon: 76510,
} as const;

/** 종일 방문요양 금액 두 가지의 2025년·2026년 비교 — 제36조의3제2항 호 순서. */
export const ALL_DAY_RAISE_ROWS: ReadonlyArray<{ item: string; basis: string; won2025: number; won2026: number }> = [
  {
    item: '종일 방문요양 1회당 기본 급여비용',
    basis: '제36조의3제2항제1호',
    won2025: ALL_DAY_HOME_CARE_2025.baseWon,
    won2026: ALL_DAY_HOME_CARE.baseWon,
  },
  {
    item: '종일 방문요양 1회 제공당 가산금(수급자 부담 없음)',
    basis: '제36조의3제2항제2호',
    won2025: ALL_DAY_HOME_CARE_2025.extraWon,
    won2026: ALL_DAY_HOME_CARE.extraWon,
  },
];

/** 인상률(%) — 인상액 ÷ 2025년 금액을 백분율로, 소수 셋째 자리에서 반올림. 케어브이 계산값(고시에 인상률은 없다). */
export function raisePercentOf(won2025: number, won2026: number): number {
  return Math.round(((won2026 - won2025) * 10000) / won2025) / 100;
}

/** 재가급여 본인부담률(%) — 시행령 제15조의8제1호 */
export const HOME_CARE_COPAY_PERCENT = 15;

/** 방문요양 표가 쓰이는 등급(1~4). 5등급·인지지원등급은 원칙적으로 일반 방문요양을 받지 못한다(제17조⑦, 제2조③). */
export const HOME_CARE_GRADES: ReadonlyArray<Extract<CareGrade, '1' | '2' | '3' | '4'>> = ['1', '2', '3', '4'];

/** 가-7·가-8은 1·2등급만 산정한다(제19조②). 3·4등급의 예외(제19조④⑤ 월 4일)는 표에서 따로 적는다. */
export function codeAllowedForGrade(code: HomeCareCode, grade: CareGrade): boolean {
  if (code === '가-7' || code === '가-8') return grade === '1' || grade === '2';
  return grade === '1' || grade === '2' || grade === '3' || grade === '4';
}

/**
 * 월 한도액을 1회 금액으로 나눈 횟수(소수점 버림) — 가산·다른 재가급여·추가 산정 없이 같은 시간으로만 받을 때.
 * 1일 산정 횟수 제한(가-1~가-6 1일 3회, 가-7·가-8 1일 1회)과 그 달 날수는 따지지 않으므로 페이지에서 함께 밝힌다.
 */
export function visitsWithinLimit(grade: CareGrade, code: HomeCareCode): number | null {
  if (!codeAllowedForGrade(code, grade)) return null;
  return Math.floor(MONTHLY_LIMIT_2026[grade] / homeCareFee(code));
}

export interface HomeCareMonth {
  totalFee: number;
  limit: number;
  /** 월 한도액 안 금액 */
  coveredFee: number;
  /** 한도를 넘어 수급자가 전부 내는 금액(제13조제6항) */
  overLimit: number;
  /** 한도 안 금액의 15%(10원 미만 절사) */
  copayWithinLimit: number;
  insurerShare: number;
  totalCopay: number;
}

/** 같은 분류로 한 달 n회 받을 때의 급여비용·본인부담금. 가산·추가 산정·다른 재가급여는 넣지 않는다. */
export function homeCareMonth(grade: CareGrade, code: HomeCareCode, visits: number): HomeCareMonth {
  if (!Number.isInteger(visits) || visits < 0) throw new RangeError(`횟수는 0 이상의 정수여야 한다: ${visits}`);
  const totalFee = homeCareFee(code) * visits;
  const limit = MONTHLY_LIMIT_2026[grade];
  const coveredFee = Math.min(totalFee, limit);
  const overLimit = totalFee - coveredFee;
  const copayWithinLimit = claimCopay(coveredFee, HOME_CARE_COPAY_PERCENT);
  return {
    totalFee,
    limit,
    coveredFee,
    overLimit,
    copayWithinLimit,
    insurerShare: coveredFee - copayWithinLimit,
    totalCopay: copayWithinLimit + overLimit,
  };
}

/**
 * 원거리교통비용 — 고시 제21조제1항 표(분류번호 거-1~거-7), 방문당 금액(원).
 * 2026-12-16 대조:
 * - 현행 본문 그림(169768525)과 연혁 제2025-247호(160912035)·제2025-115호(153964949) 그림은 흐려 숫자를 가르는 근거로 쓰지 않았다.
 * - 같은 표가 또렷한 자료: 보건복지부가 제2024-295호 게시글(list_no=1484177)에 첨부한 고시 전문 HWPX 안의 그림(491×142),
 *   국가법령정보센터 연혁 2016.1.1. 시행 제2015-202호 ~ 2024.1.1. 시행 제2023-289호의 그림(2016~2021년 판은 손실 없는 BMP).
 *   일곱 칸이 모두 같다(scripts/dist-history-1216.py·dist-check-1216.py — 2016.1.1. 이후 24개 판, 서로 다른 그림 파일 12개).
 * - 그 뒤 개정문 네 개(제2025-27호·제2025-115호·제2025-247호·제2026-189호)에 제21조를 고친 곳이 없고, 다섯 판의 제21조 글자가 같다.
 */
export interface RemoteTravelFeeRow {
  code: string;
  /** "N km 이상" */
  fromKm: number;
  /** "N km 미만" — 거-7은 상한 없음 */
  toKm: number | null;
  /** 방문당 금액(원) */
  won: number;
}

export const REMOTE_TRAVEL_FEES: ReadonlyArray<RemoteTravelFeeRow> = [
  { code: '거-1', fromKm: 5, toKm: 10, won: 3400 },
  { code: '거-2', fromKm: 10, toKm: 15, won: 5100 },
  { code: '거-3', fromKm: 15, toKm: 20, won: 6800 },
  { code: '거-4', fromKm: 20, toKm: 25, won: 8500 },
  { code: '거-5', fromKm: 25, toKm: 30, won: 10200 },
  { code: '거-6', fromKm: 30, toKm: 35, won: 11900 },
  { code: '거-7', fromKm: 35, toKm: null, won: 13600 },
];

/** 거리(km)가 들어가는 표의 행. 5km 미만은 표에 칸이 없어 null. */
export function remoteTravelRow(km: number): RemoteTravelFeeRow | null {
  return REMOTE_TRAVEL_FEES.find((r) => km >= r.fromKm && (r.toKm === null || km < r.toKm)) ?? null;
}

/** 제22조제4항 — 섬지역 안에 방문요양·방문간호 기관이 없으면 거리와 관계없이 1일 15,000원(2026.10.1. 이후 제공분, 그 전은 거-3 금액). */
export const REMOTE_TRAVEL_ISLAND_DAILY = 15000;

/** 제22조제1항제1호 — 별표 1 점수 합계가 7점 이상이면 적용대상. */
export const REMOTE_TRAVEL_MIN_SCORE = 7;

/**
 * 별표 1 「방문요양 및 방문간호 원거리교통비 점수산출 기준」(개정 2020.1.1.) — 1점~5점 칸의 글자.
 * 2026-12-16: 현행 HWP(flSeq=169770177)의 글자를 옮기고 현행 PDF(169770341) 글자와 대조했다. 제2024-295호(148671631)·
 * 제2025-247호(169770681)판의 HWP와 sha256이 같은 파일이다.
 */
export interface RemoteScoreRow {
  factor: string;
  /** 1점, 2점, 3점, 4점, 5점 순서 */
  points: readonly [string, string, string, string, string];
  note?: string;
}

/** 별표 1 제2호 육지지역 */
export const REMOTE_SCORE_LAND: ReadonlyArray<RemoteScoreRow> = [
  {
    factor: '가장 가까운 대중교통수단 이용지점까지의 거리',
    points: ['2km 미만', '2km 이상 3km 미만', '3km 이상 4km 미만', '4km 이상 5km 미만', '5km 이상'],
    note: '방문요양은 6km 이상인 경우, 1km당 1점씩 가산',
  },
  {
    factor: '1일 대중교통 운행횟수(편도)',
    points: ['8회 이상', '6회 이상 8회 미만', '4회 이상 6회 미만', '2회 이상 4회 미만', '1회 이하'],
  },
  {
    factor: '가장 가까운 방문요양(간호)기관까지의 거리',
    points: ['5km 미만', '5km 이상 10km 미만', '10km 이상 15km 미만', '15km 이상 20km 미만', '20km 이상'],
    note: '방문간호는 25km 이상인 경우 5km당 1점씩 가산',
  },
];

/** 별표 1 제1호 섬지역 */
export const REMOTE_SCORE_ISLAND: ReadonlyArray<RemoteScoreRow> = [
  {
    factor: '가장 가까운 육지항구까지의 정기여객선 운항소요시간',
    points: ['1시간 미만', '1시간 이상 2시간 미만', '2시간 이상 3시간 미만', '3시간 이상 4시간 미만', '4시간 이상'],
  },
  {
    factor: '선착장까지의 거리',
    points: ['2km 미만', '2km 이상 3km 미만', '3km 이상 4km 미만', '4km 이상 5km 미만', '5km 이상'],
  },
  {
    factor: '1일 정기여객선 운항횟수',
    points: ['10회 이상', '6회 이상 9회 이하', '3회 이상 6회 미만', '1회 이상 3회 미만', '1회 미만'],
  },
  {
    factor: '가장 가까운 방문요양(간호)기관까지의 거리',
    points: ['6km 미만', '6km 이상 11km 미만', '11km 이상 16km 미만', '16km 이상 21km 미만', '21km 이상'],
  },
];

/**
 * 육지지역 점수 — 세 기준요소의 1~5점과 합계. 5점 칸을 넘는 가산(비고: 방문요양 대중교통 6km 이상 1km당 1점, 방문간호 기관
 * 25km 이상 5km당 1점)은 몇 km부터 1점이 붙는지 문장만으로 정해지지 않아 셈하지 않는다 — 그 구간 값은 오류로 돌려보낸다.
 */
export function landRemoteScore(input: { transitKm: number; transitRunsPerDay: number; agencyKm: number }): {
  points: readonly [number, number, number];
  total: number;
} {
  const { transitKm, transitRunsPerDay, agencyKm } = input;
  if (transitKm >= 6 || agencyKm >= 25) throw new RangeError('비고의 가산 구간은 계산하지 않는다');
  if (!Number.isInteger(transitRunsPerDay) || transitRunsPerDay < 0) throw new RangeError('운행횟수는 0 이상의 정수여야 한다');
  const transit = transitKm < 2 ? 1 : transitKm < 3 ? 2 : transitKm < 4 ? 3 : transitKm < 5 ? 4 : 5;
  const runs = transitRunsPerDay >= 8 ? 1 : transitRunsPerDay >= 6 ? 2 : transitRunsPerDay >= 4 ? 3 : transitRunsPerDay >= 2 ? 4 : 5;
  const agency = agencyKm < 5 ? 1 : agencyKm < 10 ? 2 : agencyKm < 15 ? 3 : agencyKm < 20 ? 4 : 5;
  return { points: [transit, runs, agency], total: transit + runs + agency };
}

/** 원문 출처. 페이지 하단 출처 목록과 구조화 데이터 isBasedOn이 같은 값을 쓴다. */
export const HOME_CARE_SOURCES: ReadonlyArray<{ name: string; url: string }> = [
  {
    name: '장기요양급여 제공기준 및 급여비용 산정방법 등에 관한 고시 (보건복지부고시 제2026-189호, 2026.10.1. 시행) 제2조·제13조~제23조·제36조의2·제36조의3·별표 1',
    url: 'https://www.law.go.kr/행정규칙/장기요양급여제공기준및급여비용산정방법등에관한고시',
  },
  {
    name: '같은 고시 연혁 — 보건복지부고시 제2025-247호(2025.12.30. 발령, 2026.1.1. 시행) 제13조·제18조 표, 제22조제4항(개정 전 글자), 제19조의2·제36조의2·제36조의3 개정(제정·개정문)',
    url: 'https://www.law.go.kr/행정규칙/장기요양급여제공기준및급여비용산정방법등에관한고시/(2025-247,20251230)',
  },
  {
    name: '같은 고시 연혁 — 보건복지부고시 제2024-295호(2024.12.31. 발령, 2025.1.1. 시행) 제18조 표·제19조의2·제36조의2·제36조의3(2025년 방문요양 수가·중증 가산·종일 방문요양)',
    url: 'https://www.law.go.kr/행정규칙/장기요양급여제공기준및급여비용산정방법등에관한고시/(2024-295,20241231)',
  },
  {
    name: '국민건강보험공단 건강Law — 같은 고시 현행(제2026-189호) 전문 PDF(제13조·제18조 표 대조)',
    url: 'https://www.nhis.or.kr/lm/lmxsrv/law/lawDetail.do?SEQ=1637',
  },
  {
    name: '국민건강보험공단 건강Law — 같은 고시 연혁 제2025-247호판(2026.1.1. 시행) 고시 전문 PDF(제18조 표, 제19조의2·제36조의2·제36조의3)',
    url: 'https://www.nhis.or.kr/lm/lmxsrv/law/lawDetail.do?SEQ=1637&SEQ_HISTORY=595646',
  },
  {
    name: '국민건강보험공단 건강Law — 같은 고시 연혁 제2024-295호 일부개정고시 PDF(제18조 표, 제36조의2·제36조의3 개정문, 신·구조문대비표)',
    url: 'https://www.nhis.or.kr/lm/lmxsrv/law/lawDetail.do?SEQ=1637&SEQ_HISTORY=593772',
  },
  {
    name: '보건복지부 — 고시 제2024-295호 게시글 첨부 고시 전문(제21조 원거리교통비용 표, 별표 1)',
    url: 'https://www.mohw.go.kr/board.es?mid=a10409020000&bid=0026&act=view&list_no=1484177',
  },
  {
    name: '보건복지부 — 고시 제2026-189호 게시글 첨부 일부개정고시안(제22조제4항 개정문, 부칙 제2조 적용례)',
    url: 'https://www.mohw.go.kr/board.es?mid=a10409020000&bid=0026&act=view&list_no=1492059',
  },
  {
    name: '가족요양비 지급 및 의사소견서 제출 제외대상 섬·벽지지역 고시 (보건복지부고시 제2026-198호, 2026.10.1. 시행) 제2조·별표 1',
    url: 'https://www.law.go.kr/행정규칙/가족요양비지급및의사소견서제출제외대상섬ㆍ벽지지역고시',
  },
  CLAIM_RULE_SOURCE,
  {
    name: '노인장기요양보험법 시행령 제15조의8(본인부담금)',
    url: 'https://www.law.go.kr/법령/노인장기요양보험법시행령/제15조의8',
  },
  {
    name: '노인장기요양보험법 제40조(본인부담금)',
    url: 'https://www.law.go.kr/법령/노인장기요양보험법/제40조',
  },
];
