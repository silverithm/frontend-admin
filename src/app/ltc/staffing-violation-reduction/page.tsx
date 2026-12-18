import { Metadata } from 'next';
import Link from 'next/link';
import { Fragment } from 'react';
import {
  LtcBlock,
  LtcFaq,
  LtcPage,
  LtcRelated,
  LtcSources,
  buildLtcFaqJsonLd,
  type LtcFaqItem,
} from '@/components/ltc/LtcParts';
import {
  PENALTY_JOB_TYPES,
  SHORTFALL_SCORE_ROWS,
  STAFFING_VIOLATION_SOURCES,
  STAFFING_VIOLATION_VERIFIED_AT,
  TYPE_SCORE_ROWS,
  consecutiveScoreTenths,
  penaltyHeadcountTenths,
  reductionPercentLabel,
  reductionWon,
  shortfallScoreTenths,
  shortfallTenths,
  typeScoreTenthsFor,
  type ViolationFacilityKind,
} from '@/lib/ltcStaffingViolation';
import { OG_IMAGES, SITE_URL, buildBreadcrumbJsonLd, jsonLdScriptProps } from '@/lib/seo';

const PATH = '/ltc/staffing-violation-reduction';
const URL = `${SITE_URL}${PATH}`;
const TITLE = '인력배치기준 위반 감액';
const DESCRIPTION =
  '요양원·주간보호센터·단기보호기관이 인력배치기준을 못 지키면 감산 기준금액 × (직종별 감산점수의 합 ÷ 입소자 수) × 감산유형점수만큼 감액합니다. 결원 1명 3점·0.3~0.5명 1점·0.1~0.2명 0.3점, 감산유형점수, 연속 위반 1.2·1.5배, 퇴사 특례를 고시 제66·67조 원문과 대조해 정리했습니다.';

const won = (amount: number) => `${amount.toLocaleString('ko-KR')}원`;
/** 0.1 단위 정수 → "3.6" / "3" */
const tenthsText = (tenths: number) => (tenths % 10 === 0 ? String(tenths / 10) : (tenths / 10).toFixed(1));

// 결원이 생기는 모양 — 배치의무인원 4명, 월 기준 근무시간 160시간(근무가능일 20일)인 달, 전일 근무 3명 + 단시간 근무자들
const SHAPE = { required: 4, standardHours: 160, fullTime: [160, 160, 160] };
const SHAPE_PART_SUMS: ReadonlyArray<number> = [152, 136, 120, 96, 80, 79, 40, 0];
const shapeRow = (partSum: number) => {
  const headcount = penaltyHeadcountTenths(partSum > 0 ? [...SHAPE.fullTime, partSum] : SHAPE.fullTime, SHAPE.standardHours);
  const shortfall = shortfallTenths(SHAPE.required, headcount);
  return { partSum, headcount, shortfall, score: shortfallScoreTenths(shortfall) };
};

// 입소자 수별 감액률 표
const RATE_TABLES: ReadonlyArray<{ kind: ViolationFacilityKind; label: string; residents: ReadonlyArray<number> }> = [
  { kind: 'daycare', label: '주·야간보호', residents: [9, 10, 15, 20, 25, 30, 40, 49, 50, 60, 80] },
  { kind: 'nursingHome', label: '노인요양시설(요양원)', residents: [29, 30, 40, 49, 50, 60, 69, 70, 100] },
];
const RATE_SCORES: ReadonlyArray<{ tenths: number; label: string }> = [
  { tenths: 3, label: '0.3점(결원 0.1~0.2명)' },
  { tenths: 10, label: '1점(결원 0.3~0.5명)' },
  { tenths: 30, label: '3점(결원 1명)' },
];

// 예시 1 — 주·야간보호 입소자 25명, 요양보호사 배치의무인원 4명·근무인원 3명, 그달 급여비용 합 3,000만 원
const EX1 = { residents: 25, required: 4, cost: 30_000_000 };
const EX1_TYPE = typeScoreTenthsFor('daycare', EX1.residents);
const EX1_SHORT = shortfallTenths(EX1.required, penaltyHeadcountTenths([160, 160, 160], 160));
const EX1_SCORE = shortfallScoreTenths(EX1_SHORT);
const EX1_WON = reductionWon(EX1.cost, EX1_SCORE, EX1_TYPE, EX1.residents);

// 예시 2 — 같은 기관, 단시간 요양보호사 2명이 60시간씩(합 120시간), 월 기준 근무시간 160시간
const EX2_HEAD = penaltyHeadcountTenths([160, 160, 160, 60, 60], 160);
const EX2_SHORT = shortfallTenths(EX1.required, EX2_HEAD);
const EX2_SCORE = shortfallScoreTenths(EX2_SHORT);
const EX2_WON = reductionWon(EX1.cost, EX2_SCORE, EX1_TYPE, EX1.residents);
const EX2_ALT_HEAD = penaltyHeadcountTenths([160, 160, 160, 40, 30], 160);

// 예시 3 — 예시 1이 다음 달에도 이어진 경우(2개월 연속)
const EX3_SCORE = consecutiveScoreTenths(EX1_SCORE, EX1.residents);
const EX3_WON = reductionWon(EX1.cost, EX3_SCORE, EX1_TYPE, EX1.residents);

// 예시 4 — 노인요양시설 입소자 60명, 간호(조무)사 결원 1명 + 조리원 결원 0.2명, 그달 급여비용 합 1억 5,000만 원
const EX4 = { residents: 60, cost: 150_000_000 };
const EX4_TYPE = typeScoreTenthsFor('nursingHome', EX4.residents);
const EX4_NURSE = shortfallScoreTenths(10);
const EX4_COOK = shortfallScoreTenths(2);
const EX4_SUM = EX4_NURSE + EX4_COOK;
const EX4_WON = reductionWon(EX4.cost, EX4_SUM, EX4_TYPE, EX4.residents);

