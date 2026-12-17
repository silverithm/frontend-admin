import { Metadata } from 'next';
import Link from 'next/link';
import {
  LtcBlock,
  LtcFaq,
  LtcPage,
  LtcRelated,
  LtcSources,
  buildLtcFaqJsonLd,
  type LtcFaqItem,
} from '@/components/ltc/LtcParts';
import ScrollTable from '@/components/ltc/ScrollTable';
import {
  ADMISSION_DAY,
  FAMILY_RESPITE_DAYS_PER_YEAR,
  FAMILY_RESPITE_DAYS_PER_YEAR_2025,
  HOME_CARE_COPAY_PERCENT,
  LONG_STAY_REDUCTION,
  SHORT_TERM_FEES_2026,
  SHORT_TERM_RAISE_ROWS,
  SHORT_TERM_SOURCES,
  SHORT_TERM_VERIFIED_AT,
  STAY_LIMIT,
  STAY_LIMIT_PRE2018,
  TEMPORARY_SUPPORT,
  copayExact,
  limitLeftAfter,
  monthlyLimit,
  percentOfWhole,
  shortTermFee,
  shortTermStay,
} from '@/lib/ltcShortTermCare';
import { claimCopay } from '@/lib/ltcCopayRounding';
import { OG_IMAGES, SITE_URL, buildBreadcrumbJsonLd, jsonLdScriptProps } from '@/lib/seo';

const PATH = '/ltc/short-term-care-fee-2026';
const URL = `${SITE_URL}${PATH}`;
const TITLE = '2026년 단기보호 수가표';
const DESCRIPTION =
  '2026년 단기보호 1일 수가는 1등급 74,060원, 2등급 68,580원, 3등급 63,350원, 4등급 61,680원, 5등급 60,000원입니다. 2025년 대비 인상액, 본인부담 15%와 9일 본인부담금, 월 9일·연장 기준, 가족휴가제, 입·퇴소일 12시간 산정까지 고시 원문과 대조했습니다.';

const won = (amount: number) => `${amount.toLocaleString('ko-KR')}원`;

// 2025년 대비 — 인상액은 원문 두 해의 금액을 뺀 값, 인상률은 그 인상액 ÷ 2025년 금액(케어브이 계산)
/** "1등급 2,090원, 2등급 1,940원, …" */
const RAISE_LIST = SHORT_TERM_RAISE_ROWS.map((row) => `${row.grade}등급 ${won(row.raise)}`).join(', ');
const RAISE_PERCENT_RANGE = (() => {
  const percents = SHORT_TERM_RAISE_ROWS.map((row) => row.percent);
  const min = Math.min(...percents).toFixed(2);
  const max = Math.max(...percents).toFixed(2);
  return min === max ? `${min}%` : `${min}~${max}%`;
})();
const RAISE_1 = SHORT_TERM_RAISE_ROWS[0];

const NINE = STAY_LIMIT.daysPerMonth;
const FIFTEEN = STAY_LIMIT_PRE2018.daysPerMonth;

// 예시 1 — 1등급, 9일(입·퇴소일 모두 12시간 이상)
const EX1 = shortTermStay({ dailyFee: shortTermFee('마-1'), fullDays: NINE });
// 예시 2 — 3등급, 15시 입소(9시간) + 7일 + 10시 퇴소(10시간)
const EX2_FULL = 7;
const EX2 = shortTermStay({ dailyFee: shortTermFee('마-3'), fullDays: EX2_FULL, shortDays: 2 });
// 예시 3 — 인지지원등급, 가족휴가제 단기보호 3일(마-5)
const EX3_DAYS = 3;
const EX3 = shortTermStay({ dailyFee: shortTermFee('마-5'), fullDays: EX3_DAYS });

const FIFTEEN_MAX = shortTermFee('마-1') * FIFTEEN;
const FIFTEEN_MIN = shortTermFee('마-5') * FIFTEEN;

