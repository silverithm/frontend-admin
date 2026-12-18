/**
 * 인력배치기준 위반 감액 — /ltc/staffing-violation-reduction 페이지의 원장.
 *
 * 점수 하나가 틀리면 기관이 그달 감액을 잘못 셈하게 된다. 값을 고칠 때는 반드시 아래 원문을 다시 열어 대조한다.
 * - 「장기요양급여 제공기준 및 급여비용 산정방법 등에 관한 고시」(보건복지부고시 제2026-189호, 2026.10.1. 시행)
 *   제66조제1항 "시설급여기관, 주ㆍ야간보호기관 및 단기보호기관이 제48조의 인력배치기준을 위반하여 운영한 경우, 감액은
 *   위반기간 동안의 급여비용을 다음 식에 따라 산정하고 구체적인 사항은 다음 각 호와 같다."
 *   식·표 세 개는 본문 그림뿐이라 2026-12-07에 내려받아 3배(숫자 칸은 8배) 확대해 칸마다 읽었다.
 *   - 계산식 그림 flSeq 169768593(460×32 GIF): "감액 = (해당 감산 기준금액) × (직종별 감산점수의 합/입소자 수) × 감산유형점수"
 *   - 제3호 표 그림 169768545(466×80): 직종별 결원수 0.1명 ~ 0.2명 0.3점, 0.3명 ~ 0.5명 1점, 1명 3점,
 *     표 아래 "※직종별 결원수 = 배치의무인원수 − 근무인원수"
 *   - 제4호 표 그림 169768547(436×173): 주야간보호 10명 미만 1.2점·10명 이상 50명 미만 1.5점·50명 이상 2점,
 *     단기보호 1.5점, 노인요양공동생활가정 1점, 노인요양시설 30명 미만 1점·30명 이상 50명미만 1.2점·
 *     50명 이상 70명 미만 1.4점·70명 이상 1.6점. 흐린 숫자는 화소로 갈랐다 — '10명'의 1은 '30명'의 3과 폭이 다르고,
 *     1.6점의 6은 윗부분 오른쪽이 열려 있다(8은 닫힘).
 *   연혁 제2025-247호판(admRulSeq=2100000271110, 2026.1.1. 시행)의 같은 그림 160918683·160918685·160918687도
 *   받아 읽었다 — 같은 값. 국민건강보험공단 건강Law의 현행 고시 전문 PDF(2026-11-18 받음) 87~88쪽에 그림으로 실린
 *   표를 300dpi로 바꿔 읽어도 같다. 두 판의 제44조·제47조~제52조·제54조·제63조~제67조 글자는 공백을 빼면 같다.
 * - 같은 고시 제47조(입소자 수), 제48조(인력배치기준 — 규칙 제23조, 반올림·0.5 미만 1명), 제49조(월 기준 근무시간),
 *   제51조제3항제2호(감액산정 근무인원 소수 처리), 제52조(월 한도액 범위·10원 미만 반올림·적용 제외 달),
 *   제54조제3항(가산 미적용), 제63조, 제64조(감액 합 50%), 제66조제2항~제5항, 제67조(특례).
 *
 * 문장만으로 정해지지 않아 이 원장이 정한 것(페이지에 밝힌다)
 * - 결원이 1명을 넘을 때 "결원수별 감산점수를 합산"을 1명마다 3점 + 남은 소수 결원의 점수로 셈한다(1.5명 = 3 + 1 = 4점).
 * - 결원의 소수 부분이 0.6~0.9명인 경우는 표에 없다. 감액용 근무인원(제51조제3항제2호: 소수 첫째 자리가 4 이하면 버림)은
 *   정수이거나 소수 첫째 자리가 5~9라서 결원의 소수 부분은 0 또는 0.1~0.5만 생긴다 — 그 밖의 값은 오류로 막는다.
 * - 제3항 연속 위반 배수를 직종별 점수에 곱한 뒤 버리는지, 합에 곱한 뒤 버리는지는 정해져 있지 않다. 배수 함수는 점수 하나를
 *   받으므로 페이지 예시는 위반 직종이 하나일 때만 쓴다.
 * - 감액의 끝수 — 고시는 "가산 또는 감액으로 산출된 금액에 10원 미만의 단수가 있을 때에는 반올림"(제52조제2항)만 적는다.
 *   2026-12-18: 「장기요양급여비용 청구 및 심사·지급업무 처리기준」(보건복지부고시 제2026-113호, 2026.5.14. 시행) 본문과
 *   별첨 1 작성요령(PDF·HWPX — 12-17에 받은 파일과 sha 같음)을 읽었다.
 *   · 제11조제1항: 동일 수급자에 대한 청구명세서는 월별로 통합하여 작성. 제2항: 등급·본인부담률 등이 바뀌면 구분 작성.
 *   · 별첨 1 버목: 주·야간보호 및 입소시설급여 명세서의 '감산점수'(제66조 직종별 감산점수의 합), '감산비율'(제65·68·75조에
 *     따라 감액된 비율의 합), '최대감액적용'(제64조로 50%를 산정한 경우 "Y").
 *   · 별첨 1 서목 1): 산정총액 = 서비스 분류코드별 단가에 제20조·제33조·제5장제3절 감액산정 기준으로 산출된 산정금액의
 *     소계를 합산. 3): 본인부담금 = 산정총액 × 본인부담률에서 10원 미만 절사.
 *   · 제14조 단서: "급여비용 가산 및 감액산정에 따라 산출된 유형별 금액(소수점 이하 금액은 계산하지 아니한다.)의 합산금액
 *     … 10원 미만의 끝수가 있을 때에는 반올림 한다."
 *   · 제26조제3항: 공단이 지급할 장기요양급여비용은 "청구명세서 별로 끝수처리 한다."
 *   그래서 감액은 수급자별 명세서(등급 등이 바뀌면 나뉜 명세서마다)의 산정총액에 반영된다. 그러나 감액의 반올림(제14조 단서·
 *   고시 제52조제2항)에서 '유형별 금액의 합산금액'을 수급자별 감산 기준금액마다 보는지, 명세서나 더 큰 합계로 보는지는 문장만으로
 *   정해지지 않는다(2026-12-18 독립 대조 지적 — '끝수도 명세서마다 처리'는 과한 단정이라 쓰지 않는다). reductionWon은 과정을
 *   보이려고 급여비용 합에 감액률을 한 번 곱해 반올림하고, 페이지 예시는 끝전이 생기지 않는 금액으로 골랐다.
 */

