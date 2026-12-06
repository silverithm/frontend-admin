/**
 * 방문요양 사회복지사 등 배치 가산 — /ltc/home-care-social-worker-bonus 페이지의 원장.
 *
 * 점수 하나가 틀리면 기관이 받을 금액을 잘못 셈하게 된다. 값을 고칠 때는 반드시 아래 원문을 다시 열어 대조한다.
 * - 「장기요양급여 제공기준 및 급여비용 산정방법 등에 관한 고시」(보건복지부고시 제2026-189호, 2026.10.1. 시행)
 *   제57조(방문요양 사회복지사 등 배치 가산) — 요건·급여관리 업무, 제58조(방문요양 사회복지사 등 배치 가산 금액 등) —
 *   입소자수·기준금액·종사자 직종별 가산점수·서비스유형점수·방문 비율·가산인정 인원수, 제69조의2(방문요양 급여관리 의무).
 *   제58조제1항은 제56조제1항의 '각 호를 제외한 본문'(계산식)을 준용한다. 그 계산식은 국가법령정보센터 본문에 그림으로만
 *   실려 있다(flSeq=169768541, 2026-12-06 sha256 fc43c2dd… 3배 확대로 읽음: "가산금액 = 해당 월 가산 기준금액 ×
 *   [가산점수의 합/입소자수] × 서비스유형점수"). 제53조 가산 유형 표도 그림(169768581)이다.
 *   제57·58·69조의2 자체는 본문 글자다(2026-12-06 notice.txt 532~566·629~631행).
 * - 의무 사회복지사: 노인복지법 시행규칙 [별표 9] 제4호가목 표 방문요양 행 "사회복지사 1명(수급자 15명 이상)"
 *   (PDF flSeq 164709289, sha256 67a9fe2f… — 2026-12-06 받아 5쪽을 그림으로 읽음), 노인장기요양보험법 시행규칙 제23조.
 *
 * 원문만으로 정하지 못한 것 — 이 원장은 계산하지 않는다(페이지에서 원문 문장으로만 안내).
 * - 제58조제4항제2호 "수급자 수 30명 이상부터 … 30명 이하 단위로 1명씩 추가": 30·60·90명 같은 경계에서 몇 명인지
 *   읽는 법이 갈린다(예: 30명을 2명으로 보는지 1명으로 보는지). 그래서 가산인정 인원수 표를 만들지 않는다.
 *   확실한 것은 제1호 "15명 이상 30명 미만 : 1명"뿐이다.
 * - 제58조제1항제3호 단서의 0.2점: '가산인정 인원수가 2명 이상'을 실제 인정된 사람 수로 볼지 규모별 상한으로 볼지
 *   문장만으로는 정해지지 않는다. 실제로 2명이 급여관리를 하고 그 규모에서 2명 이상이 인정되는 경우(예시)만 계산한다.
 * - 제58조제2항의 '수급자수의 90%·80% 이상의 가정': 한 가정에 수급자가 여럿인 경우의 셈은 원문에 없다.
 *   최소 방문 수 표는 수급자 1명 = 가정 1곳으로 놓고 센 값이다.
 *
 * 점수는 0.1점 단위 정수(tenths), 비율은 % 정수로 셈해 부동소수 오차를 막는다.
 */

/** 원문을 마지막으로 대조한 날. 페이지의 "원문 대조"와 구조화 데이터 dateModified로 쓴다. */
export const HOME_CARE_SW_BONUS_VERIFIED_AT = '2026-12-06';

/** 가산 대상 기관의 수급자 수 하한 — 제57조제1항 "수급자수가 15명 이상인 경우". 별표 9 방문요양 사회복지사도 수급자 15명 이상. */
export const MIN_RECIPIENTS = 15;

export type SwBonusRole = 'mandatorySocialWorker' | 'socialWorker' | 'teamLeaderCaregiver' | 'nurse';

/**
 * 종사자 직종별 가산점수(1인당) — 제58조제1항제3호. 0.1점 단위 정수.
 * 가목 "노인복지법 시행규칙 별표9에 따라 수급자 15인 이상 방문요양기관이 의무적으로 배치해야 하는 사회복지사 : 1인당 1.8점"
 * 나목 "팀장급 요양보호사 또는 간호(조무)사는 1인당 1점, 사회복지사는 1.2점"
 */