export const metadata: Metadata = {
  title: `${TITLE} — 등급별 1일 급여비용·이용 기간·본인부담`,
  description: DESCRIPTION,
  keywords:
    '2026 단기보호 수가, 단기보호 수가표, 단기보호 급여비용, 단기보호 본인부담금, 단기보호 이용기간, 단기보호 월 9일, 장기요양 가족휴가제, 2026 장기요양 수가, 2025 단기보호 수가, 단기보호 수가 인상',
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
    question: '2026년 단기보호 수가는 얼마인가요?',
    answer:
      '1일당 급여비용은 1등급 74,060원, 2등급 68,580원, 3등급 63,350원, 4등급 61,680원, 5등급 60,000원입니다(장기요양급여 제공기준 및 급여비용 산정방법 등에 관한 고시 제37조제1항, 2026년 1월 1일 시행). 신체활동지원과 심신기능 유지·향상을 위한 교육·훈련비용이 포함되어 있어 수급자에게 따로 요구할 수 없습니다(제37조제2항).',
  },
  {
    question: '2025년보다 단기보호 수가가 얼마나 올랐나요?',
    answer: `1일당 급여비용이 ${RAISE_LIST} 올랐습니다(1등급은 ${won(RAISE_1.fee2025)}에서 ${won(RAISE_1.fee2026)}으로). 인상률은 ${RAISE_PERCENT_RANGE}입니다. 2025년 1월 1일 시행 보건복지부고시 제2024-295호의 제37조제1항 표와 2026년 1월 1일 시행 제2025-247호의 표를 비교한 값이고, 2025년 중 시행된 개정(제2025-27호·제2025-115호)에서는 이 표의 금액이 바뀌지 않았습니다. 장기요양 가족휴가제 이용일수도 2025년 연간 ${FAMILY_RESPITE_DAYS_PER_YEAR_2025}일에서 2026년 연간 ${FAMILY_RESPITE_DAYS_PER_YEAR}일로 늘었습니다(제36조의2제1항).`,
  },
  {
    question: '단기보호 본인부담금은 얼마인가요?',
    answer:
      '단기보호는 재가급여라 급여비용의 15%를 수급자가 냅니다(노인장기요양보험법 시행령 제15조의8제1호). 한 달에 9일을 이용하면 1등급 99,980원, 2등급 92,580원, 3등급 85,520원, 4등급 83,260원, 5등급 81,000원입니다. 급여비용에 15%를 곱하고 10원 미만을 버린 금액입니다(장기요양급여비용 청구 및 심사·지급업무 처리기준 제14조·별첨 1). 식사재료비와 이·미용비는 비급여대상이라 이 금액과 별도입니다(시행규칙 제14조제1항). 의료급여법 제3조제1항제1호의 수급자는 본인부담금을 내지 않고, 감경 대상자는 본인부담금의 100분의 60 범위에서 차등 감경될 수 있습니다(법 제40조제2항·제4항).',
  },
  {
    question: '단기보호는 한 달에 며칠까지 이용할 수 있나요?',
    answer:
      '월 9일 이내입니다(노인장기요양보험법 시행규칙 제11조제1항). 가족 등의 외유·외출, 병원치료, 집안 경조사 등 갑작스러운 사정으로 돌볼 가족 등이 없거나, 이사·공사 같은 주거환경의 일시적인 변화가 있거나, 그 밖에 연장할 수밖에 없는 불가피한 사정이 있어 수급자가 특별히 요청하면 월 한도액과 관계없이 1회 9일 이내의 범위에서 연간 4회까지 연장할 수 있습니다(고시 제36조제3항). 2017년 12월 31일 이전에 지정을 받은 장기요양기관 또는 설치 신고를 한 재가장기요양기관에서 받으면 월 15일 이내이고, 1회 15일 이내의 범위에서 연간 2회까지 연장할 수 있습니다(시행규칙 제11조제2항).',
  },
  {
    question: '단기보호 비용도 재가급여 월 한도액에 들어가나요?',
    answer:
      '들어갑니다. 단기보호는 재가급여라 등급별 월 한도액 범위에서 이용하고, 한도를 넘은 비용은 수급자가 전부 부담합니다(고시 제13조제6항). 다만 제36조제3항 단서에 따라 연장해 이용한 단기보호급여비용과 장기요양 가족휴가제 급여비용은 월 한도액에 포함되지 않습니다(제13조제2항제5호). 단기보호만 이용하면 9일을 모두 써도 모든 등급에서 월 한도액 안입니다.',
  },
  {
    question: '장기요양 가족휴가제로 단기보호를 이용하면 비용은 어떻게 되나요?',
    answer:
      '1·2등급 수급자 또는 치매가 있는 수급자는 연간 12일 이내에서 월 한도액과 관계없이 단기보호를 이용하거나 1회 12시간의 종일 방문요양을 이용할 수 있습니다(고시 제36조의2제1항). 단기보호 급여비용은 제37조·제38조를 준용해 위 표 금액으로 산정하고, 인지지원등급 수급자는 마-5(60,000원)를 산정합니다(제36조의3제1항).',
  },
  {
    question: '입소한 날과 퇴소한 날도 하루치 수가를 내나요?',
    answer:
      '단기보호 급여비용은 일 단위로 산정하고 1일은 0시부터 24시까지입니다. 입·퇴소 당일 급여제공 시간이 12시간 이상이면 급여비용의 100%, 12시간 미만이면 50%를 산정합니다(고시 제38조제1항·제2항).',
  },
  {
    question: '인지지원등급도 단기보호를 이용할 수 있나요?',
    answer:
      '인지지원등급 수급자는 주·야간보호급여(치매전담실 포함), 장기요양 가족휴가제에 따른 단기보호급여와 종일 방문요양급여, 기타재가급여만 이용할 수 있습니다(고시 제2조제3항). 그래서 단기보호는 가족휴가제(연간 12일)로만 이용하고, 급여비용은 마-5(60,000원)입니다(제36조의3제1항).',
  },
];