/** 원문을 마지막으로 대조한 날. 페이지의 "원문 대조"와 구조화 데이터 dateModified로 쓴다. */
export const STAFFING_VIOLATION_VERIFIED_AT = '2026-12-07';

/** 제66조제1항제2호 — 감액을 적용하는 9개 직종(원문 순서). */
export const PENALTY_JOB_TYPES: ReadonlyArray<string> = [
  '시설장',
  '요양보호사',
  '간호(조무)사',
  '사회복지사',
  '물리(작업)치료사',
  '영양사',
  '조리원',
  '위생원',
  '보조원(운전사)',
];

export interface ShortfallScoreRow {
  /** 고시 표의 칸 글자 */
  label: string;
  /** 결원 하한(0.1명 단위 정수, 이상) */
  fromTenths: number;
  /** 결원 상한(0.1명 단위 정수, 이하) */
  toTenths: number;
  /** 감산점수(0.1점 단위 정수) */
  scoreTenths: number;
}

/** 제66조제1항제3호 표(그림 flSeq 169768545) — 표의 행 순서 그대로. */
export const SHORTFALL_SCORE_ROWS: ReadonlyArray<ShortfallScoreRow> = [
  { label: '0.1명 ~ 0.2명', fromTenths: 1, toTenths: 2, scoreTenths: 3 },
  { label: '0.3명 ~ 0.5명', fromTenths: 3, toTenths: 5, scoreTenths: 10 },
  { label: '1명', fromTenths: 10, toTenths: 10, scoreTenths: 30 },
];

export type ViolationFacilityKind = 'daycare' | 'shortTerm' | 'groupHome' | 'nursingHome';

export interface TypeScoreRow {
  kind: ViolationFacilityKind;
  /** 표의 급여유형 칸 */
  kindLabel: string;
  /** 표의 규모 칸(규모 구분이 없으면 null) */
  sizeLabel: string | null;
  /** 입소자 수 하한(이상) */
  minResidents: number;
  /** 입소자 수 상한(미만). 상한이 없으면 null */
  belowResidents: number | null;
  /** 감산유형점수(0.1점 단위 정수) */
  typeScoreTenths: number;
}