export const POINTS_PER_PERSON: Readonly<Record<SwBonusRole, number>> = {
  mandatorySocialWorker: 18,
  socialWorker: 12,
  teamLeaderCaregiver: 10,
  nurse: 10,
};

export const SW_ROLE_LABELS: Readonly<Record<SwBonusRole, string>> = {
  mandatorySocialWorker: '별표 9에 따라 의무 배치하는 사회복지사(수급자 15인 이상 방문요양기관)',
  socialWorker: '사회복지사(의무 배치 외)',
  teamLeaderCaregiver: '팀장급 요양보호사',
  nurse: '간호(조무)사',
};

/** 제58조제1항제3호 단서 "가산인정 인원수가 2명 이상인 경우 0.2점을 추가로 산정한다". 0.1점 단위. */
export const TWO_OR_MORE_EXTRA = 2;

/** 서비스유형점수 — 제58조제1항제4호 "서비스유형점수는 1.8점으로 한다". 0.1점 단위. */
export const SERVICE_TYPE_POINTS = 18;

/** 해당 월 가산 기준금액 — 제58조제1항제2호 "급여유형의 급여비용의 합의 85%". */
export const BASE_AMOUNT_PERCENT = 85;

/** 팀장급 요양보호사 — 제11조의2제5항제2호 "요양보호사 실무경력 5년(월 60시간 이상 근무한 기간이 60개월) 이상". */
export const TEAM_LEADER_MONTHS = 60;
export const TEAM_LEADER_MONTHLY_HOURS = 60;

/** 0.1점 단위 정수 → "1.8" */
export function formatPoints(tenths: number): string {
  return (tenths / 10).toFixed(1);
}

/**
 * 급여관리를 한 사람들의 가산점수 합(0.1점 단위) — 제58조제1항제3호.
 * roles는 그 규모에서 가산인정 인원수(제58조제4항) 안에 드는 사람만 넘긴다. 2명 이상이면 단서의 0.2점을 한 번 더한다.
 */
export function pointsSum(roles: ReadonlyArray<SwBonusRole>): number {
  const sum = roles.reduce((total, role) => total + POINTS_PER_PERSON[role], 0);
  return roles.length >= 2 ? sum + TWO_OR_MORE_EXTRA : sum;
}

/**
 * 방문 비율에 따른 가산점수 산정 비율(%) — 제58조제2항.
 * 제1호 모든 수급자의 가정 방문 100%, 제2호 수급자수의 90% 이상 80%, 제3호 80% 이상 50%.
 * 80% 미만은 제2항 각 호에 비율이 없어 null을 돌려준다(이 원장은 그 경우를 계산하지 않는다).
 * visited는 급여관리 업무를 한 가정 수(제57조제3항의 경우 포함), recipients는 제58조제1항제1호의 수급자수.
 */
export function visitRatePercent(visited: number, recipients: number): 100 | 80 | 50 | null {
  if (!Number.isInteger(recipients) || recipients < 1) throw new RangeError(`수급자 수는 1 이상의 정수여야 한다: ${recipients}`);
  if (!Number.isInteger(visited) || visited < 0 || visited > recipients) {
    throw new RangeError(`방문 수는 0 이상 수급자 수 이하의 정수여야 한다: ${visited} / ${recipients}`);
  }
  if (visited === recipients) return 100;
  if (visited * 10 >= recipients * 9) return 80;
  if (visited * 10 >= recipients * 8) return 50;
  return null;
}

/** 수급자 수의 percent% 이상이 되는 가장 작은 방문 수(가정 1곳 = 수급자 1명으로 셈). */
export function minVisits(recipients: number, percent: number): number {
  if (!Number.isInteger(recipients) || recipients < 1) throw new RangeError(`수급자 수는 1 이상의 정수여야 한다: ${recipients}`);
  return Math.ceil((recipients * percent) / 100);
}

export interface VisitThresholdRow {
  recipients: number;
  /** 가산점수 80%가 되는 최소 방문 수(90% 이상) */
  for80: number;
  /** 가산점수 50%가 되는 최소 방문 수(80% 이상) */
  for50: number;
}