const datasetJsonLd = {
  '@context': 'https://schema.org',
  '@type': 'Dataset',
  '@id': `${URL}#dataset`,
  name: '2026년 단기보호 1일 급여비용(수가)표와 본인부담금',
  description:
    '장기요양급여 제공기준 및 급여비용 산정방법 등에 관한 고시 제37조제1항의 단기보호 1일당 급여비용(분류번호 마-1~마-5, 2026년 1월 1일 시행)을 옮기고, 시행령 제15조의8 재가급여 본인부담률 15%와 제13조제1항 재가급여 월 한도액으로 1일·9일 본인부담금(9일은 10원 미만 절사)과 9일 이용 뒤 남는 월 한도액을 계산한 표입니다. 2025년 1월 1일 시행 금액(보건복지부고시 제2024-295호 제37조제1항)과 인상액을 함께 적었습니다.',
  url: URL,
  inLanguage: 'ko-KR',
  temporalCoverage: '2026',
  dateModified: SHORT_TERM_VERIFIED_AT,
  isBasedOn: SHORT_TERM_SOURCES.map((source) => source.url),
  variableMeasured: [
    '분류번호',
    '장기요양등급',
    '1일당 급여비용(원)',
    '본인부담금(원)',
    '재가급여 월 한도액(원)',
    '2025년 1일당 급여비용(원)',
    '2025년 대비 인상액(원)',
  ],
  creator: { '@type': 'Organization', '@id': `${SITE_URL}/#organization`, name: '케어브이' },
  publisher: { '@id': `${SITE_URL}/#organization` },
};

const breadcrumbJsonLd = buildBreadcrumbJsonLd([
  { name: '장기요양 기준표', path: '/ltc' },
  { name: TITLE, path: PATH },
]);