/** 제66조제1항제4호 표(그림 flSeq 169768547) — 표의 행 순서 그대로. 규모는 제47조에 따른 입소자 수. */
export const TYPE_SCORE_ROWS: ReadonlyArray<TypeScoreRow> = [
  { kind: 'daycare', kindLabel: '주·야간보호', sizeLabel: '10명 미만', minResidents: 0, belowResidents: 10, typeScoreTenths: 12 },
  { kind: 'daycare', kindLabel: '주·야간보호', sizeLabel: '10명 이상 50명 미만', minResidents: 10, belowResidents: 50, typeScoreTenths: 15 },
  { kind: 'daycare', kindLabel: '주·야간보호', sizeLabel: '50명 이상', minResidents: 50, belowResidents: null, typeScoreTenths: 20 },
  { kind: 'shortTerm', kindLabel: '단기보호', sizeLabel: null, minResidents: 0, belowResidents: null, typeScoreTenths: 15 },
  { kind: 'groupHome', kindLabel: '노인요양공동생활가정', sizeLabel: null, minResidents: 0, belowResidents: null, typeScoreTenths: 10 },
  { kind: 'nursingHome', kindLabel: '노인요양시설', sizeLabel: '30명 미만', minResidents: 0, belowResidents: 30, typeScoreTenths: 10 },
  { kind: 'nursingHome', kindLabel: '노인요양시설', sizeLabel: '30명 이상 50명 미만', minResidents: 30, belowResidents: 50, typeScoreTenths: 12 },
  { kind: 'nursingHome', kindLabel: '노인요양시설', sizeLabel: '50명 이상 70명 미만', minResidents: 50, belowResidents: 70, typeScoreTenths: 14 },
  { kind: 'nursingHome', kindLabel: '노인요양시설', sizeLabel: '70명 이상', minResidents: 70, belowResidents: null, typeScoreTenths: 16 },
];

function assertCount(name: string, value: number, min: number): void {
  if (!Number.isInteger(value) || value < min) throw new RangeError(`${name}은(는) ${min} 이상의 정수여야 한다: ${value}`);
}

/** 급여유형·입소자 수(제47조)에 해당하는 감산유형점수(0.1점 단위 정수). */
export function typeScoreTenthsFor(kind: ViolationFacilityKind, residents: number): number {
  assertCount('입소자 수', residents, 1);
  const row = TYPE_SCORE_ROWS.find(
    (r) => r.kind === kind && residents >= r.minResidents && (r.belowResidents === null || residents < r.belowResidents),
  );
  if (!row) throw new Error(`표에 없는 급여유형: ${kind}`);
  return row.typeScoreTenths;
}

/**
 * 감액산정용 근무인원(0.1명 단위 정수) — 제51조.
 * - 월 기준 근무시간 이상 일한 직원은 1명씩(제1항).
 * - 그보다 적게 일한 같은 직종 직원들의 근무시간 합 ÷ 월 기준 근무시간은 "소수점 둘째자리는 버리고, 소수점 첫째자리가
 *   4 이하인 경우 소수점 첫째자리는 버림"(제3항제2호).
 * 근무시간은 분 단위까지 받는다(정수 분이 아니면 오류).
 */
export function penaltyHeadcountTenths(hours: ReadonlyArray<number>, standardHours: number): number {
  assertCount('월 기준 근무시간', standardHours, 1);
  const standardMinutes = standardHours * 60;
  let full = 0;
  let partMinutes = 0;
  for (const h of hours) {
    const minutes = Math.round(h * 60);
    if (Math.abs(minutes - h * 60) > 1e-6 || minutes < 0) throw new RangeError(`근무시간은 0 이상, 분 단위여야 한다: ${h}`);
    if (minutes >= standardMinutes) full += 1;
    else partMinutes += minutes;
  }
  const partTenths = Math.floor((partMinutes * 10) / standardMinutes); // 둘째 자리 이하 버림
  const kept = partTenths % 10 <= 4 ? partTenths - (partTenths % 10) : partTenths;
  return full * 10 + kept;
}

/** 직종별 결원(0.1명 단위 정수) = 배치의무인원수 − 근무인원수(표 아래 ※). 기준을 채웠으면 0. */
export function shortfallTenths(requiredCount: number, headcountTenths: number): number {
  assertCount('배치의무인원수', requiredCount, 0);
  assertCount('근무인원(0.1명 단위)', headcountTenths, 0);
  return Math.max(0, requiredCount * 10 - headcountTenths);
}

/**
 * 한 직종의 결원에 따른 감산점수(0.1점 단위 정수) — 제66조제1항제3호.
 * 1명마다 3점, 남은 소수 결원은 0.1~0.2명 0.3점·0.3~0.5명 1점을 더한다("결원수별 감산점수를 합산").
 */
export function shortfallScoreTenths(shortfall: number): number {
  assertCount('결원(0.1명 단위)', shortfall, 0);
  const whole = Math.floor(shortfall / 10);
  const rest = shortfall % 10;
  const row = SHORTFALL_SCORE_ROWS.find((r) => r.fromTenths <= rest && rest <= r.toTenths);
  if (rest !== 0 && !row) {
    throw new RangeError(
      `결원의 소수 부분 0.${rest}명은 표에 없다 — 감액용 근무인원(제51조제3항제2호)으로 센 결원에서는 생기지 않는다`,
    );
  }
  const oneScore = SHORTFALL_SCORE_ROWS[SHORTFALL_SCORE_ROWS.length - 1].scoreTenths; // 1명 3점
  return whole * oneScore + (rest === 0 ? 0 : row!.scoreTenths);
}

