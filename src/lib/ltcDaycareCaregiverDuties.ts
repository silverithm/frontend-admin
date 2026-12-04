/**
 * 주간보호센터(주·야간보호) 요양보호사 업무 범위 — /ltc/daycare-caregiver-duties 페이지의 원장.
 *
 * 이 페이지는 숫자보다 문장이 많다. 문장 하나가 원문과 어긋나면 기관이 요양보호사에게 시켜도 되는 일을 잘못 알게 된다.
 * 값이나 문장을 고칠 때는 반드시 아래 원문을 다시 열어 대조한다(2026-12-04에 모두 다시 받아 읽었다).
 * - 노인복지법 제39조의2제1항(요양보호사 — 신체활동 또는 가사활동 지원 등의 업무), 부칙 <법률 제9964호, 2010.1.25.> 제3항
 *   (종전 요양보호사 1급·2급 자격증 취득자는 요양보호사 자격증을 취득한 것으로 본다)
 * - 노인복지법 시행규칙 [별표 9] <개정 2021. 6. 30.> 제3호(자격기준 — 요양보호사는 급수 없이 '법에 따른 요양보호사 자격증 소지자'),
 *   제4호가목 표·비고 2~7(비고 7 조리원 예외는 영양사·조리원 소속 업체 또는 병설 사회복지시설에 위탁할 때만), 나목, 라목(겸직 금지),
 *   마목, 제5호나목5)·6), 제6호나목3)·4)
 *   (PDF flSeq 164709289 — 2026-11-16에 받은 파일과 cmp 동일, 6·7쪽을 그림으로 바꿔 눈으로 읽음)
 * - 노인장기요양보험법 제2조제5호(장기요양요원), 제23조제1항제1호라목·제2항, 제28조의2(급여외행위), 제35조의4(장기요양요원의 보호),
 *   제37조제1항제1호의2
 * - 같은 법 시행령 제11조제1항제4호(주·야간보호 장기요양요원의 범위), 제11조의2(요양보호사 보수교육), 제14조의4제1항·제4항
 * - 같은 법 시행규칙 제11조의3제1항·제3항(보수교육 면제 — 자격시험 합격 2년 미만), 제18조(장기요양급여제공기록지),
 *   제23조제2항제1호, 제27조의3제1항·제3항
 * - 「장기요양급여 제공기준 및 급여비용 산정방법 등에 관한 고시」(보건복지부고시 제2026-189호, 2026.10.1. 시행)
 *   제3조제2항, 제6조제1항·제4항제1호·제5항, 제7조, 제8조제2항, 제9조, 제11조의5제1항, 제11조의6, 제11조의7, 제30조, 제31조제2항,
 *   제32조제10항, 제34조제1항·제4항, 제35조, 제48조제2항, 제51조제2항·제5항, 제62조제1항제4호
 *   (국가법령정보센터 본문 글자 — 이 조문들에는 그림 표가 없다. 공단 건강Law 현행 고시 전문 PDF 글자와도 같다)
 *   제51조는 근무인원수 산정방법(제5장 가산·감액, 제48조제2항으로 인력배치기준 근무인원 계산에도 쓰임)이다. 제2항의 '일부 수행'을
 *   신고 직종 근무로 보는 규정을 '그 일을 해도 된다'는 일반 명제로 옮기지 않는다. 어디까지가 일부 수행인지는 원문에 없다.
 *
 * 고시 제30조는 기관이 제공할 급여를 정할 뿐, 각 일을 어느 직종이 맡는지는 대부분 정하지 않는다. 직종을 정한 문장(목욕 몸 씻기,
 * 인지활동형 프로그램, 신체활동 지원서비스)만 '누가'를 적고, 나머지는 기관의 의무로 옮긴다.
 */

/** 원문을 마지막으로 대조한 날. 페이지의 "원문 대조"와 구조화 데이터 dateModified로 쓴다. */
export const DAYCARE_DUTIES_VERIFIED_AT = '2026-12-04';

/** 선임 요양보호사를 둘 수 있는 주·야간보호기관 이용자 수 — 고시 제11조의6제1항제2호 "이용자 수 35명 이상". */
export const SENIOR_MIN_USERS = 35;

/** 선임 요양보호사 근무 경력 — 제11조의6제1항제2호 "주ㆍ야간보호기관에서 60개월(월 120시간 이상) 이상 근무한 자". */
export const SENIOR_MIN_MONTHS = 60;
export const SENIOR_MONTH_MIN_HOURS = 120;

/** 선임 요양보호사 수당 — 제11조의7제1항 "선임 요양보호사 1명당 월 150,000원". */
export const SENIOR_ALLOWANCE_WON = 150_000;

/** 주·야간보호 목욕서비스 가산 — 제35조제1항 "해당 수급자당 주 1회에 한하여 3,000원". */
export const BATH_ADDON_WON = 3_000;

/** 인지활동형 프로그램 1회 시간 — 제30조제7항 "1회 60분 이상". */
export const PROGRAM_MIN_MINUTES = 60;