export default function ShortTermCareFee2026Page() {
  return (
    <>
      <script {...jsonLdScriptProps(datasetJsonLd)} />
      <script {...jsonLdScriptProps(buildLtcFaqJsonLd(URL, FAQ))} />
      <script {...jsonLdScriptProps(breadcrumbJsonLd)} />

      <LtcPage
        title={TITLE}
        verifiedAt={SHORT_TERM_VERIFIED_AT}
        lede={
          <>
            <p>
              <strong>
                2026년 단기보호 1일 수가는 1등급 74,060원, 2등급 68,580원, 3등급 63,350원, 4등급 61,680원, 5등급 60,000원입니다.
              </strong>
            </p>
            <p>
              보건복지부 고시 제37조제1항의 금액이며 2026년 1월 1일부터 적용됩니다. 2025년보다 {RAISE_LIST} 올랐습니다. 단기보호는 재가급여라 본인부담은 이 금액의
              15%이고(의료급여 수급자·감경 대상은 다름), 1등급이 9일 이용하면 급여비용 {won(EX1.totalFee)}의 15%에서
              10원 미만을 버린 {won(EX1.copay)}입니다. 이용 기간은 월 9일 이내이고(2017년 12월 31일 이전에 지정받은 기관 등은 월 15일), 그 안의 비용은 재가급여 월 한도액에 들어갑니다.
              식사재료비·이미용비는 비급여라 따로 냅니다.
            </p>
          </>
        }
      >
        <LtcBlock
          title="단기보호 1일 급여비용 — 고시 제37조제1항"
          description={
            <p>
              단위 원, 1일당. 단기보호 급여비용은 장기요양 등급과 급여제공일수를 기준으로 산정합니다(노인장기요양보험법 시행규칙
              제32조제1호라목).
            </p>
          }
        >
          <ScrollTable>
            <table className="carev-ltc-table">
              <thead>
                <tr>
                  <th scope="col">분류번호</th>
                  <th scope="col">분류</th>
                  <th scope="col" className="carev-ltc-num carev-ltc-focus">1일 금액</th>
                </tr>
              </thead>
              <tbody>
                {SHORT_TERM_FEES_2026.map((row) => (
                  <tr key={row.code}>
                    <th scope="row">{row.code}</th>
                    <td>장기요양 {row.grade}등급</td>
                    <td className="carev-ltc-num carev-ltc-focus">{won(row.fee)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </ScrollTable>
          <div className="carev-ltc-prose">
            <ul>
              <li>
                이 금액에는 신체활동지원 및 심신기능 유지·향상을 위한 교육·훈련비용 등이 포함되며, 이를 수급자에게 따로 요구해서는 안
                됩니다(제37조제2항).
              </li>
              <li>
                인지지원등급 행은 표에 없습니다. 인지지원등급 수급자는 장기요양 가족휴가제(제36조의2제1항)로만 단기보호를 이용할 수
                있고(제2조제3항), 이때 급여비용은 마-5({won(shortTermFee('마-5'))})를 산정합니다(제36조의3제1항).
              </li>
              <li>
                단기보호는 수급자를 일정 기간 장기요양기관에 보호하며 신체활동 지원과 심신기능의 유지·향상을 위한 교육·훈련 등을 제공하는
                재가급여입니다(노인장기요양보험법 제23조제1항제1호마목). 그래서 본인부담률과 월 한도액은 재가급여 기준을 따릅니다.
              </li>
            </ul>
          </div>
        </LtcBlock>

        <LtcBlock
          title="2025년 금액과 인상액"
          description={
            <p>
              단위 원, 1일당. 2025년 금액은 2025년 1월 1일 시행 보건복지부고시 제2024-295호의 제37조제1항 표이고, 2025년 중 시행된
              개정(제2025-27호·제2025-115호)에서는 이 표의 금액이 바뀌지 않았습니다. 인상액은 두 해의 금액을 케어브이가 뺀 값이고, 인상률은 인상액 ÷
              2025년 금액(소수 둘째 자리 반올림)입니다.
            </p>
          }
        >
          <ScrollTable>
            <table className="carev-ltc-table">
              <thead>
                <tr>
                  <th scope="col">분류번호</th>
                  <th scope="col">분류</th>
                  <th scope="col" className="carev-ltc-num">2025년</th>
                  <th scope="col" className="carev-ltc-num">2026년</th>
                  <th scope="col" className="carev-ltc-num carev-ltc-focus">인상액</th>
                  <th scope="col" className="carev-ltc-num">인상률</th>
                </tr>
              </thead>
              <tbody>
                {SHORT_TERM_RAISE_ROWS.map((row) => (
                  <tr key={row.code}>
                    <th scope="row">{row.code}</th>
                    <td>장기요양 {row.grade}등급</td>
                    <td className="carev-ltc-num">{won(row.fee2025)}</td>
                    <td className="carev-ltc-num">{won(row.fee2026)}</td>
                    <td className="carev-ltc-num carev-ltc-focus">{won(row.raise)}</td>
                    <td className="carev-ltc-num">{row.percent.toFixed(2)}%</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </ScrollTable>
          <div className="carev-ltc-prose">
            <ul>
              <li>
                인상률은 다섯 칸 모두 {RAISE_PERCENT_RANGE} 사이입니다. 2026년 금액을 정한 보건복지부고시 제2025-247호의 개정이유에서
                제37조에 관한 내용은 &lsquo;장기요양위원회에서 심의·의결한 2026년 급여유형별 급여비용을 고시&rsquo;한다는 것뿐입니다.
              </li>
              <li>
                같은 제2025-247호가 장기요양 가족휴가제 이용일수를 연간 {FAMILY_RESPITE_DAYS_PER_YEAR_2025}일에서{' '}
                {FAMILY_RESPITE_DAYS_PER_YEAR}일로 늘렸습니다(제36조의2제1항). 2026년 기준은 아래 &lsquo;장기요양 가족휴가제&rsquo;에
                정리했습니다.
              </li>
            </ul>
          </div>
        </LtcBlock>

        <LtcBlock
          title="본인부담금과 월 한도액 — 1일·9일"
          description={
            <p>
              재가급여 본인부담률 {HOME_CARE_COPAY_PERCENT}%(노인장기요양보험법 시행령 제15조의8제1호)와 재가급여 월 한도액(고시
              제13조제1항)으로 케어브이가 계산한 값입니다. 9일 본인부담은 10원 미만을 버렸습니다. 가산·감액, 입·퇴소일 50% 산정, 비급여(식사재료비
              등)는 넣지 않았습니다.
            </p>
          }
        >
          <ScrollTable>
            <table className="carev-ltc-table">
              <thead>
                <tr>
                  <th scope="col">등급</th>
                  <th scope="col" className="carev-ltc-num">1일 급여비용</th>
                  <th scope="col" className="carev-ltc-num">1일 본인부담</th>
                  <th scope="col" className="carev-ltc-num">9일 급여비용</th>
                  <th scope="col" className="carev-ltc-num carev-ltc-focus">9일 본인부담</th>
                  <th scope="col" className="carev-ltc-num">월 한도액</th>
                  <th scope="col" className="carev-ltc-num">9일 뒤 남는 한도</th>
                </tr>
              </thead>
              <tbody>
                {SHORT_TERM_FEES_2026.map((row) => (
                  <tr key={row.code}>
                    <th scope="row">
                      {row.grade}등급 ({row.code})
                    </th>
                    <td className="carev-ltc-num">{won(row.fee)}</td>
                    <td className="carev-ltc-num">{won(copayExact(row.fee))}</td>
                    <td className="carev-ltc-num">{won(row.fee * NINE)}</td>
                    <td className="carev-ltc-num carev-ltc-focus">{won(claimCopay(row.fee * NINE, HOME_CARE_COPAY_PERCENT))}</td>
                    <td className="carev-ltc-num">{won(monthlyLimit(row.grade))}</td>
                    <td className="carev-ltc-num">{won(limitLeftAfter(row.grade, NINE))}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </ScrollTable>
          <div className="carev-ltc-prose">
            <ul>
              <li>
                장기요양기관이 공단에 내는 청구명세서의 본인부담금은 &lsquo;산정총액에 본인부담률을 곱한 금액에서 10원 미만을 절사한
                금액&rsquo;입니다(「장기요양급여비용 청구 및 심사·지급업무 처리기준」 별첨 1 작성요령, 끝수 규정은 제14조). 명세서는 수급자별로 한 달 치를 합쳐 쓰므로(제11조제1항)
                하루치가 아니라 한 달 금액에서 한 번 버립니다. 그달에 등급이나 본인부담률 등이 바뀌면 명세서를 나눠 쓰고(제11조제2항) 나눈
                명세서마다 버립니다. 3등급 9일이면 {won(copayExact(shortTermFee('마-3') * NINE))}이{' '}
                {won(claimCopay(shortTermFee('마-3') * NINE, HOME_CARE_COPAY_PERCENT))}이 됩니다. 1일 칸은 버리기 전 계산값입니다.
              </li>
              <li>
                &lsquo;9일 뒤 남는 한도&rsquo;는 그달 단기보호만 9일 이용했을 때 방문요양·주·야간보호 등 다른 재가급여(복지용구 제외)에
                쓸 수 있는 월 한도액입니다. 단기보호만 이용하면 9일을 모두 써도 모든 등급에서 월 한도액 안이고, 월 15일인 기관에서 15일을 이용해도
                급여비용이 1등급 {won(FIFTEEN_MAX)}~5등급 {won(FIFTEEN_MIN)}으로 월 한도액보다 적습니다.
              </li>
              <li>
                월 한도액을 넘는 비용은 수급자가 전부 부담합니다(고시 제13조제6항, 노인장기요양보험법 제40조제3항제3호). 등급별 한도와
                추가 산정 조건은 <Link href="/ltc/monthly-limit-2026">2026년 장기요양 등급별 월 한도액</Link>에 있습니다.
              </li>
              <li>
                「의료급여법」 제3조제1항제1호에 따른 수급자는 본인부담금을 내지 않고, 같은 항 제2호~제9호의 수급권자, 소득·재산 등이 고시
                금액 이하인 사람, 천재지변 등으로 생계가 곤란한 사람은 본인부담금의 100분의 60 범위에서 차등 감경될 수 있습니다(법
                제40조제2항·제4항).
              </li>
            </ul>
          </div>
        </LtcBlock>

        <LtcBlock title="한 달에 며칠까지 — 월 9일과 연장">
          <div className="carev-ltc-prose">
            <ul>
              <li>
                단기보호 급여를 받을 수 있는 기간은 <strong>월 {STAY_LIMIT.daysPerMonth}일 이내</strong>입니다(노인장기요양보험법
                시행규칙 제11조제1항, 고시 제36조제3항).
              </li>
              <li>
                다음 사유로 수급자의 특별한 요청이 있으면 월 한도액과 관계없이 1회 {STAY_LIMIT.extensionDays}일 이내의 범위에서
                연간(1월 1일~12월 31일) {STAY_LIMIT.extensionsPerYear}회까지 연장해 이용할 수 있습니다(고시 제36조제3항).
                <ol>
                  <li>가족 등의 외유·외출, 병원치료, 집안 경조사 등 갑작스러운 사정으로 수급자를 돌볼 가족 등이 없는 경우</li>
                  <li>주거환경의 일시적인 변화(이사, 공사 등)가 발생한 경우</li>
                  <li>그 밖에 단기보호 급여 제공 기간을 연장할 수밖에 없는 불가피한 사정이 있는 경우</li>
                </ol>
              </li>
              <li>
                이렇게 연장해 이용한 단기보호급여비용은 재가급여 월 한도액에 포함되지 않습니다(제13조제2항제5호).
              </li>
              <li>
                2017년 12월 31일 이전에 지정을 받은 장기요양기관 또는 설치 신고를 한 재가장기요양기관에서 단기보호를 받으면 기간은{' '}
                <strong>월 {STAY_LIMIT_PRE2018.daysPerMonth}일 이내</strong>이고, 같은 사유가 있으면 1회{' '}
                {STAY_LIMIT_PRE2018.extensionDays}일 이내의 범위에서 연간 {STAY_LIMIT_PRE2018.extensionsPerYear}회까지 연장할 수
                있습니다(시행규칙 제11조제2항).
              </li>
              <li>
                수급자는 같은 시간에 방문요양·방문목욕·방문간호·주·야간보호·단기보호 급여를 2가지 이상 받을 수 없습니다(시행규칙
                제17조제2항 — 방문목욕과 방문간호, 방문요양과 방문간호는 부득이한 경우 예외).
              </li>
            </ul>
          </div>
        </LtcBlock>

        <LtcBlock title="장기요양 가족휴가제 — 연간 12일, 월 한도액과 별도">
          <div className="carev-ltc-prose">
            <ul>
              <li>
                가정에서 1·2등급 수급자 또는 치매가 있는 수급자를 돌보는 가족의 휴식을 위해, 1·2등급 수급자 또는 치매가 있는 수급자는
                연간 {FAMILY_RESPITE_DAYS_PER_YEAR}일 이내에서 월 한도액과 관계없이 단기보호를 이용하거나 방문요양을 1회 12시간
                동안(종일 방문요양) 이용할 수 있습니다. 종일 방문요양 2회는 1일로 셉니다(고시 제36조의2제1항).
              </li>
              <li>
                가족휴가제 단기보호의 급여비용은 제37조·제38조를 준용하므로 위 표 금액과 같고, 인지지원등급 수급자는 마-5(
                {won(shortTermFee('마-5'))})를 산정합니다(제36조의3제1항).
              </li>
              <li>가족휴가제 급여비용은 재가급여 월 한도액에 포함되지 않습니다(제13조제2항제5호).</li>
              <li>
                2025년에는 연간 {FAMILY_RESPITE_DAYS_PER_YEAR_2025}일 이내였고, 2026년 1월 1일 시행 보건복지부고시 제2025-247호가{' '}
                {FAMILY_RESPITE_DAYS_PER_YEAR}일로 늘렸습니다.
              </li>
              <li>
                종일 방문요양 급여비용은 <Link href="/ltc/home-care-fee-2026">2026년 방문요양 수가표</Link>에 정리했습니다.
              </li>
            </ul>
          </div>
        </LtcBlock>

        <LtcBlock title="입소일·퇴소일, 같은 날 두 급여 — 고시 제38조">
          <div className="carev-ltc-prose">
            <ul>
              <li>단기보호 급여비용은 일 단위로 산정하며 1일은 0시부터 24시까지입니다(제38조제1항).</li>
              <li>
                입·퇴소 당일 급여제공 시간이 <strong>{ADMISSION_DAY.fullHours}시간 이상</strong>이면 급여비용의 100%,{' '}
                <strong>{ADMISSION_DAY.fullHours}시간 미만</strong>이면 {ADMISSION_DAY.shortPercent}%를 산정합니다(제38조제2항).
                50%는{' '}
                {SHORT_TERM_FEES_2026.map((row) => `${row.grade}등급 ${won(percentOfWhole(row.fee, ADMISSION_DAY.shortPercent))}`).join(', ')}
                입니다.
              </li>
              <li>
                동일 부지 안에서 같은 대표자가 운영하는 여러 주·야간보호기관·단기보호기관·시설급여기관이 같은 날 같은 수급자에게 여러 급여를
                제공한 경우와, 기관기호가 같은 장기요양기관에서 같은 수급자에게 같은 날 주·야간보호급여 또는 단기보호급여를 제공한 경우에는
                하나의 급여에 대해서만 급여비용을 산정할 수 있습니다(제38조제3항, 제32조제9항).
              </li>
              <li>
                단기보호와 시설급여를 병설하는 기관이 같은 수급자에게 같은 달 단기보호와 시설급여를 모두 제공하면 한 종류의 급여비용만
                산정합니다(제38조제4항). 시설급여(노인요양시설·노인요양공동생활가정) 비용도 이 산정 방법을 준용합니다(제45조제1항) —{' '}
                <Link href="/ltc/nursing-home-fee-2026">2026년 요양원 수가표</Link>.
              </li>
            </ul>
          </div>
        </LtcBlock>

        <LtcBlock title="2017년 이전 지정 기관의 91일째부터 감산 — 고시 제38조제5항">
          <div className="carev-ltc-prose">
            <ul>
              <li>
                시행규칙 제11조제2항에 따른 장기요양기관(2017년 12월 31일 이전 지정 등)의 단기보호 급여비용은 수급자별 급여비용
                산정일수에 따라 이용일 {LONG_STAY_REDUCTION[0].fromDay}일째부터 {LONG_STAY_REDUCTION[0].toDay}일까지는 1일당 급여비용의{' '}
                {LONG_STAY_REDUCTION[0].percent}%를, {LONG_STAY_REDUCTION[1].fromDay}일째부터 {LONG_STAY_REDUCTION[1].toDay}일까지는{' '}
                {LONG_STAY_REDUCTION[1].percent}%를 감산해 산정합니다(제38조제5항제1호·제2호).
              </li>
              <li>
                퇴소 후 재입소하면 이전 단기보호 이용일수를 합산하고, 수급자별 산정일수는 연간(1월 1일~12월 31일)으로 적용합니다(같은 항
                제3호·제4호).
              </li>
              <li>감산한 금액의 원 단위 처리는 이 조문에 없어 감산 금액표는 싣지 않았습니다.</li>
            </ul>
          </div>
        </LtcBlock>

        <LtcBlock title="단기보호기관 한시적 지원금 — 고시 제38조의2">
          <div className="carev-ltc-prose">
            <ul>
              <li>
                단기보호기관이 수급자에게 급여를 제공하면 수급자 1인당 <strong>월 {won(TEMPORARY_SUPPORT.monthly)}</strong>을 산정하고,
                이용일수가 월 {TEMPORARY_SUPPORT.shortMaxDays}일 이하인 수급자는 월 {won(TEMPORARY_SUPPORT.shortMonthly)}을
                산정합니다(제38조의2제1항제1호).
              </li>
              <li>
                이 비용은 최초 산정 월부터 {TEMPORARY_SUPPORT.months}개월까지 월 1회 산정하고, 수급자가 부담하지 않습니다(같은 항
                제2호·제3호). 이용일은 급여비용을 산정한 날을 기준으로 하고, 급여를 제공하지 않은 월에는 산정하지 않습니다(제2항·제3항).
              </li>
              <li>
                이 지원금은 2028년 12월 31일까지 단기보호기관으로 사업을 개시한 기관에 한하여 지급합니다(부칙 &lt;제2023-289호&gt; 제2조).
              </li>
            </ul>
          </div>
        </LtcBlock>

        <LtcBlock title="수가에 들어 있는 것, 따로 내는 것">
          <div className="carev-ltc-prose">
            <ul>
              <li>
                단기보호기관은 하루에 3회 이상 영양, 수급자의 기호와 건강상태 등을 고려해 규칙적인 식사를 제공해야 합니다(고시
                제36조제2항). 다만 <strong>식사재료비</strong>는 장기요양급여의 범위에서 제외되는 비급여대상입니다(노인장기요양보험법
                시행규칙 제14조제1항제1호).
              </li>
              <li>
                비급여대상은 ① 식사재료비 ② 상급침실 이용에 따른 추가비용 ③ 이·미용비 ④ 그 밖에 일상생활에 통상 필요한 것과 관련된
                비용으로 보건복지부장관이 고시한 비용입니다(시행규칙 제14조제1항). ②는 노인요양시설 또는 노인요양공동생활가정에서 본인이
                원해 1인실 또는 2인실을 이용하는 경우의 항목입니다. 비급여 비용은 위 수가와 본인부담 15%에 들어 있지 않습니다.
              </li>
              <li>장기요양기관은 비급여대상과 항목별 비용을 수급자가 잘 볼 수 있는 곳에 게시해야 합니다(시행규칙 제15조).</li>
            </ul>
          </div>
        </LtcBlock>

        <LtcBlock title="가산·감액">
          <div className="carev-ltc-prose">
            <ul>
              <li>
                단기보호기관도 인력추가배치 가산(인력배치기준을 넘겨 배치하고 요양보호사 1인당 입소자 수가 3.75명 미만 등 — 고시
                제55조제1항), 간호사배치 가산(제59조), 야간직원배치 가산(제60조제3항), 맞춤형서비스제공 가산(제62조 — 치매전담형
                장기요양기관은 제외)의 대상이고,
                정원초과 감액(제65조)과 인력배치기준 위반 감액(제66조)도 적용됩니다. 이 페이지의 표와 예시에는 넣지 않았습니다.
              </li>
              <li>
                가산·감액이 적용되는 급여비용은 월 한도액 범위 안의 비용이고, 연장 이용분과 가족휴가제 급여비용(제13조제2항제5호)은
                포함합니다(제52조제1항).
              </li>
              <li>
                정원을 넘겨 운영한 날의 산정비율 표는 주·야간보호기관과 같습니다 —{' '}
                <Link href="/ltc/daycare-over-capacity">주·야간보호 정원초과 감액</Link>.
              </li>
            </ul>
          </div>
        </LtcBlock>

        <LtcBlock
          title="계산 예시"
          description={
            <p>
              가산·감액과 비급여 없이 본인부담률 15%(일반)를 적용했습니다. 본인부담금은 그달 급여비용 합계의 15%에서 10원
              미만을 버린 금액입니다(시행령 제15조의8제1호, 처리기준 제14조).
            </p>
          }
        >
          <div className="carev-ltc-prose">
            <h3>예시 1 — 1등급, 9일(입소일·퇴소일 모두 12시간 이상)</h3>
            <ol>
              <li>급여비용: 74,060원 × 9일 = {won(EX1.totalFee)}.</li>
              <li>
                본인부담금: {won(EX1.totalFee)} × 15% = {won(copayExact(EX1.totalFee))}에서 10원 미만을 버려{' '}
                <strong>{won(EX1.copay)}</strong>, 공단 부담 {won(EX1.insurerShare)}.
              </li>
            </ol>

            <h3>예시 2 — 3등급, 오후 3시 입소 + 7일 + 오전 10시 퇴소</h3>
            <ol>
              <li>
                입소일은 15시~24시 9시간, 퇴소일은 0시~10시 10시간으로 둘 다 12시간 미만이라 63,350원 × 50% ={' '}
                {won(percentOfWhole(shortTermFee('마-3'), ADMISSION_DAY.shortPercent))} × 2일 ={' '}
                {won(percentOfWhole(shortTermFee('마-3'), ADMISSION_DAY.shortPercent) * 2)}.
              </li>
              <li>
                그 사이 {EX2_FULL}일: 63,350원 × {EX2_FULL}일 = {won(shortTermFee('마-3') * EX2_FULL)}. 합계 {won(EX2.totalFee)}.
              </li>
              <li>
                본인부담금: {won(EX2.totalFee)} × 15% = <strong>{won(EX2.copay)}</strong>, 공단 부담 {won(EX2.insurerShare)}.
              </li>
            </ol>

            <h3>예시 3 — 인지지원등급, 가족휴가제로 단기보호 3일</h3>
            <ol>
              <li>
                1일째 오전 8시 입소, 3일째 오후 8시 퇴소면 입소일 16시간·퇴소일 20시간으로 모두 12시간 이상입니다. 인지지원등급은 마-5를
                산정하므로 60,000원 × {EX3_DAYS}일 = {won(EX3.totalFee)}.
              </li>
              <li>
                본인부담금: {won(EX3.totalFee)} × 15% = <strong>{won(EX3.copay)}</strong>, 공단 부담 {won(EX3.insurerShare)}.
                가족휴가제 급여비용이라 월 한도액에 포함되지 않습니다(제13조제2항제5호).
              </li>
            </ol>
            <p>
              위 금액에 식사재료비 등 비급여 비용이 더해집니다. 단기보호를 다른 재가급여와 함께 쓰는 달은 단기보호 급여비용(연장분·가족휴가제
              제외)과 다른 재가급여 비용을 합쳐 월 한도액과 비교합니다(제13조제1항·제2항).
            </p>
          </div>
        </LtcBlock>

        <LtcFaq items={FAQ} />

        <LtcSources
          sources={SHORT_TERM_SOURCES}
          verifiedAt={SHORT_TERM_VERIFIED_AT}
          note={
            <p>
              제37조제1항과 제13조제1항의 표는 국가법령정보센터 본문에 그림으로만 실려 있어, 현행 제2026-189호(2026년 10월 1일 시행)와
              연혁 제2025-247호(2026년 1월 1일 시행) 두 판의 그림을 내려받아 확대해 칸마다 읽고, 국민건강보험공단 건강Law에 올라 있는 현행
              고시 전문 PDF의 글자와 한 칸씩 대조했습니다(단기보호 5칸, 월 한도액 6칸 모두 일치). 두 판의 단기보호 조문(제36조~제38조의2)과
              제13조 글자도 같습니다. 2025년 금액은 2025년에 시행된 연혁 세 판(제2024-295호·제2025-27호·제2025-115호)의 제37조제1항
              그림을 읽고, 건강Law 연혁에 첨부된 제2024-295호 일부개정고시 PDF의 글자(개정문과 신·구조문대비표)와 대조했습니다(5칸 모두
              일치). 세 판의 표 값은 서로 같고, 국가법령정보센터 연혁 목록에서 2025년에 시행된 판은 이 셋입니다. 2026년 1월 1일 시행 금액은
              건강Law 연혁 제2025-247호판 고시 전문 PDF의 글자와도 같습니다. 가족휴가제의 2025년 일수(연간 11일)는 2025년에 시행된 세 판의
              제36조의2 글자와 제2025-247호 개정문으로 확인했습니다. 2025년 금액·일수와 출처 목록의 제2024-295호·건강Law 연혁 두 항목은
              2026년 12월 12일에 받아 대조했습니다. 본인부담금의 10원 미만 절사는 「장기요양급여비용 청구 및 심사·지급업무 처리기준」(보건복지부고시 제2026-113호)
              제10조·제11조·제14조와 별첨 1 작성요령을 2026년 12월 17일에 국가법령정보센터에서 받아 확인했습니다. 2026년 5월 13일까지 시행된
              이전 판(제2025-66호)의 제14조와 별첨 1의 본인부담금 문장도 같습니다.
              본인부담금 표, 계산 예시, 인상액·인상률은 원문 금액으로 케어브이가 계산한 값입니다.
            </p>
          }
        />

        <LtcRelated currentPath={PATH} />
      </LtcPage>
    </>
  );
}