/** 제66조제3항 — 2개월 이상 연속 위반 시 감산점수 배수(0.1배 단위 정수): 입소자 30명 미만 1.2배, 30명 이상 1.5배. */
export function consecutiveMultiplierTenths(residents: number): number {
  assertCount('입소자 수', residents, 1);
  return residents < 30 ? 12 : 15;
}

/** 감산점수 하나에 연속 위반 배수를 곱하고 "소수점 둘째자리 이하는 절사"(0.1점 단위 정수). */
export function consecutiveScoreTenths(scoreTenths: number, residents: number): number {
  assertCount('감산점수(0.1점 단위)', scoreTenths, 0);
  return Math.floor((scoreTenths * consecutiveMultiplierTenths(residents)) / 10);
}

/** 감액률 표시 — 감산점수의 합 × 감산유형점수 ÷ 입소자 수를 %로, 0.01% 단위 반올림("18%", "7.35%"). */
export function reductionPercentLabel(scoreSumTenths: number, typeScoreTenths: number, residents: number): string {
  assertCount('감산점수의 합(0.1점 단위)', scoreSumTenths, 0);
  assertCount('감산유형점수(0.1점 단위)', typeScoreTenths, 1);
  assertCount('입소자 수', residents, 1);
  // (s/10) × (t/10) ÷ n × 100% = s × t ÷ n (%) → 0.01% 단위는 s × t × 100 ÷ n
  const hundredths = Math.floor((2 * scoreSumTenths * typeScoreTenths * 100 + residents) / (2 * residents));
  const text = (hundredths / 100).toFixed(2).replace(/\.?0+$/, '');
  return `${text}%`;
}

/**
 * 감액 금액 = 급여비용 합 × (감산점수의 합 ÷ 입소자 수) × 감산유형점수. 10원 미만 단수는 반올림(제52조제2항).
 * cost는 감액을 적용하는 급여비용(월 한도액 범위 안, 제52조제1항)의 합, 원 단위 정수.
 */
export function reductionWon(cost: number, scoreSumTenths: number, typeScoreTenths: number, residents: number): number {
  assertCount('급여비용', cost, 0);
  assertCount('감산점수의 합(0.1점 단위)', scoreSumTenths, 0);
  assertCount('감산유형점수(0.1점 단위)', typeScoreTenths, 1);
  assertCount('입소자 수', residents, 1);
  const num = cost * scoreSumTenths * typeScoreTenths; // 원 × 100 × 입소자 수
  const den = 100 * residents;
  if (!Number.isSafeInteger(num)) throw new RangeError('금액이 너무 크다');
  return Math.floor((2 * num + 10 * den) / (20 * den)) * 10;
}

export interface StaffingViolationSource {
  name: string;
  url: string;
}

export const STAFFING_VIOLATION_SOURCES: ReadonlyArray<StaffingViolationSource> = [
  {
    name: '장기요양급여 제공기준 및 급여비용 산정방법 등에 관한 고시 (보건복지부고시 제2026-189호, 2026.10.1. 시행) 제44조·제47조~제52조·제54조·제63조~제67조',
    url: 'https://www.law.go.kr/행정규칙/장기요양급여제공기준및급여비용산정방법등에관한고시',
  },
  {
    name: '노인장기요양보험법 시행규칙 제23조(장기요양기관 지정기준 등) — 고시 제48조가 말하는 "규칙 제23조"의 인력배치기준',
    url: 'https://www.law.go.kr/법령/노인장기요양보험법시행규칙',
  },
  {
    name: '같은 고시 연혁 — 보건복지부고시 제2025-247호(2025.12.30. 발령, 2026.1.1. 시행) 제66조 식·표',
    url: 'https://www.law.go.kr/행정규칙/장기요양급여제공기준및급여비용산정방법등에관한고시/(2025-247,20251230)',
  },
  {
    name: '국민건강보험공단 건강Law — 같은 고시 현행(제2026-189호) 전문 PDF(제66조 식·표 대조)',
    url: 'https://www.nhis.or.kr/lm/lmxsrv/law/lawDetail.do?SEQ=1637',
  },
  {
    name: '장기요양급여비용 청구 및 심사·지급업무 처리기준 (보건복지부고시 제2026-113호, 2026.5.14. 시행) 제11조·제14조(끝수계산)·제26조제3항, 별첨 1 청구서·청구명세서 작성요령(감산점수·감산비율·최대감액적용, 산정총액·본인부담금)',
    url: 'https://www.law.go.kr/행정규칙/장기요양급여비용청구및심사ㆍ지급업무처리기준',
  },
];