export const metadata: Metadata = {
  title: `${TITLE} — 결원 감산점수·감산유형점수·계산식과 예시(고시 제66조)`,
  description: DESCRIPTION,
  keywords:
    '인력배치기준 위반 감액, 인력배치기준 위반 감산, 감산점수, 감산유형점수, 결원 감산, 요양원 인력배치 감액, 주간보호센터 인력배치 감액, 장기요양 감액산정, 퇴사 특례 30일',
  openGraph: {
    title: `${TITLE} | 케어브이`,
    description: DESCRIPTION,
    url: URL,
    type: 'article',
    images: OG_IMAGES,
  },
  alternates: { canonical: PATH },
};

const FAQ: LtcFaqItem[] = [
  {
    question: '인력배치기준을 위반하면 얼마나 감액되나요?',
    answer:
      '감액 = (해당 감산 기준금액) × (직종별 감산점수의 합/입소자 수) × 감산유형점수로 위반기간 동안의 급여비용을 줄입니다. 감산 기준금액은 수급자별 급여비용의 100%입니다(장기요양급여 제공기준 및 급여비용 산정방법 등에 관한 고시 제66조제1항). 입소자 25명인 주간보호센터에서 요양보호사가 1명 모자라면 3점 × 1.5 ÷ 25 = 18%입니다.',
  },
  {
    question: '결원 1명이면 감산점수는 몇 점인가요?',
    answer:
      '직종별 결원 0.1명~0.2명은 0.3점, 0.3명~0.5명은 1점, 1명은 3점입니다. 결원 수가 1명을 넘으면 결원수별 감산점수를 합산하고, 2개 이상 직종에서 결원이 생기면 직종별로 감산점수를 낸 뒤 합산합니다(고시 제66조제1항제3호). 직종별 결원수는 배치의무인원수에서 근무인원수를 뺀 값입니다.',
  },
  {
    question: '감산유형점수는 어떻게 되나요?',
    answer:
      '주·야간보호는 입소자 10명 미만 1.2점, 10명 이상 50명 미만 1.5점, 50명 이상 2점, 단기보호 1.5점, 노인요양공동생활가정 1점, 노인요양시설은 30명 미만 1점, 30명 이상 50명 미만 1.2점, 50명 이상 70명 미만 1.4점, 70명 이상 1.6점입니다. 규모는 고시 제47조에 따른 입소자 수로 정합니다(제66조제1항제4호).',
  },
  {
    question: '단시간 근무자로 0.4명만 채워도 결원은 0.6명인가요?',
    answer:
      '아닙니다. 감액산정에서는 월 기준 근무시간에 못 미치는 같은 직종 직원들의 근무시간 합을 월 기준 근무시간으로 나눈 값의 소수점 둘째자리를 버리고, 소수점 첫째자리가 4 이하이면 첫째자리도 버립니다(고시 제51조제3항제2호). 그래서 0.4명은 0명으로 세어 결원 1명, 3점이 되고, 0.5명 이상을 채워야 결원이 0.5명 이하(1점)로 줄어듭니다.',
  },
  {
    question: '2개월 연속 위반하면 어떻게 되나요?',
    answer:
      '2개월 이상 연속으로 인력배치기준을 위반해 감액이 적용되면 그달 감산점수를 입소자 30명 미만은 1.2배, 30명 이상은 1.5배로 산정하고, 계산 결과 소수점 둘째자리 이하는 절사합니다(고시 제66조제3항). 입소자 25명 주간보호센터의 요양보호사 결원 1명은 3점이 3.6점이 되어 감액률이 18%에서 21.6%로 오릅니다.',
  },
  {
    question: '요양원은 요양보호사 2.1명당 기준을 못 맞추면 어떻게 감액하나요?',
    answer:
      '요양보호사가 입소자 2.1명당 1명 미만이라 고시 제44조제1항제2호의 급여비용을 산정하는 노인요양시설은 요양보호사 감액을 입소자 2.3명당 1명 배치 기준으로 산정합니다(제66조제4항). 제1호든 제2호든 감액은 지급받은 급여비용을 기준으로 적용합니다(제5항). 치매전담실이 있으면 요양보호사 감액은 실별로 적용합니다(제2항).',
  },
  {
    question: '직원이 갑자기 퇴사하면 바로 감액되나요?',
    answer:
      '퇴사한 직원이 직전 3개월간 월 기준 근무시간 이상 근무했고, 기관이 채용할 수 없는 부득이한 사유의 입증자료를 공단에 내고, 부족한 기간 입소자가 적정한 서비스를 받도록 조치했다면 후임자를 채용하기까지 근무종료일 다음날부터 30일(공휴일, 근로자의 날 및 토요일 제외) 동안 그 직종 1인이 1일 8시간(주·야간보호기관의 보조원(운전사)은 1일 4시간)씩 근무한 것으로 인정합니다(고시 제67조제2항). 2회 이상·1회당 10일 이상 채용 공고를 했다면 30일을 초과한 날부터 기관당 연 2회에 한해 10일을 더 인정할 수 있고, 1회당 최대 40일을 넘지 못합니다(제3항).',
  },
  {
    question: '입소자가 늘어서 의무 인원이 늘어난 달도 감액되나요?',
    answer:
      '입소자 증가로 요양보호사, 간호(조무)사, 사회복지사, 물리(작업)치료사의 의무배치인원이 바뀐 경우, 전월에 그 직종의 인력배치기준을 충족했고 그달 정원을 넘지 않았다면 직종별 반기 1회에 한해 그달에는 늘어난 입소자로 인한 위반 감액을 적용하지 않습니다(고시 제67조제1항).',
  },
  {
    question: '정원초과 감액과 함께 받으면 어떻게 되나요?',
    answer:
      '감액이 겹치면 제65조(정원초과)·제66조(인력배치기준 위반)·제68조(전문인 배상책임보험 미가입)의 급여비용 산정제외 금액을 합산하되, 정원초과 감액과 인력배치기준 위반 감액의 합이 급여비용의 50%를 넘으면 급여비용의 50%를 산정합니다(고시 제64조). 또 위반한 직종은 그달 인력추가배치 가산을 받지 못하고, 3개 직종 이상 위반하면 전 직종의 인력추가배치 가산을 적용하지 않습니다(제54조제3항).',
  },
  {
    question: '위반 감액은 청구명세서에 어떻게 적고, 본인부담금도 달라지나요?',
    answer:
      '청구명세서에 적는 본인부담금은 감액된 산정총액에 본인부담률을 곱해 계산합니다. 청구명세서는 수급자별로 월별 통합해 쓰고(장기요양등급·본인부담률 등이 바뀌면 나눠 씀), 주·야간보호 및 입소시설급여 명세서의 ‘감산점수’ 칸에 고시 제66조에 따른 직종별 감산점수의 합을 적습니다. 산정총액은 감액산정 기준에 의해 산출된 산정금액의 소계를 합산해 적고, 본인부담금은 산정총액에 본인부담률을 곱한 금액에서 10원 미만을 절사합니다(「장기요양급여비용 청구 및 심사·지급업무 처리기준」 제11조, 별첨 1).',
  },
];