/** 1~4등급 치매수급자 인지활동형 프로그램 — 제30조제5항 "주 3회 또는 월 12회 이상 제공하도록 노력". */
export const DEMENTIA_PROGRAM_PER_WEEK = 3;
export const DEMENTIA_PROGRAM_PER_MONTH = 12;

/** 표준급여제공시간 — 제30조제2항 "08시부터 22시까지". 24시 이후 보호 금지, 24시간 이상 보호 금지(제4항). */
export const STANDARD_HOURS = { from: 8, to: 22 } as const;

/** 1회 13시간 초과 제공 시 급여제공기록지에 동의 내용과 요청사유 기재 — 제30조제8항. */
export const LONG_STAY_RECORD_HOURS = 13;

/** 요양보호사 보수교육 — 시행령 제11조의2제2항제2호 "매 2년마다 8시간 이상". */
export const CONTINUING_EDU = { everyYears: 2, minHours: 8 } as const;

/** 보수교육 비용 산정 — 고시 제11조의5제1항(방문요양 또는 방문목욕 기관 요양보호사가 대면 교육으로 이수한 경우만) "1회 95,000원". */
export const HOME_VISIT_EDU_WON = 95_000;

/** 경력 요건(이용자 35명 이상 기관 + 주·야간보호기관 60개월 이상)을 채우는지 — 승급교육 이수는 따로 확인한다(제11조의6제1항). */
export function seniorCareerEligible(users: number, qualifyingMonths: number): boolean {
  if (!Number.isInteger(users) || users < 0) throw new RangeError(`이용자 수는 0 이상의 정수여야 한다: ${users}`);
  if (!Number.isInteger(qualifyingMonths) || qualifyingMonths < 0) {
    throw new RangeError(`근무 개월 수는 0 이상의 정수여야 한다: ${qualifyingMonths}`);
  }
  return users >= SENIOR_MIN_USERS && qualifyingMonths >= SENIOR_MIN_MONTHS;
}

/** 선임 요양보호사 수당 산정인원 수 — 제11조의7제3항제2호 "이용자 수 35명 이상의 주ㆍ야간보호기관 : 이용자 35명마다 1명". */
export function seniorAllowanceSlots(users: number): number {
  if (!Number.isInteger(users) || users < 0) throw new RangeError(`이용자 수는 0 이상의 정수여야 한다: ${users}`);
  return users < SENIOR_MIN_USERS ? 0 : Math.floor(users / SENIOR_MIN_USERS);
}

export interface SeniorBand {
  from: number;
  to: number;
  slots: number;
}

/** 산정인원 수가 같은 이용자 수 구간 — 35명부터 maxUsers까지. */
export function seniorAllowanceBands(maxUsers: number): SeniorBand[] {
  const bands: SeniorBand[] = [];
  for (let users = SENIOR_MIN_USERS; users <= maxUsers; users += 1) {
    const slots = seniorAllowanceSlots(users);
    const last = bands[bands.length - 1];
    if (last && last.slots === slots) last.to = users;
    else bands.push({ from: users, to: users, slots });
  }
  return bands;
}

export interface DutiesSource {
  name: string;
  url: string;
}

export const DAYCARE_DUTIES_SOURCES: ReadonlyArray<DutiesSource> = [
  {
    name: '노인복지법 시행규칙 [별표 9] 재가노인복지시설의 시설기준 및 직원배치기준 (제29조제1항 관련) — 제3호, 제4호가목 표·비고 2~7, 라목, 마목, 제5호나목5)·6), 제6호나목3)·4)',
    url: 'https://www.law.go.kr/법령/노인복지법시행규칙',
  },
  {
    name: '노인복지법 제39조의2(요양보호사의 직무ㆍ자격증의 교부 등), 부칙 <법률 제9964호, 2010. 1. 25.> 제3항',
    url: 'https://www.law.go.kr/법령/노인복지법',
  },
  {
    name: '노인장기요양보험법 제2조, 제23조, 제28조의2(급여외행위의 제공 금지), 제35조의4(장기요양요원의 보호), 제37조',
    url: 'https://www.law.go.kr/법령/노인장기요양보험법',
  },
  {
    name: '노인장기요양보험법 시행령 제11조(장기요양급여 종류별 장기요양요원의 범위), 제11조의2(장기요양요원 중 요양보호사의 보수교육), 제14조의4',
    url: 'https://www.law.go.kr/법령/노인장기요양보험법시행령',
  },
  {
    name: '노인장기요양보험법 시행규칙 제11조의3(보수교육의 면제 대상 및 교육비용 등), 제18조(장기요양급여의 기록 등), 제23조, 제27조의3(장기요양요원의 보호)',
    url: 'https://www.law.go.kr/법령/노인장기요양보험법시행규칙',
  },
  {
    name: '장기요양급여 제공기준 및 급여비용 산정방법 등에 관한 고시 (보건복지부고시 제2026-189호, 2026.10.1. 시행) 제3조·제6조~제9조·제11조의5~제11조의7·제30조~제32조·제34조·제35조·제48조·제51조·제62조',
    url: 'https://www.law.go.kr/행정규칙/장기요양급여제공기준및급여비용산정방법등에관한고시',
  },
];