export function visitThresholdRows(counts: ReadonlyArray<number>): VisitThresholdRow[] {
  return counts.map((recipients) => ({ recipients, for80: minVisits(recipients, 90), for50: minVisits(recipients, 80) }));
}

/**
 * 가산금액(원) — 제58조제1항이 준용하는 제56조제1항 본문 계산식
 * "가산금액 = 해당 월 가산 기준금액 × [가산점수의 합/입소자수] × 서비스유형점수"
 * - 기준금액 = 가산을 받으려는 급여유형의 수급자별 급여비용 합 × 85%(제58조제1항제2호). 급여비용은 월 한도액 범위 안(제52조제1항).
 * - 입소자수 = 그 급여유형의 급여를 제공한 수급자수(종일 방문요양만 이용한 수급자 제외, 제58조제1항제1호).
 * - 가산점수는 제2항 비율(%)을 곱한 값, 서비스유형점수 1.8점.
 * - 10원 미만 단수는 반올림(제52조제2항).
 * benefitCostSum은 원 단위 정수, pointsTenths는 0.1점 단위 정수, ratePercent는 100·80·50.
 */
export function swBonusAmountWon(benefitCostSum: number, pointsTenths: number, recipients: number, ratePercent: number): number {
  if (!Number.isInteger(benefitCostSum) || benefitCostSum < 0) throw new RangeError(`급여비용 합은 0 이상의 정수(원)여야 한다: ${benefitCostSum}`);
  if (!Number.isInteger(recipients) || recipients < 1) throw new RangeError(`수급자 수는 1 이상의 정수여야 한다: ${recipients}`);
  // 합 × 85/100 × (점수/10 × 비율/100) / 수급자 × 18/10 = 합 × 85 × 점수 × 비율 × 18 / (1,000,000 × 수급자)
  const numerator = benefitCostSum * BASE_AMOUNT_PERCENT * pointsTenths * ratePercent * SERVICE_TYPE_POINTS;
  const denominator = 1_000_000 * recipients;
  return Math.floor((numerator + 5 * denominator) / (10 * denominator)) * 10;
}

/**
 * 의무 사회복지사 1명(1.8점)이 모든 가정을 방문한 달의 가산금액을 수급자 1인당 평균 급여비용으로 본 값.
 * 계산식에서 수급자 수가 약분되므로 평균 × 0.85 × 1.8 × 1.8 = 평균 × 2.754 (수급자 15명 이상 30명 미만, 가산인정 인원수 1명).
 */
export function amountByAverageCost(averageCost: number): number {
  return swBonusAmountWon(averageCost * MIN_RECIPIENTS, POINTS_PER_PERSON.mandatorySocialWorker, MIN_RECIPIENTS, 100);
}

export interface SwBonusSource {
  name: string;
  url: string;
}

export const SW_BONUS_SOURCES: ReadonlyArray<SwBonusSource> = [
  {
    name: '장기요양급여 제공기준 및 급여비용 산정방법 등에 관한 고시 (보건복지부고시 제2026-189호, 2026.10.1. 시행) 제6조·제11조의2·제11조의4·제11조의8·제13조·제17조·제21조·제22조·제36조의2·제48조·제49조·제51조·제52조·제53조·제54조·제56조·제57조·제58조·제67조·제69조의2',
    url: 'https://www.law.go.kr/행정규칙/장기요양급여제공기준및급여비용산정방법등에관한고시',
  },
  {
    name: '노인복지법 시행규칙 [별표 9] 재가노인복지시설의 시설기준 및 직원배치기준 — 제4호가목 방문요양: 사회복지사 1명(수급자 15명 이상), 요양보호사 15명 이상(농어촌지역 5명 이상)',
    url: 'https://www.law.go.kr/법령/노인복지법시행규칙',
  },
  {
    name: '노인장기요양보험법 시행규칙 제23조(장기요양기관 지정기준 등) 제2항제1호 — 재가급여를 제공하려는 자: 「노인복지법 시행규칙」 별표 9에 따른 시설 및 인력',
    url: 'https://www.law.go.kr/법령/노인장기요양보험법시행규칙',
  },
];