const datasetJsonLd = {
  '@context': 'https://schema.org',
  '@type': 'Dataset',
  '@id': `${URL}#dataset`,
  name: '장기요양 인력배치기준 위반 감액 — 결원수별 감산점수, 급여유형·규모별 감산유형점수, 입소자 수별 감액률',
  description:
    '장기요양급여 제공기준 및 급여비용 산정방법 등에 관한 고시 제66조제1항의 감액 계산식, 직종별 결원수별 감산점수 표(0.1~0.2명 0.3점·0.3~0.5명 1점·1명 3점), 급여유형별·규모별 감산유형점수 표를 옮기고, 감산점수의 합 × 감산유형점수 ÷ 입소자 수로 주·야간보호·노인요양시설의 입소자 수별 감액률과 제51조제3항제2호의 감액용 근무인원에 따른 결원을 계산한 표입니다.',
  url: URL,
  inLanguage: 'ko-KR',
  dateModified: STAFFING_VIOLATION_VERIFIED_AT,
  isBasedOn: STAFFING_VIOLATION_SOURCES.map((source) => source.url),
  variableMeasured: ['직종별 결원수(명)', '감산점수(점)', '감산유형점수(점)', '입소자 수(명)', '감액률(%)'],
  creator: { '@type': 'Organization', '@id': `${SITE_URL}/#organization`, name: '케어브이' },
  publisher: { '@id': `${SITE_URL}/#organization` },
};

const breadcrumbJsonLd = buildBreadcrumbJsonLd([
  { name: '장기요양 기준표', path: '/ltc' },
  { name: TITLE, path: PATH },
]);

export default function StaffingViolationReductionPage() {
  return (
    <>
      <script {...jsonLdScriptProps(datasetJsonLd)} />
      <script {...jsonLdScriptProps(buildLtcFaqJsonLd(URL, FAQ))} />
      <script {...jsonLdScriptProps(breadcrumbJsonLd)} />

      <LtcPage
        title={TITLE}
        badge="고시 제66조 · 제2026-189호 기준"
        verifiedAt={STAFFING_VIOLATION_VERIFIED_AT}
        lede={
          <>
            <p>
              <strong>
                시설급여기관(노인요양시설·노인요양공동생활가정)·주·야간보호기관·단기보호기관이 인력배치기준을 위반한 기간의
                급여비용은 &ldquo;감액 = (해당 감산 기준금액) × (직종별 감산점수의 합/입소자 수) × 감산유형점수&rdquo;로
                줄입니다(고시 제66조제1항). 감산 기준금액은 수급자별 급여비용의 100%이고, 감산점수는 직종별 결원 1명 3점,
                0.3~0.5명 1점, 0.1~0.2명 0.3점입니다.
              </strong>
            </p>
            <p>
              감산유형점수는 주·야간보호 1.2점(10명 미만)·1.5점(10명 이상 50명 미만)·2점(50명 이상), 단기보호 1.5점,
              노인요양공동생활가정 1점, 노인요양시설 1점(30명 미만)~1.6점(70명 이상)입니다. 입소자 25명인 주간보호센터에서
              요양보호사가 1명 모자라면 3점 × 1.5 ÷ 25 = 18%, 감액이 적용되는 급여비용의 18%가 줄어듭니다. 2개월 이상 연속으로
              위반해 감액이 적용되면 그달 감산점수를 1.2배(입소자 30명 미만)·1.5배(30명 이상)로 셉니다(제66조제3항, 소수점
              둘째자리 이하 절사).
            </p>
          </>
        }
      >
        <LtcBlock
          title="계산식 — 고시 제66조제1항"
          description={
            <p>
              &ldquo;시설급여기관, 주ㆍ야간보호기관 및 단기보호기관이 제48조의 인력배치기준을 위반하여 운영한 경우, 감액은
              위반기간 동안의 급여비용을 다음 식에 따라 산정하고 구체적인 사항은 다음 각 호와 같다.&rdquo;
            </p>
          }
        >
          <div className="carev-ltc-prose">
            <p>
              <strong>감액 = (해당 감산 기준금액) × (직종별 감산점수의 합/입소자 수) × 감산유형점수</strong>
            </p>
            <ul>
              <li>
                <strong>감산 기준금액</strong> — 수급자별 급여비용의 100%입니다(제1호). 감액이 적용되는 급여비용은 월 한도액 범위
                안의 비용만이고, 다만 제13조제2항제2호·제5호에 해당하는 비용은 포함합니다(제52조제1항).
              </li>
              <li>
                <strong>적용 직종</strong> — {PENALTY_JOB_TYPES.join(', ')} 9개 직종입니다(제2호). 목록에 사무원은 없습니다.
              </li>
              <li>
                <strong>직종별 감산점수</strong> — 직종마다 결원 수로 점수를 내고, 2개 이상 직종에서 결원이 생기면 직종별 점수를
                합산합니다(제3호, 아래 표).
              </li>
              <li>
                <strong>입소자 수</strong> — 고시 제47조로 셉니다. 월별 입소자 수는 해당 월의 각 일자별 입소자 수의 합계를 그 월의
                급여제공일수로 나누어 계산하며, 소수점 이하 반올림합니다(제47조제2항제1호). 입소자에는 수급자와 등급외자 등도
                포함합니다(제1항제1호).
              </li>
              <li>
                <strong>감산유형점수</strong> — 급여유형별·규모별 점수이고, 규모는 제47조에 따른 입소자 수를 기준으로 합니다(제4호,
                아래 표).
              </li>
            </ul>
            <p>
              식을 풀면 <strong>감액률 = 감산점수의 합 × 감산유형점수 ÷ 입소자 수</strong>이고, 감액은 감산 기준금액(급여비용)에 이
              비율을 곱한 값입니다. 가산 또는 감액으로 산출된 금액에 10원 미만의 단수가 있을 때에는 반올림합니다(제52조제2항).
            </p>
            <p>
              식과 아래 두 표는 국가법령정보센터 고시 본문에 그림으로만 실려 있어, 케어브이가 현행 제2026-189호(2026년 10월 1일
              시행)와 연혁 제2025-247호(2026년 1월 1일 시행) 두 판의 그림을 내려받아 확대해 칸마다 읽고, 국민건강보험공단 건강Law에
              올라 있는 현행 고시 전문 PDF 87~88쪽에 그림으로 실린 같은 식·표와도 대조했습니다(모두 일치).
            </p>
          </div>
        </LtcBlock>

        <LtcBlock
          title="직종별 결원수별 감산점수 — 제66조제1항제3호"
          description={
            <p>
              &ldquo;해당 직종의 결원 수가 1명을 초과할 경우 결원수별 감산점수를 합산하며, 2개 이상 직종에서 결원이 발생한 경우에는
              각 직종별로 감산 점수를 산정한 뒤 이를 합산한다.&rdquo;
            </p>
          }
        >
          <div className="carev-ltc-tablewrap">
            <table className="carev-ltc-table">
              <thead>
                <tr>
                  <th scope="col">직종별 결원수</th>
                  <th scope="col" className="carev-ltc-num carev-ltc-focus">감산점수</th>
                </tr>
              </thead>
              <tbody>
                {SHORTFALL_SCORE_ROWS.map((row) => (
                  <tr key={row.label}>
                    <th scope="row">{row.label}</th>
                    <td className="carev-ltc-num carev-ltc-focus">{tenthsText(row.scoreTenths)}점</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="carev-ltc-prose">
            <ul>
              <li>표 아래 원문: &ldquo;※직종별 결원수 = 배치의무인원수 − 근무인원수&rdquo;</li>
              <li>
                결원이 1명을 넘으면 케어브이는 1명마다 3점에 남은 결원의 점수를 더해 셉니다 — 결원 1.2명은 3점 + 0.3점 ={' '}
                {tenthsText(shortfallScoreTenths(12))}점, 1.5명은 3점 + 1점 = {tenthsText(shortfallScoreTenths(15))}점, 2명은 3점
                + 3점 = {tenthsText(shortfallScoreTenths(20))}점. 원문은 &lsquo;결원수별 감산점수를 합산&rsquo;이라고만 적습니다.
              </li>
              <li>
                표에 0.6~0.9명 칸은 없습니다. 감액산정 근무인원은 소수점 첫째자리가 4 이하이면 버리므로(제51조제3항제2호) 결원의
                소수 부분은 0.1~0.5명만 생깁니다(아래 &lsquo;결원은 어떻게 생기나&rsquo;).
              </li>
            </ul>
          </div>
        </LtcBlock>

        <LtcBlock
          title="결원은 어떻게 생기나 — 고시 제48조·제51조"
          description={
            <p>
              배치의무인원은 기관유형·직종별 인력배치기준(규칙 제23조)으로 계산하고, 근무인원은 달마다 월 기준 근무시간으로 셉니다.
            </p>
          }
        >
          <div className="carev-ltc-prose">
            <ul>
              <li>
                <strong>배치의무인원</strong> — 급여비용의 가산 또는 감액산정을 위한 기관유형별·직종별 인력배치기준은 규칙
                제23조에 따르며, 계산한 결과 소수점 이하는 반올림하고, 0.5 미만이면 기본 1명을 배치해야 합니다(제48조제1항).
                직종별 인원은 <Link href="/ltc/daycare-staffing-standard">주간보호센터 인력배치기준</Link>과{' '}
                <Link href="/ltc/nursing-home-staffing-standard">요양원 인력배치기준</Link>에 정리했습니다.
              </li>
              <li>
                <strong>근무인원 1명</strong> — 신고한 직종으로, 휴게시간을 빼고 월 기준 근무시간 이상 실제 근무해야 1명입니다(제50조제1항,
                제51조제1항). 월 기준 근무시간은 해당 월에 공휴일, 근로자의 날 및 토요일을 제외한 근무가능일수 × 8시간입니다(제49조제1항
                — 달별 시간은 <Link href="/ltc/monthly-standard-hours-2026">2026년 월 기준 근무시간</Link>).
              </li>
              <li>
                <strong>단시간 근무자 합산</strong> — 월 기준 근무시간에 못 미치는 같은 직종 직원들의 근무시간을 합해 월 기준 근무시간으로
                나눈 값을 근무인원 수로 셀 수 있습니다. 감액산정은 &ldquo;소수점 둘째자리는 버리고, 소수점 첫째자리가 4 이하인 경우
                소수점 첫째자리는 버림&rdquo;이고, 가산산정은 소수점 이하를 버립니다(제51조제3항). 이때 치매전담실과 일반실의
                요양보호사는 구분합니다.
              </li>
              <li>
                치매전담형 장기요양기관에서 치매전문요양보호사가 아닌 요양보호사가 월 기준 근무시간 이상 일하면 0.5명으로 셉니다(제51조제1항
                단서). 주·야간보호기관의 보조원(운전사)은 근무시간 합이 월 기준 근무시간의 100분의 50 이상이면 1명으로 봅니다(제5항).
                연차 유급휴가 등 공단 이사장이 정하는 사유는 근무시간으로 인정합니다(제4항). 조리원, 위생원, 보조원(운전사), 사무원,
                관리인이 부재하거나 그 업무에 도움이 필요해 다른 직원이 그 업무를 일부 수행한 경우에는 신고한 직종으로 실 근무한
                것으로 봅니다(제2항).
              </li>
            </ul>
          </div>
          <div className="carev-ltc-tablewrap">
            <table className="carev-ltc-table">
              <thead>
                <tr>
                  <th scope="col">단시간 근무 합</th>
                  <th scope="col" className="carev-ltc-num">감액산정 근무인원</th>
                  <th scope="col" className="carev-ltc-num">결원</th>
                  <th scope="col" className="carev-ltc-num carev-ltc-focus">감산점수</th>
                </tr>
              </thead>
              <tbody>
                {SHAPE_PART_SUMS.map((partSum) => {
                  const row = shapeRow(partSum);
                  return (
                    <tr key={partSum}>
                      <th scope="row">{partSum}시간</th>
                      <td className="carev-ltc-num">{tenthsText(row.headcount)}명</td>
                      <td className="carev-ltc-num">{tenthsText(row.shortfall)}명</td>
                      <td className="carev-ltc-num carev-ltc-focus">{tenthsText(row.score)}점</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <div className="carev-ltc-prose">
            <p>
              배치의무인원 {SHAPE.required}명인 직종에 월 기준 근무시간({SHAPE.standardHours}시간, 근무가능일 20일인 달) 이상 일한
              직원이 3명 있고, 나머지는 그보다 적게 일한 직원들의 근무시간 합인 경우입니다. 합이 80시간(0.5명)이면 근무인원 3.5명·결원
              0.5명·1점이지만, 79시간이면 79 ÷ 160 = 0.49…에서 소수점 둘째자리를 버린 0.4가 4 이하라 0명으로 세어 결원 1명·3점이
              됩니다.
            </p>
          </div>
        </LtcBlock>

        <LtcBlock
          title="급여유형별·규모별 감산유형점수 — 제66조제1항제4호"
          description={<p>규모별 감산유형점수는 제47조에 따른 입소자 수를 기준으로 합니다.</p>}
        >
          <div className="carev-ltc-tablewrap">
            <table className="carev-ltc-table">
              <thead>
                <tr>
                  <th scope="col">급여유형</th>
                  <th scope="col">규모(입소자 수)</th>
                  <th scope="col" className="carev-ltc-num carev-ltc-focus">감산유형점수</th>
                </tr>
              </thead>
              <tbody>
                {TYPE_SCORE_ROWS.map((row) => (
                  <tr key={`${row.kind}-${row.sizeLabel ?? 'all'}`}>
                    <th scope="row">{row.kindLabel}</th>
                    <td>{row.sizeLabel ?? '구분 없음'}</td>
                    <td className="carev-ltc-num carev-ltc-focus">{tenthsText(row.typeScoreTenths)}점</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </LtcBlock>

        <LtcBlock
          title="입소자 수별 — 결원 하나가 급여비용의 몇 %인가"
          description={
            <p>
              감산점수 × 감산유형점수 ÷ 입소자 수를 %로 바꿔 소수 셋째 자리에서 반올림한 값입니다. 한 직종의 결원만 있고 연속 위반이
              아닌 달을 가정했습니다.
            </p>
          }
        >
          {RATE_TABLES.map((table) => (
            <Fragment key={table.kind}>
            <div className="carev-ltc-prose">
              <h3>{table.label}</h3>
            </div>
            <div className="carev-ltc-tablewrap">
              <table className="carev-ltc-table">
                <thead>
                  <tr>
                    <th scope="col">입소자 수</th>
                    <th scope="col" className="carev-ltc-num">감산유형점수</th>
                    {RATE_SCORES.map((score) => (
                      <th key={score.tenths} scope="col" className="carev-ltc-num">
                        {score.label}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {table.residents.map((residents) => {
                    const type = typeScoreTenthsFor(table.kind, residents);
                    return (
                      <tr key={residents}>
                        <th scope="row">{residents}명</th>
                        <td className="carev-ltc-num">{tenthsText(type)}점</td>
                        {RATE_SCORES.map((score) => (
                          <td key={score.tenths} className="carev-ltc-num">
                            {reductionPercentLabel(score.tenths, type, residents)}
                          </td>
                        ))}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            </Fragment>
          ))}
          <div className="carev-ltc-prose">
            <ul>
              <li>
                규모 구간이 바뀌는 자리에서는 입소자가 1명 많아도 감액률이 오를 수 있습니다 — 노인요양시설 29명은 결원 1명이{' '}
                {reductionPercentLabel(30, typeScoreTenthsFor('nursingHome', 29), 29)}, 30명은{' '}
                {reductionPercentLabel(30, typeScoreTenthsFor('nursingHome', 30), 30)}입니다.
              </li>
              <li>
                단기보호는 규모와 관계없이 1.5점이라 같은 입소자 수의 주·야간보호 10명 이상 50명 미만 칸과 감액률이 같습니다.
                노인요양공동생활가정은 1점이라 입소자 9명이면 결원 1명이{' '}
                {reductionPercentLabel(30, typeScoreTenthsFor('groupHome', 9), 9)}입니다.
              </li>
              <li>
                감액률이 50%를 넘는 경우(작은 기관의 큰 결원) — 고시 제64조 단서는 &lsquo;정원초과 감액과 인력배치기준 위반 감액의
                합&rsquo;이 급여비용의 50%를 넘을 때 50%를 산정한다고 적습니다. 위반 감액만 있을 때 이 단서를 어떻게 적용하는지는
                문장만으로 정해지지 않아, 위 표는 50%를 넘지 않는 범위만 실었습니다.
              </li>
            </ul>
          </div>
        </LtcBlock>

        <LtcBlock
          title="2개월 이상 연속 위반 — 제66조제3항"
          description={
            <p>
              &ldquo;2개월 이상 연속으로 인력배치기준을 위반하여 감액이 적용되는 경우 해당 월에 대하여 제1항제3호에 따른 감산점수를
              다음 각 호와 같이 산정하며, 계산 결과 소수점 둘째자리 이하는 절사한다.&rdquo;
            </p>
          }
        >
          <div className="carev-ltc-prose">
            <ul>
              <li>입소자 30명 미만: 해당 월 감산점수의 1.2배 — 결원 1명 3점은 {tenthsText(consecutiveScoreTenths(30, 25))}점.</li>
              <li>입소자 30명 이상: 해당 월 감산점수의 1.5배 — 결원 1명 3점은 {tenthsText(consecutiveScoreTenths(30, 30))}점.</li>
              <li>
                소수점 둘째자리 이하는 버립니다 — 0.3점 × 1.2 = 0.36은 {tenthsText(consecutiveScoreTenths(3, 25))}점, 0.3점 × 1.5 =
                0.45는 {tenthsText(consecutiveScoreTenths(3, 30))}점.
              </li>
              <li>
                결원이 여러 직종에 있을 때 배수를 직종별 점수마다 곱한 뒤 버리는지, 합에 곱한 뒤 버리는지는 원문에 없습니다. 아래
                예시는 한 직종만 위반한 경우로 계산했습니다.
              </li>
            </ul>
          </div>
        </LtcBlock>

        <LtcBlock
          title="계산 예시"
          description={
            <p>
              치매전담실이 없는 기관을 가정했습니다. 급여비용 합은 계산 과정을 보이려고 정한 값이고, 모두 월 한도액 범위 안의 비용으로
              봤습니다(제52조제1항). 근무인원은 달마다 세므로 한 달 동안 위반한 경우로 계산했습니다.
            </p>
          }
        >
          <div className="carev-ltc-prose">
            <h3>예시 1 — 주·야간보호 입소자 25명, 요양보호사 결원 1명</h3>
            <ol>
              <li>
                요양보호사 배치의무인원 {EX1.required}명, 근무인원 3명 → 결원 {tenthsText(EX1_SHORT)}명 → 감산점수{' '}
                {tenthsText(EX1_SCORE)}점.
              </li>
              <li>주·야간보호 10명 이상 50명 미만 → 감산유형점수 {tenthsText(EX1_TYPE)}점.</li>
              <li>
                감액률 {tenthsText(EX1_SCORE)} × {tenthsText(EX1_TYPE)} ÷ {EX1.residents} ={' '}
                {reductionPercentLabel(EX1_SCORE, EX1_TYPE, EX1.residents)}. 그달 급여비용 합 {won(EX1.cost)}이면 감액{' '}
                <strong>{won(EX1_WON)}</strong>.
              </li>
            </ol>

            <h3>예시 2 — 같은 기관, 단시간 요양보호사 2명이 60시간씩</h3>
            <ol>
              <li>
                월 기준 근무시간 160시간인 달에 단시간 2명의 합 120시간 ÷ 160 = 0.75 → 소수점 둘째자리를 버린 0.7(첫째자리 7) →
                근무인원 {tenthsText(EX2_HEAD)}명, 결원 {tenthsText(EX2_SHORT)}명 → {tenthsText(EX2_SCORE)}점.
              </li>
              <li>
                감액률 {tenthsText(EX2_SCORE)} × {tenthsText(EX1_TYPE)} ÷ {EX1.residents} ={' '}
                {reductionPercentLabel(EX2_SCORE, EX1_TYPE, EX1.residents)} → 감액 <strong>{won(EX2_WON)}</strong>.
              </li>
              <li>
                두 사람이 40시간·30시간(합 70시간)만 일했다면 70 ÷ 160 = 0.43… → 0.4가 4 이하라 버려 근무인원{' '}
                {tenthsText(EX2_ALT_HEAD)}명, 예시 1과 같은 18%가 됩니다.
              </li>
            </ol>

            <h3>예시 3 — 예시 1이 다음 달에도 이어진 경우</h3>
            <ol>
              <li>
                2개월 연속 위반, 입소자 30명 미만 → 감산점수 {tenthsText(EX1_SCORE)} × 1.2 = {tenthsText(EX3_SCORE)}점.
              </li>
              <li>
                감액률 {tenthsText(EX3_SCORE)} × {tenthsText(EX1_TYPE)} ÷ {EX1.residents} ={' '}
                {reductionPercentLabel(EX3_SCORE, EX1_TYPE, EX1.residents)} → 급여비용 합 {won(EX1.cost)}이면 감액{' '}
                <strong>{won(EX3_WON)}</strong>.
              </li>
            </ol>

            <h3>예시 4 — 노인요양시설 입소자 60명, 간호(조무)사 결원 1명 + 조리원 결원 0.2명</h3>
            <ol>
              <li>
                간호(조무)사 {tenthsText(EX4_NURSE)}점 + 조리원 {tenthsText(EX4_COOK)}점 = 감산점수의 합 {tenthsText(EX4_SUM)}점.
              </li>
              <li>노인요양시설 50명 이상 70명 미만 → 감산유형점수 {tenthsText(EX4_TYPE)}점.</li>
              <li>
                감액률 {tenthsText(EX4_SUM)} × {tenthsText(EX4_TYPE)} ÷ {EX4.residents} ={' '}
                {reductionPercentLabel(EX4_SUM, EX4_TYPE, EX4.residents)}. 그달 급여비용 합 {won(EX4.cost)}이면 감액{' '}
                <strong>{won(EX4_WON)}</strong>.
              </li>
              <li>
                두 직종은 그달 인력추가배치 가산을 받지 못합니다. 3개 직종 이상 위반했다면 전 직종의 인력추가배치 가산이 빠집니다(제54조제3항).
              </li>
            </ol>
            <p>
              예시는 계산 과정을 보이려고 그달 급여비용 합에 감액률을 한 번 곱했고, 끝전이 생기지 않는 금액으로 골랐습니다. 실제
              청구명세서는 수급자별로 쓰지만(아래 &lsquo;청구명세서에 적는 법&rsquo;), 감액의 10원 미만 반올림을 수급자별 감산
              기준금액마다 하는지 더 큰 합계에서 하는지는 처리기준 문장만으로 정해지지 않습니다.
            </p>
          </div>
        </LtcBlock>

        <LtcBlock title="요양원·치매전담실 — 제66조제2항·제4항·제5항">
          <div className="carev-ltc-prose">
            <ul>
              <li>
                &ldquo;치매전담실이 있는 노인요양시설, 치매전담실이 있는 주ㆍ야간보호기관의 요양보호사 인력배치기준 위반 감액은 각
                실별로 적용한다.&rdquo;(제2항) 입소자 수도 노인요양시설은 치매전담실 가형·나형과 일반실을, 주·야간보호기관은
                치매전담실과 일반실을 각각 구분해 셉니다(제47조제2항제4호·제5호).
              </li>
              <li>
                &ldquo;제1항에도 불구하고 노인요양시설이 제44조제1항제2호에 따른 급여비용을 산정하는 경우 요양보호사 감액은 입소자
                2.3명당 1명 배치 기준을 적용하여 산정한다.&rdquo;(제4항) 제44조제1항제2호는 요양보호사 수가 입소자 2.1명당 1명
                미만인 노인요양시설의 1일당 급여비용입니다 — 금액은{' '}
                <Link href="/ltc/nursing-home-fee-2026">2026년 요양원 수가표</Link>에 있습니다.
              </li>
              <li>
                &ldquo;제44조제1항제1호 또는 제2호에 따라 급여비용을 산정한 경우, 감액의 적용은 지급받은 급여비용을 기준으로
                한다.&rdquo;(제5항)
              </li>
            </ul>
          </div>
        </LtcBlock>

        <LtcBlock title="감액하지 않는 달과 특례 — 제52조제3항·제67조">
          <div className="carev-ltc-prose">
            <ul>
              <li>
                <strong>적용하지 않는 달</strong> — 월 중 업무정지, 지정취소 또는 기관유형이 변경된 경우와 월 단위의 1일 평균
                입소자의 수가 1명 미만인 경우에는 급여비용 가산 및 인력배치기준 위반 감액산정을 적용하지 않습니다. 다만 월 중 첫날에
                기관유형이 변경된 경우는 적용합니다(제52조제3항).
              </li>
              <li>
                <strong>입소자가 늘어 의무 인원이 바뀐 달</strong> — 입소자 증가로 요양보호사, 간호(조무)사, 사회복지사,
                물리(작업)치료사의 의무배치인원이 변경된 경우 ① 해당 월의 전월에 그 직종의 인력배치기준을 충족했고 ② 해당 월에 정원을
                초과하지 않았다면, 직종별 반기 1회에 한해 그달에는 증가한 입소자로 인한 위반 감액을 적용하지 않습니다. 이때 노인요양시설의
                입소자 증가로 인한 요양보호사 의무배치인원 계산은 직전월의 배치기준을 따르고, 치매전담실이 있는 노인요양시설·주·야간보호기관은
                실별로 각각 적용합니다(제67조제1항).
              </li>
              <li>
                <strong>갑작스러운 퇴사 — 30일</strong> — 다음을 모두 충족하면 후임자를 채용하기까지 퇴사 신고한 직원의 근무종료일
                다음날부터 30일(공휴일, 근로자의 날 및 토요일 제외) 동안 그 직종의 1인이 1일 8시간씩(주·야간보호기관의
                보조원(운전사)은 1일 4시간) 근무한 것으로 인정합니다(제67조제2항). 9개 직종 모두 해당합니다.
                <ol>
                  <li>
                    퇴사한 직원이 근무종료일이 속하는 달을 기준으로 해당 급여유형에서 직전 3개월간 월 기준 근무시간 이상 근무(근무종료일이
                    속하는 달에 월 기준 근무시간을 모두 채웠다면 그달을 포함한 3개월)
                  </li>
                  <li>적극적인 채용노력에도 채용할 수 없는 부득이한 사유의 입증자료를 공단에 제출</li>
                  <li>근무인원이 부족한 기간 동안 입소자가 적정한 서비스를 받도록 조치</li>
                </ol>
              </li>
              <li>
                <strong>10일 추가</strong> — 직원 채용을 위해 2회 이상, 공고 1회당 10일 이상 공고했다면 30일을 초과한 날부터 기관당 연
                2회에 한해 10일을 더 인정할 수 있습니다. 갑작스러운 퇴사로 인한 근무시간 인정은 1회당 최대 40일을 넘지 못합니다(제3항).
              </li>
              <li>
                <strong>특례가 끝나는 날</strong> — 그 종사자가 퇴사하지 않고 직종만 바꿔 근무한 날, 특례기간이 끝나기 전에 그 기관에
                재취업해 근무한 날부터는 적용하지 않습니다(제4항). 그 밖의 세부기준은 공단 이사장이 정합니다(제5항). 퇴사특례를 적용받는
                직원은 그 직종의 가산 적용을 위한 근무인원수에 넣지 않습니다(제54조제5항).
              </li>
            </ul>
          </div>
        </LtcBlock>

        <LtcBlock title="다른 감액·가산과 겹칠 때 — 제54조제3항·제63조·제64조">
          <div className="carev-ltc-prose">
            <ul>
              <li>
                <strong>가산</strong> — 인력배치기준 위반 감액이 적용되는 기관은 위반한 직종에 대해 그달 인력추가배치 가산을 적용하지
                않고, 3개 직종 이상이 위반한 경우에는 전 직종에 대해 적용하지 않습니다. 다만 일반실과 치매전담실이 있는
                노인요양시설·주·야간보호기관(치매전담실만 있는 경우 포함)은 어느 한 실에서 요양보호사 위반 감액이 생겨도 다른 실의
                요양보호사 추가 배치 가산을 적용할 수 있습니다(제54조제3항). 가산 요건은{' '}
                <Link href="/ltc/daycare-staffing-bonus">주간보호센터 인력추가배치 가산</Link>·
                <Link href="/ltc/nursing-home-staffing-bonus">요양원 인력추가배치 가산</Link>에 있습니다.
              </li>
              <li>
                <strong>감액이 겹칠 때</strong> — 감액이 겹치면 제65조, 제66조 및 제68조의 급여비용 산정제외 금액을 합산하되,
                정원초과 감액과 인력배치기준 위반 감액의 합이 급여비용의 50%를 초과할 때에는 급여비용의 50%를 산정합니다(제64조).
                위반 감액만 있을 때 이 단서가 적용되는지는 위 &lsquo;입소자 수별&rsquo; 블록에 적은 대로 문장만으로 정해지지 않습니다.
                정원초과 감액은 <Link href="/ltc/daycare-over-capacity">주·야간보호 정원초과 감액</Link>에 정리했습니다.
              </li>
              <li>
                고시 제63조의 감액 유형 표에서 인력배치기준위반은 시설급여기관, 주·야간보호기관 및 단기보호기관에 적용됩니다.
                방문요양·방문목욕·방문간호 기관은 이 표의 인력배치기준위반 적용 기관이 아닙니다.
              </li>
            </ul>
          </div>
        </LtcBlock>

        <LtcBlock
          title="청구명세서에 적는 법 — 청구 처리기준 제11조·제14조·제26조·별첨 1"
          description={
            <p>
              공단에 급여비용을 청구할 때 따르는 「장기요양급여비용 청구 및 심사·지급업무 처리기준」(보건복지부고시 제2026-113호,
              2026년 5월 14일 시행)과 그 별첨 1 &lsquo;청구서·청구명세서 작성요령&rsquo;에 감액을 적는 칸과 끝수 규정이 있습니다.
            </p>
          }
        >
          <div className="carev-ltc-prose">
            <ul>
              <li>
                <strong>수급자별·월별</strong> — &ldquo;동일 수급자에 대한 청구명세서는 청구서에 첨부하여, 제9조제1항에 따라 월별로
                통합하여 작성한다.&rdquo;(제11조제1항) 수급자의 장기요양등급, 본인부담률, 인정유효기간, 보장기관(의료급여) 등이 바뀌면
                같은 달에도 명세서를 나눠 씁니다(제2항).
              </li>
              <li>
                <strong>감산점수 칸</strong> — 주·야간보호 및 입소시설급여 명세서의 &lsquo;감산점수&rsquo;에는 &ldquo;고시 제5장제3절의
                제66조 인력배치기준 위반 감액에 따른 직종별 감산점수의 합을 기재한다.&rdquo; 감액률이 아니라 위 식의 &lsquo;직종별
                감산점수의 합&rsquo;, 곧 입소자 수로 나누고 감산유형점수를 곱하기 전의 점수입니다. 별첨 1은 단기보호를 포함한
                시설급여기관을 &lsquo;입소시설&rsquo;이라 부릅니다.
              </li>
              <li>
                <strong>감산비율·최대감액적용 칸</strong> — &lsquo;감산비율&rsquo;에는 &ldquo;고시 제65조, 제68조, 제75조에 따라 감액된
                비율을 합산하여 기재한다.&rdquo; 제66조 위반 감액은 이 칸의 조문 목록에 없고 &lsquo;감산점수&rsquo; 칸으로 적습니다.
                정원초과 감액과 인력배치기준 위반 감액의 합이 급여비용의 50%를 초과해 급여비용의 50%를 산정한 경우에는
                &lsquo;최대감액적용&rsquo;에 &ldquo;Y&rdquo;를 적습니다(별첨 1 버목).
              </li>
              <li>
                <strong>산정총액과 본인부담금</strong> — &ldquo;산정총액은 서비스 분류코드별 단가에 고시 제20조, 제33조 및 제5장제3절
                급여비용의 감액산정 기준에 의해 산출된 산정금액의 소계를 합산하여 기재한다.&rdquo; 다만 주·야간보호급여의
                이동서비스비용·목욕서비스 가산금, 단기보호 기관 한시적 지원금 등은 산정총액에 넣지 않고, 수급자가 부담하지 않는 이
                항목들은 장기요양급여비용 총액을 적을 때 산정총액에 더합니다. &ldquo;본인부담금은 산정총액에 본인부담률을 곱한 금액에서
                10원 미만을 절사한 금액을 기재&rdquo;합니다(별첨 1 서목). 감액이 산정총액에 들어가므로, 감액이 적용된 달에 청구명세서에
                적는 본인부담금도 감액된 산정총액에 본인부담률을 곱해 계산합니다.
              </li>
              <li>
                <strong>끝수</strong> — 청구서와 청구명세서에 적는 장기요양급여비용 총액, 본인부담금, 청구액의 10원 미만 끝수는
                계산하지 않고(제14조 본문), 공단이 지급할 장기요양급여비용은 &ldquo;청구명세서 별로 끝수처리 한다.&rdquo;(제26조제3항)
                다만 &ldquo;급여비용 가산 및 감액산정에 따라 산출된 유형별 금액(소수점 이하 금액은 계산하지 아니한다.)의 합산금액 및
                복지용구 제품별 월대여 가격 산정방법에 따라 산출된 금액의 10원 미만의 끝수가 있을 때에는 반올림 한다.&rdquo;(제14조 단서)
              </li>
            </ul>
            <p>
              감액은 기관 전체가 아니라 수급자별 청구명세서(등급·본인부담률 등이 바뀌어 나뉘면 나뉜 명세서마다)의 산정총액에
              반영됩니다. 다만 감액의 10원 미만 반올림(제14조 단서, 고시 제52조제2항)에서 &lsquo;유형별 금액의 합산금액&rsquo;을 수급자별
              감산 기준금액마다 보는지, 명세서나 더 큰 합계로 보는지는 문장만으로 정해지지 않아 이 페이지는 수급자별 끝수 계산을 싣지
              않았습니다.
            </p>
          </div>
        </LtcBlock>

        <LtcFaq items={FAQ} />

        <LtcSources
          sources={STAFFING_VIOLATION_SOURCES}
          verifiedAt={STAFFING_VIOLATION_VERIFIED_AT}
          note={
            <p>
              제66조제1항의 식, 제3호 결원수별 감산점수 표, 제4호 감산유형점수 표와 제63조 감액 유형 표는 고시 본문에 그림으로만
              실려 있어, 그림을 내려받아 확대해 읽었습니다. 결원이 1명을 넘을 때의 점수(1명마다 3점 + 남은 결원의 점수), 입소자 수별
              감액률 표, 결원이 생기는 모양 표와 계산 예시는 원문 규칙을 적용해 케어브이가 계산한 값입니다. 청구명세서 칸과 끝수는
              「장기요양급여비용 청구 및 심사·지급업무 처리기준」(제2026-113호)의 별첨 1 작성요령(PDF·HWPX)을 2026년 12월 17일·18일에
              받아 같은 파일임을 확인했고, 본문은 18일에 다시 받아 제11조·제14조·제26조가 17일 받은 본문과 같음을 확인했습니다.
              페이지의 원문 대조일은 장기요양급여 고시를 대조한 날입니다.
            </p>
          }
        />

        <LtcRelated currentPath={PATH} />
      </LtcPage>
    </>
  );
}
