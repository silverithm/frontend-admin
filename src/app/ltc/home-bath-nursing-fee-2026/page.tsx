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
  BATH_FEES_2026,
  BATH_NURSING_RAISE_ROWS,
  BATH_PER_WEEK,
  BATH_SEVERE_ADD_ON,
  BATH_SOLO_WASH,
  BATH_TIME_RULE,
  DEMENTIA_FIRST_NURSING,
  FAMILY_NURSE_DAYS_PER_MONTH,
  FIRST_NURSING_FREE_VISITS,
  GRADE5_NURSING,
  HOME_BATH_NURSING_SOURCES,
  HOME_BATH_NURSING_VERIFIED_AT,
  HOME_CARE_COPAY_PERCENT,
  NURSING_FEES_2026,
  NURSING_ORDER_COPAY_PERCENT,
  NURSING_ORDER_FEES_2026,
  NURSING_ORDER_VALID_DAYS,
  NURSING_STAFF_ADD_ON,
  TEAM_LEADER_BATH_PERCENT,
  bathFee,
  bathFeeForMinutes,
  bathSevereAddOn,
  copayExact,
  monthlyLimit,
  nursingFee,
  nursingRowForMinutes,
  percentOfWhole,
  raiseRowsOf,
  visitsTotal,
  type BathNursingRaiseRow,
} from '@/lib/ltcHomeBathNursing';
import { claimCopay, rawCopay } from '@/lib/ltcCopayRounding';
import { OG_IMAGES, SITE_URL, buildBreadcrumbJsonLd, jsonLdScriptProps } from '@/lib/seo';

const PATH = '/ltc/home-bath-nursing-fee-2026';
const URL = `${SITE_URL}${PATH}`;
const TITLE = '2026년 방문목욕·방문간호 수가표';
const DESCRIPTION =
  '2026년 방문목욕 수가는 차량 내 목욕 88,990원, 가정 내 목욕 80,230원, 차량 미이용 50,100원, 방문간호는 15분 이상 30분 미만 42,880원, 30분 이상 60분 미만 53,770원, 60분 이상 64,690원입니다. 2025년 대비 인상액, 주 1회, 간호사 가산, 지시서 발급비용, 본인부담 15%를 고시 원문과 대조했습니다.';

const won = (amount: number) => `${amount.toLocaleString('ko-KR')}원`;

// 2025년 대비 — 인상액은 원문 두 해의 금액을 뺀 값, 인상률은 그 인상액 ÷ 2025년 금액(케어브이 계산)
const BATH_RAISES = raiseRowsOf('bath');
const NURSING_RAISES = raiseRowsOf('nursing');
const ORDER_RAISES = raiseRowsOf('order');
const BATH_NAME: Readonly<Record<string, string>> = { '나-1': '차량 내 목욕', '나-2': '가정 내 목욕', '나-3': '차량 미이용' };
/** "차량 내 목욕 2,510원, 가정 내 목욕 2,260원, 차량 미이용 1,410원" */
const BATH_RAISE_LIST = BATH_RAISES.map((row) => `${BATH_NAME[row.code]} ${won(row.raise)}`).join(', ');
/** "15분 이상 30분 미만 1,170원, 30분 이상 60분 미만 1,460원, 60분 이상 1,760원" */
const NURSING_RAISE_LIST = NURSING_RAISES.map(
  (row) => `${NURSING_FEES_2026.find((r) => r.code === row.code)!.label.replace(' ~ ', ' ')} ${won(row.raise)}`
).join(', ');
const percentRange = (rows: ReadonlyArray<BathNursingRaiseRow>) => {
  const percents = rows.map((row) => row.percent);
  const min = Math.min(...percents).toFixed(2);
  const max = Math.max(...percents).toFixed(2);
  return min === max ? `${min}%` : `${min}~${max}%`;
};
const RAISE_BATH_1 = BATH_RAISES[0];

const FOUR = 4;

// 예시 1 — 2등급, 차량 이용 가정 내 목욕(나-2) 70분·요양보호사 2명, 한 달 4회
const EX1_FEE = bathFeeForMinutes('나-2', 70) as number;
const EX1 = visitsTotal(EX1_FEE, FOUR);
const EX1_SEVERE = bathSevereAddOn(2, 70);
// 예시 2 — 4등급, 차량 미이용(나-3) 50분·요양보호사 2명, 한 달 4회
const EX2_FEE = bathFeeForMinutes('나-3', 50) as number;
const EX2 = visitsTotal(EX2_FEE, FOUR);
// 예시 3 — 3등급, 간호사 40분(다-2) 월 2회
const EX3_ROW = nursingRowForMinutes(40)!;
const EX3_VISITS = 2;
const EX3 = visitsTotal(EX3_ROW.fee, EX3_VISITS);

const MOST_EXPENSIVE_FOUR = visitsTotal(bathFee('나-1'), FOUR).totalFee;

const COPAY_ROWS: ReadonlyArray<{ code: string; label: string; fee: number }> = [
  ...BATH_FEES_2026.map((r) => ({ code: r.code, label: `방문목욕 ${r.short}`, fee: r.fee })),
  ...NURSING_FEES_2026.map((r) => ({ code: r.code, label: `방문간호 ${r.label.replace(' ~ ', '~')}`, fee: r.fee })),
];

export const metadata: Metadata = {
  title: `${TITLE} — 1회 급여비용·산정 기준·본인부담`,
  description: DESCRIPTION,
  keywords:
    '2026 방문목욕 수가, 방문목욕 수가표, 방문목욕 급여비용, 2026 방문간호 수가, 방문간호 수가표, 방문간호 본인부담금, 방문간호지시서 발급비용, 방문목욕 주 1회, 2026 장기요양 수가, 2025 방문목욕 수가, 방문간호 수가 인상',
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
    question: '2026년 방문목욕 수가는 얼마인가요?',
    answer:
      '1회 방문당 방문목욕 차량을 이용한 차량 내 목욕(나-1) 88,990원, 차량을 이용한 가정 내 목욕(나-2) 80,230원, 차량을 이용하지 않은 경우(나-3) 50,100원입니다(장기요양급여 제공기준 및 급여비용 산정방법 등에 관한 고시 제25조제1항, 2026년 1월 1일 시행). 물, 비누, 수건, 욕조, 목욕의자, 로션 등 목욕용품 구입비용이 포함되어 있어 수급자에게 따로 요구할 수 없습니다(제25조제2항).',
  },
  {
    question: '방문목욕을 60분 못 채우면 수가가 어떻게 되나요?',
    answer:
      '요양보호사 2명 이상이 60분 이상 제공해야 표 금액을 산정하고, 소요시간이 40분 이상 60분 미만이면 80%(나-1 71,192원, 나-2 64,184원, 나-3 40,080원)를 산정합니다(고시 제26조제1항). 이동보조와 몸 씻기 등 제공과정 전체를 요양보호사 1명이 혼자 제공하면 급여비용을 일체 산정하지 않습니다(제26조제2항).',
  },
  {
    question: '방문목욕은 일주일에 몇 번 받을 수 있나요?',
    answer:
      '방문목욕 급여비용은 주 1회까지 산정합니다. 변실금·요실금 등으로 피부의 건강유지·관리가 불가피하면 초과 산정할 수 있고, 그 사유를 급여제공기록지에 적어야 합니다(고시 제26조제3항).',
  },
  {
    question: '2026년 방문간호 수가는 얼마인가요?',
    answer:
      '1회 방문당 급여제공시간에 따라 15분 이상 30분 미만(다-1) 42,880원, 30분 이상 60분 미만(다-2) 53,770원, 60분 이상(다-3) 64,690원입니다(고시 제28조제1항, 2026년 1월 1일 시행). 처치에 쓴 유치도뇨관·기관지삽입관·거즈 등의 재료비와 가정에서 직접 시행한 검사의 검사료가 포함되어 있습니다(제28조제2항).',
  },
  {
    question: '2025년보다 방문목욕·방문간호 수가가 얼마나 올랐나요?',
    answer: `1회 방문당 방문목욕은 ${BATH_RAISE_LIST}, 방문간호는 ${NURSING_RAISE_LIST} 올랐습니다(차량 내 목욕은 ${won(RAISE_BATH_1.fee2025)}에서 ${won(RAISE_BATH_1.fee2026)}으로). 인상률은 방문목욕 ${percentRange(BATH_RAISES)}, 방문간호 ${percentRange(NURSING_RAISES)}, 방문간호지시서 발급비용 ${percentRange(ORDER_RAISES)}입니다. 2025년 1월 1일 시행 보건복지부고시 제2024-295호의 제25조제1항·제28조제1항·제78조제1항 표와 2026년 1월 1일 시행 제2025-247호의 표를 비교한 값이고, 2025년 중 시행된 개정(제2025-27호·제2025-115호)에서는 이 표들의 금액이 바뀌지 않았습니다. 같은 제2025-247호가 1·2등급 방문목욕 중증 수급자 가산(제26조의2)과, 1·2등급 수급자가 방문간호를 처음 이용하면 ${FIRST_NURSING_FREE_VISITS}회까지 본인부담을 하지 않을 수 있게 한 규정(제28조제8항)을 새로 만들었습니다.`,
  },
  {
    question: '방문목욕·방문간호 본인부담금은 얼마인가요?',
    answer:
      '재가급여라 급여비용의 15%를 냅니다(노인장기요양보험법 시행령 제15조의8제1호). 1회의 15% 계산값은 방문목욕 차량 내 목욕 13,348.5원, 가정 내 목욕 12,034.5원, 차량 미이용 7,515원, 방문간호 15분 이상 30분 미만 6,432원, 30분 이상 60분 미만 8,065.5원, 60분 이상 9,703.5원입니다. 청구명세서의 본인부담금은 한 달 치 급여비용에 15%를 곱한 뒤 10원 미만을 버리므로(장기요양급여비용 청구 및 심사·지급업무 처리기준 제14조·별첨 1), 가정 내 목욕을 한 달 4회 받으면 48,130원입니다. 1·2등급 방문목욕 중증 수급자 가산과 방문간호 간호(조무)사 가산은 수급자가 부담하지 않습니다(고시 제26조의2제3항, 제29조).',
  },
  {
    question: '방문간호도 밤이나 일요일에 받으면 수가가 달라지나요?',
    answer:
      '22시 이후 06시 이전에 제공하면 제28조 표 금액의 30%, 일요일은 30%, 근로기준법상 유급휴일과 근로자의 날은 50%를 가산하며, 동시에 해당해도 중복하지 않습니다(고시 제20조제1항). 이 조문은 방문요양과 방문간호에 적용되고 방문목욕은 대상이 아닙니다. 간호사가 제공하면 방문당 3,000원을 따로 가산하고(시설장(관리책임자)인 간호사는 제외), 이 비용은 수급자가 부담하지 않습니다(제29조). 가족인 간호사 등이 제공한 방문간호에는 제20조제1항과 제29조의 가산을 적용하지 않습니다(제28조제5항).',
  },
  {
    question: '월 한도액과 관계없이 받을 수 있는 방문간호가 있나요?',
    answer:
      '방문요양 또는 방문목욕을 이용하는 1·2등급 수급자와 인정조사표 간호처치 영역의 증상유무에 ‘있다’가 하나 이상 표시된 3~5등급 수급자는 예방관리 등을 위한 방문간호를 월 1회 월 한도액과 관계없이 이용할 수 있고, 본인부담금은 냅니다(고시 제27조제3항). 등급을 처음 판정받은 1~5등급 치매수급자는 등급을 받은 날부터 60일 이내에 총 4회 범위에서 월 2회까지 월 한도액과 관계없이 이용할 수 있으며, 이 비용은 수급자가 부담하지 않습니다(제27조제5항, 제28조제4항).',
  },
  {
    question: '방문간호지시서 발급비용은 얼마인가요?',
    answer:
      '1회당 「의료법」에 따른 의료기관(보건의료원 포함)은 대상자가 의료기관을 방문하면 23,180원, 의사가 가정을 방문하면 71,280원이고, 「지역보건법」에 따른 보건소·보건지소는 대상자가 보건기관을 방문하면 6,260원, 의사가 가정을 방문하면 13,500원입니다(고시 제78조제1항). 일반 수급자는 이 비용의 20%를 부담하고(노인장기요양보험법 시행규칙 제36조제2항제4호), 지시서 유효기간은 발급일부터 180일입니다(고시 제78조제4항).',
  },
  {
    question: '인지지원등급도 방문목욕이나 방문간호를 받을 수 있나요?',
    answer:
      '받을 수 없습니다. 인지지원등급 수급자는 주·야간보호급여(주·야간보호 내 치매전담실 포함), 장기요양 가족휴가제에 따른 단기보호급여와 종일 방문요양급여, 기타재가급여만 이용할 수 있습니다(고시 제2조제3항).',
  },
];

const datasetJsonLd = {
  '@context': 'https://schema.org',
  '@type': 'Dataset',
  '@id': `${URL}#dataset`,
  name: '2026년 방문목욕·방문간호 1회 급여비용(수가)표와 본인부담금',
  description:
    '장기요양급여 제공기준 및 급여비용 산정방법 등에 관한 고시 제25조제1항의 방문목욕 1회 방문당 급여비용(분류번호 나-1~나-3), 제28조제1항의 방문간호 1회 방문당 급여비용(분류번호 다-1~다-3), 제78조제1항의 방문간호지시서 발급비용(자-2)을 옮기고(2026년 1월 1일 시행분과 현행분이 같음), 제26조 소요시간별 산정 비율과 시행령 제15조의8 재가급여 본인부담률 15%로 1회·월 4회 본인부담금(월 4회는 10원 미만 절사)을 계산한 표입니다. 2025년 1월 1일 시행 금액(보건복지부고시 제2024-295호 제25조제1항·제28조제1항·제78조제1항)과 인상액을 함께 적었습니다.',
  url: URL,
  inLanguage: 'ko-KR',
  temporalCoverage: '2026',
  dateModified: HOME_BATH_NURSING_VERIFIED_AT,
  isBasedOn: HOME_BATH_NURSING_SOURCES.map((source) => source.url),
  variableMeasured: [
    '분류번호',
    '방문목욕 급여제공방법',
    '방문간호 1회 급여제공시간',
    '1회 방문당 급여비용(원)',
    '본인부담금(원)',
    '방문간호지시서 발급비용(원)',
    '2025년 급여비용·발급비용(원)',
    '2025년 대비 인상액(원)',
  ],
  creator: { '@type': 'Organization', '@id': `${SITE_URL}/#organization`, name: '케어브이' },
  publisher: { '@id': `${SITE_URL}/#organization` },
};

const breadcrumbJsonLd = buildBreadcrumbJsonLd([
  { name: '장기요양 기준표', path: '/ltc' },
  { name: TITLE, path: PATH },
]);

export default function HomeBathNursingFee2026Page() {
  return (
    <>
      <script {...jsonLdScriptProps(datasetJsonLd)} />
      <script {...jsonLdScriptProps(buildLtcFaqJsonLd(URL, FAQ))} />
      <script {...jsonLdScriptProps(breadcrumbJsonLd)} />

      <LtcPage
        title={TITLE}
        verifiedAt={HOME_BATH_NURSING_VERIFIED_AT}
        badge="고시 제25·28·78조 · 제2026-189호 기준"
        lede={
          <>
            <p>
              <strong>
                2026년 방문목욕 1회 수가는 차량 이용 차량 내 목욕 88,990원, 차량 이용 가정 내 목욕 80,230원, 차량 미이용 50,100원이고,
                방문간호 1회 수가는 15분 이상 30분 미만 42,880원, 30분 이상 60분 미만 53,770원, 60분 이상 64,690원입니다.
              </strong>
            </p>
            <p>
              보건복지부 고시 제25조·제28조의 금액으로, 2026년 1월 1일 시행 고시(제2025-247호)와 10월 1일 시행 현행 고시(제2026-189호)의
              금액이 같습니다. 2025년보다 방문목욕은 {BATH_RAISE_LIST}, 방문간호는 {NURSING_RAISE_LIST} 올랐습니다. 방문목욕은
              요양보호사 2명 이상이 60분 이상 제공해야 표 금액을 산정하고(40분 이상 60분 미만은 80%) 주 1회까지
              산정합니다. 일반 수급자는 이 금액의 15%를 내고(가정 내 목욕을 한 달 4회 받으면 {won(EX1.copay)}), 재가급여 월 한도액 안에서
              이용합니다. 인지지원등급은 방문목욕·방문간호를 이용할 수 없습니다.
            </p>
          </>
        }
      >
        <LtcBlock
          title="방문목욕 1회 급여비용 — 고시 제25조제1항"
          description={
            <p>
              단위 원, 1회 방문당. 방문목욕 급여비용은 방문횟수를 기준으로 산정하고(노인장기요양보험법 시행규칙 제32조제1호나목), 금액은
              제24조의 급여제공방법(차량 이용 여부와 목욕 장소)에 따라 나뉩니다. 80% 칸은 제26조제1항에 따라 케어브이가 계산한 값입니다.
            </p>
          }
        >
          <ScrollTable>
            <table className="carev-ltc-table">
              <thead>
                <tr>
                  <th scope="col">분류번호</th>
                  <th scope="col">분류</th>
                  <th scope="col" className="carev-ltc-num carev-ltc-focus">60분 이상</th>
                  <th scope="col" className="carev-ltc-num">40분 이상 60분 미만(80%)</th>
                </tr>
              </thead>
              <tbody>
                {BATH_FEES_2026.map((row) => (
                  <tr key={row.code}>
                    <th scope="row">{row.code}</th>
                    <td>{row.label}</td>
                    <td className="carev-ltc-num carev-ltc-focus">{won(row.fee)}</td>
                    <td className="carev-ltc-num">{won(percentOfWhole(row.fee, BATH_TIME_RULE.partialPercent))}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </ScrollTable>
          <div className="carev-ltc-prose">
            <ul>
              <li>
                이 금액에는 목욕에 필요한 용품(물, 비누, 수건, 욕조, 목욕의자, 로션 등)의 구입비용이 포함되며, 이를 수급자에게 따로 요구해서는
                안 됩니다(제25조제2항).
              </li>
              <li>
                차량을 이용하는 방문목욕은 수급자의 신체적 상태 때문에 특수욕조 등 장비를 이용한 목욕이 필요하거나, 가정 내 욕조나 온수를
                이용할 수 없는 경우에만 제공할 수 있습니다. 차량 안에서 전적으로 목욕을 제공하면 차량 내 목욕, 목욕차량의 욕조·펌프·호스릴 등
                장비 일체와 차량 내 온수를 써서 가정 안에서 제공하면 가정 내 목욕입니다(제24조제1항제1호).
              </li>
              <li>
                차량을 이용하지 않는 방문목욕은 목욕차량에 딸리지 않은 이동식 욕조, 가정 내 욕조 등을 이용하거나, 목욕실을 갖춘 장기요양기관
                또는 목욕설비를 갖춘 대중목욕탕에서 제공합니다(제24조제1항제2호).
              </li>
              <li>
                방문목욕 차량은 욕조, 급탕기, 물탱크, 펌프, 호스릴 등을 갖추고 특별자치시장·특별자치도지사·시장·군수·구청장에게 신고된
                차량이어야 합니다(제24조제3항).
              </li>
            </ul>
          </div>
        </LtcBlock>

        <LtcBlock title="방문목욕 산정 기준 — 고시 제24조·제26조">
          <div className="carev-ltc-prose">
            <ul>
              <li>
                방문목욕은 요양보호사 2명 이상이 수급자의 가정을 방문해 욕조를 활용한 전신입욕 등의 방법으로 제공합니다. 목욕준비, 입욕 시
                이동보조, 몸 씻기, 머리 감기기, 옷 갈아입히기, 목욕 후 주변정리까지가 포함되고, 입욕 시 이동보조와 몸 씻기는 2명 이상의
                요양보호사가 제공해야 합니다(제24조제1항·제2항). 방문목욕을 하는 장기요양요원은 요양보호사입니다(노인장기요양보험법 시행령
                제11조제1항제2호).
              </li>
              <li>
                2명 이상이 <strong>{BATH_TIME_RULE.fullMinutes}분 이상</strong> 제공하면 위 표 금액을, 소요시간이{' '}
                <strong>
                  {BATH_TIME_RULE.partialFromMinutes}분 이상 {BATH_TIME_RULE.fullMinutes}분 미만
                </strong>
                이면 {BATH_TIME_RULE.partialPercent}%를 산정합니다(제26조제1항). 40분 미만을 산정하는 규정은 이 조문에 없습니다.
              </li>
              <li>
                이동보조와 몸 씻기 등 제공과정 전체를 요양보호사 1명이 혼자 제공하면 급여비용을 일체 산정하지 않습니다. 다만 차량을 이용하지
                않은 방문목욕에서 수급자의 수치심 때문에 부득이하게 몸 씻기 과정만 1명이 제공했다면 나-3의 {BATH_SOLO_WASH.percent}%(
                {won(percentOfWhole(bathFee(BATH_SOLO_WASH.code), BATH_SOLO_WASH.percent))})를, 소요시간이 40분 이상 60분 미만이면 나-3의{' '}
                {BATH_SOLO_WASH.shortPercent}%({won(percentOfWhole(bathFee(BATH_SOLO_WASH.code), BATH_SOLO_WASH.shortPercent))})를
                산정하고, 그 사유를 급여제공기록지에 적습니다(제26조제2항).
              </li>
              <li>
                방문목욕 급여비용은 <strong>주 {BATH_PER_WEEK}회까지</strong> 산정합니다. 변실금·요실금 등으로 피부의 건강유지·관리가
                불가피하면 초과 산정할 수 있고, 그 사유를 급여제공기록지에 적습니다(제26조제3항).
              </li>
              <li>
                제57조 배치 가산 대상인 팀장급 요양보호사는 기관 요양보호사의 부득이한 사정으로 미리 계획된 방문목욕을 제공할 수 없을
                때에만 대신 제공할 수 있고, 이때는 해당 급여비용을 산정하지 않습니다(제58조제5항). 다만 방문목욕을 이 팀장급 요양보호사
                1명을 포함해 요양보호사 2명이 제공하면 제25조·제26조에 따른 급여비용의 {TEAM_LEADER_BATH_PERCENT}%를 산정할 수
                있습니다(제6항). 가정 내 목욕(나-2)을 60분 이상 제공했다면 계산값은{' '}
                {won(percentOfWhole(bathFee('나-2'), TEAM_LEADER_BATH_PERCENT))}입니다. 가산·감액으로 산출된 금액의 10원 미만 단수는
                반올림한다는 규정(제52조제2항)이 이 50% 산정에도 적용되는지는 원문만으로 확인하지 못했습니다.
              </li>
              <li>
                기관은 몸 씻기 과정에서 생길 수 있는 수급자의 수치심 등을 고려해 동성의 요양보호사를 배정하는 등 수급자의 인권을 보호하도록
                노력해야 합니다(제24조제4항).
              </li>
              <li>
                주·야간보호와 방문목욕을 같은 대표자가 운영하는 기관 또는 함께 운영하는 장기요양기관에서 같은 날 두 급여를 모두 제공하면 한
                종류의 급여비용만 산정합니다(제32조제2항).
              </li>
            </ul>
          </div>
        </LtcBlock>

        <LtcBlock title="방문목욕 1·2등급 중증 수급자 가산 — 고시 제26조의2">
          <div className="carev-ltc-prose">
            <ul>
              <li>
                1·2등급 수급자에게 방문목욕을 1회 {BATH_SEVERE_ADD_ON.minMinutes}분 이상 제공하면{' '}
                <strong>요양보호사 1인당 {won(BATH_SEVERE_ADD_ON.perCaregiver)}</strong>을 가산하고, 수급자 1인당 1일 최대{' '}
                {won(BATH_SEVERE_ADD_ON.dailyCap)}까지 가산할 수 있습니다(제1항). 요양보호사 2명이 제공하면 1회{' '}
                {won(bathSevereAddOn(2, 60))}입니다.
              </li>
              <li>가족인 요양보호사가 1회 60분 이상 제공해도 이 가산은 적용하지 않습니다(제2항).</li>
              <li>가산비용은 수급자가 부담하지 않고, 기관은 해당 요양보호사에게 지급해야 합니다(제3항).</li>
              <li>
                이 가산은 2026년 1월 1일 시행 보건복지부고시 제2025-247호가 새로 만든 조문이고, 2025년에 시행된 고시에는 없었습니다.
              </li>
              <li>
                제13조제2항의 &lsquo;월 한도액에 포함되지 않는 비용&rsquo; 목록에는 방문요양 중증 수급자 가산(제6호)은 있지만 방문목욕 중증
                수급자 가산(제26조의2)은 없습니다.
              </li>
            </ul>
          </div>
        </LtcBlock>

        <LtcBlock
          title="방문간호 1회 급여비용 — 고시 제28조제1항"
          description={
            <p>
              단위 원, 1회 방문당. 방문간호 급여비용은 방문당 제공시간을 기준으로 산정합니다(노인장기요양보험법 시행규칙 제32조제1호가목).
              급여제공시간은 간호사 등이 수급자의 가정에 도착했을 때부터 준비·제공·마무리에 걸린 총 시간입니다(고시 제16조제1항).
            </p>
          }
        >
          <ScrollTable>
            <table className="carev-ltc-table">
              <thead>
                <tr>
                  <th scope="col">분류번호</th>
                  <th scope="col">1회 급여제공시간</th>
                  <th scope="col" className="carev-ltc-num carev-ltc-focus">금액</th>
                </tr>
              </thead>
              <tbody>
                {NURSING_FEES_2026.map((row) => (
                  <tr key={row.code}>
                    <th scope="row">{row.code}</th>
                    <td>{row.label}</td>
                    <td className="carev-ltc-num carev-ltc-focus">{won(row.fee)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </ScrollTable>
          <div className="carev-ltc-prose">
            <ul>
              <li>
                이 금액에는 처치에 쓴 유치도뇨관, 기관지삽입관, 거즈 등의 재료비와 가정에서 직접 시행한 검사의 검사료가 포함되며, 이를
                수급자에게 따로 요구해서는 안 됩니다(제28조제2항). 표는 15분 이상부터 있습니다.
              </li>
              <li>
                방문간호는 장기요양요원인 간호사 등이 의사, 한의사 또는 치과의사의 지시서(방문간호지시서)에 따라 수급자의 가정 등을 방문해
                간호, 진료의 보조, 요양에 관한 상담 또는 구강위생 등을 제공하는 장기요양급여입니다(노인장기요양보험법 제23조제1항제1호다목).
              </li>
              <li>
                방문간호를 하는 장기요양요원은 2년 이상의 간호업무경력이 있는 간호사, 3년 이상의 간호보조업무경력이 있고 보건복지부장관이
                지정한 교육기관에서 교육을 이수한 간호조무사, 구강위생 업무를 하는 치과위생사입니다(시행령 제11조제1항제3호).
              </li>
              <li>
                급여 내용은 방문간호지시서에 따른 간호·진료의 보조·구강위생 등과, 기본관리(건강상태 확인, 활력징후 및 혈당 측정, 지남력 평가
                등)·교육 및 상담·신체훈련·의뢰 및 검사 같은 예방관리적 간호행위입니다(제27조제1항).
              </li>
              <li>
                수급자 등의 상태 때문에 같은 기관의 간호사 등 2명(1명은 반드시 간호사)이 동시에 제공할 수밖에 없으면 종사자별로 각각
                &lsquo;다-1&rsquo;부터 &lsquo;다-2&rsquo;까지의 비용을 산정하고, 수급자 등의 동의 내용과 상태를 급여제공기록지에 적습니다(제28조제7항).
              </li>
            </ul>
          </div>
        </LtcBlock>

        <LtcBlock title="방문간호에 더해지는 것 — 간호사 가산, 밤·일요일·유급휴일">
          <ScrollTable>
            <table className="carev-ltc-table">
              <thead>
                <tr>
                  <th scope="col">구분</th>
                  <th scope="col">금액</th>
                  <th scope="col">수급자 부담 면제 규정</th>
                  <th scope="col">근거</th>
                </tr>
              </thead>
              <tbody>
                <tr>
                  <th scope="row">간호사</th>
                  <td>방문당 {won(NURSING_STAFF_ADD_ON.nurse)} (시설장(관리책임자)인 간호사는 제외)</td>
                  <td>수급자가 부담하지 않음</td>
                  <td>제29조제1호</td>
                </tr>
                <tr>
                  <th scope="row">간호조무사</th>
                  <td>
                    치매전문교육을 이수하고 제27조제5항에 따라 급여를 제공한 경우와 5등급 수급자에게 급여를 제공한 경우 방문당{' '}
                    {won(NURSING_STAFF_ADD_ON.nursingAide)}
                  </td>
                  <td>수급자가 부담하지 않음</td>
                  <td>제29조제2호</td>
                </tr>
                <tr>
                  <th scope="row">22시 이후 06시 이전</th>
                  <td>제28조 표 금액의 30%</td>
                  <td>없음</td>
                  <td>제20조제1항제2호</td>
                </tr>
                <tr>
                  <th scope="row">일요일</th>
                  <td>제28조 표 금액의 30%</td>
                  <td>없음</td>
                  <td>제20조제1항제3호</td>
                </tr>
                <tr>
                  <th scope="row">유급휴일·근로자의 날</th>
                  <td>제28조 표 금액의 50% (일요일과 겹치면 50%)</td>
                  <td>없음</td>
                  <td>제20조제1항제4호</td>
                </tr>
                <tr>
                  <th scope="row">원거리교통비용</th>
                  <td>
                    거리별 방문당 3,400원~13,600원(제21조 표). 섬 안에 방문요양 또는 방문간호 기관이 없으면 거리와 관계없이 1일 15,000원(2026년 10월 1일 이후
                    제공한 급여분부터)
                  </td>
                  <td>수급자가 부담하지 않음</td>
                  <td>제21조·제22조</td>
                </tr>
              </tbody>
            </table>
          </ScrollTable>
          <div className="carev-ltc-prose">
            <ul>
              <li>간호(조무)사 가산비용은 기관이 해당 간호(조무)사에게 지급해야 합니다(제29조).</li>
              <li>
                시간·날짜 가산은 동시에 해당해도 중복하지 않고, 구체적인 계산법은 국민건강보험공단 이사장이 정합니다(제20조제1항·제2항).
                그래서 이 페이지는 가산 금액을 따로 계산하지 않았습니다. 가산하는 날·시간에 급여가 필요한 사유는 급여제공계획서나
                급여제공기록지에 적습니다(제20조제3항). 제20조는 방문요양과 방문간호에 적용되는 조문이라 방문목욕은 대상이 아닙니다.
              </li>
              <li>
                원거리교통비용은 방문요양·종일 방문요양·방문간호를 이용하면서 별표 1 원거리교통비 기준요소별 점수 합계가 7점 이상인
                수급자와, 「가족요양비 지급 및 의사소견서 제출 제외대상 섬ㆍ벽지지역 고시」 별표 1 지역에 사는 수급자가 대상이고, 제공기관의
                신청에 따라 산정합니다(제22조제1항·제2항). 방문한 종사자가 수급자와 가족이거나 5km 미만의 거리에 거주하면 산정하지
                않습니다(제21조제1항). 방문간호도 방문요양과 같은 표를 쓰고, 5km 단위 일곱 칸의 금액과 별표 1 점수 기준은{' '}
                <Link href="/ltc/home-care-fee-2026">2026년 방문요양 수가표</Link>의 &lsquo;원거리교통비용&rsquo;에 있습니다.
              </li>
              <li>
                제13조제2항의 &lsquo;월 한도액에 포함되지 않는 비용&rsquo; 가운데 방문간호와 관련된 것은 원거리교통비용(제1호), 제27조제3항·제5항에
                따라 이용한 방문간호급여비용(제2호), 간호(조무)사 가산금(제3호), 방문간호지시서 발급비용(제7호)입니다. 기관이 받는 제5장제2절의
                가산금(제8호, 예: 방문요양을 포함해 가정방문급여를 제공하는 기관의 제57조 사회복지사 등 배치 가산)도 이 목록에 있습니다.
                심야·일요일·유급휴일 가산(제20조)은 이 목록에 없습니다.
              </li>
              <li>
                가족인 간호사 등이 방문간호를 제공하면 수급자 1명에 대해 1일 1회, 월 {FAMILY_NURSE_DAYS_PER_MONTH}일 범위에서 제1항 표의
                급여비용을 산정하고, 제20조제1항·제29조의 가산은 적용하지 않습니다. 그날은 그 비용 외의 방문간호 급여비용을 산정하지
                않습니다(제28조제5항·제6항).
              </li>
            </ul>
          </div>
        </LtcBlock>

        <LtcBlock title="월 한도액과 관계없이 받는 방문간호 — 고시 제27조·제28조">
          <ScrollTable>
            <table className="carev-ltc-table">
              <thead>
                <tr>
                  <th scope="col">대상</th>
                  <th scope="col">이용 범위</th>
                  <th scope="col">본인부담</th>
                  <th scope="col">근거</th>
                </tr>
              </thead>
              <tbody>
                <tr>
                  <th scope="row">
                    방문요양 또는 방문목욕을 이용하는 1·2등급 수급자, 인정조사표 &lsquo;간호처치 영역&rsquo; 증상유무에 &lsquo;있다&rsquo;가 하나
                    이상 표시된 3~5등급 수급자
                  </th>
                  <td>예방관리 등을 위한 방문간호 월 1회, 월 한도액과 관계없이</td>
                  <td>부담함</td>
                  <td>제27조제3항</td>
                </tr>
                <tr>
                  <th scope="row">등급을 처음 판정받은 1~5등급 치매수급자</th>
                  <td>
                    등급을 받은 날부터 {DEMENTIA_FIRST_NURSING.withinDays}일 이내, 총 {DEMENTIA_FIRST_NURSING.totalVisits}회 범위에서 월{' '}
                    {DEMENTIA_FIRST_NURSING.perMonth}회까지, 월 한도액과 관계없이. 치매전문교육을 이수한 간호(조무)사가 치매돌봄 정보제공,
                    교육·상담 등을 제공
                  </td>
                  <td>부담하지 않음</td>
                  <td>제27조제5항·제6항, 제28조제3항·제4항</td>
                </tr>
              </tbody>
            </table>
          </ScrollTable>
          <div className="carev-ltc-prose">
            <ul>
              <li>
                처음 판정받은 치매수급자의 방문간호 급여비용은 {DEMENTIA_FIRST_NURSING.code}(
                {won(nursingFee(DEMENTIA_FIRST_NURSING.code))})을 산정하고, 최초 1회는 급여제공 시간에 따라{' '}
                {DEMENTIA_FIRST_NURSING.firstVisitUpTo}({won(nursingFee(DEMENTIA_FIRST_NURSING.firstVisitUpTo))})까지 산정할 수
                있습니다(제28조제3항).
              </li>
              <li>
                1·2등급 수급자가 방문간호를 처음 이용하면 {FIRST_NURSING_FREE_VISITS}회 이용할 때까지의 비용은 수급자가 부담하지 아니할 수
                있습니다. 이 횟수에는 제27조제3항·제5항에 따른 이용 횟수를 넣지 않습니다(제28조제8항). 이 항은 2026년 1월 1일 시행
                보건복지부고시 제2025-247호가 신설했습니다.
              </li>
              <li>
                방문간호기관은 5등급 수급자에게 최초 방문간호지시서 발급일부터 {GRADE5_NURSING.months}개월 동안 매월{' '}
                {GRADE5_NURSING.perMonth}회 이상 방문간호를 제공해야 합니다(제27조제4항).
              </li>
            </ul>
          </div>
        </LtcBlock>

        <LtcBlock
          title="방문간호지시서 발급비용 — 고시 제78조"
          description={
            <p>
              단위 원, 1회당(고시 제78조제1항 표의 &lsquo;자-2&rsquo;). 본인부담 칸은 일반 수급자의 부담 비율 {NURSING_ORDER_COPAY_PERCENT}
              %(노인장기요양보험법 시행규칙 제36조제2항제4호)로 케어브이가 계산하고 10원 미만을 버린 값입니다.
            </p>
          }
        >
          <ScrollTable>
            <table className="carev-ltc-table">
              <thead>
                <tr>
                  <th scope="col">발급 기관</th>
                  <th scope="col">경우</th>
                  <th scope="col" className="carev-ltc-num carev-ltc-focus">발급비용</th>
                  <th scope="col" className="carev-ltc-num">본인부담 {NURSING_ORDER_COPAY_PERCENT}%</th>
                </tr>
              </thead>
              <tbody>
                {NURSING_ORDER_FEES_2026.map((row) => (
                  <tr key={`${row.provider}-${row.visit}`}>
                    <th scope="row">{row.providerLabel}</th>
                    <td>{row.visitLabel}</td>
                    <td className="carev-ltc-num carev-ltc-focus">{won(row.fee)}</td>
                    <td className="carev-ltc-num">{won(claimCopay(row.fee, NURSING_ORDER_COPAY_PERCENT))}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </ScrollTable>
          <div className="carev-ltc-prose">
            <ul>
              <li>
                발급비용은 의사·한의사·치과의사가 수급자를 직접 진찰한 경우에만 산정하며, 진찰료와 가정방문에 따른 교통비 등은 따로 산정하지
                않습니다(제78조제2항).
              </li>
              <li>
                방문간호지시서의 유효기간은 발급일부터 <strong>{NURSING_ORDER_VALID_DAYS}일</strong>까지이며, 수급자 상태변화 등이 있으면
                유효기간 안에 다시 발급받을 수 있습니다(제78조제4항).
              </li>
              <li>
                부담 구분: 「의료급여법」 제3조제1항제1호에 따른 의료급여를 받는 사람은 지방자치단체가 부담하고, 그 밖의 의료급여를 받는 사람은
                본인 100분의 10·국가와 지방자치단체 100분의 90, 소득·재산 등이 고시 금액 이하인 사람과 생계곤란자는 본인 100분의 10·공단
                100분의 90, 그 밖의 수급자는 본인 100분의 20·공단 100분의 80입니다(시행규칙 제36조제2항).
              </li>
              <li>
                10원 미만을 버리는 근거는 「장기요양급여비용 청구 및 심사·지급업무 처리기준」 제14조입니다. 2026년 5월 14일 시행
                제2026-113호부터 방문간호지시서 발급비용 청구명세서도 이 규정의 청구명세서에 들어갑니다(제6조제2호).
              </li>
              <li>방문간호지시서 발급비용은 재가급여 월 한도액에 포함되지 않습니다(고시 제13조제2항제7호).</li>
            </ul>
          </div>
        </LtcBlock>

        <LtcBlock
          title="2025년 금액과 인상액"
          description={
            <p>
              단위 원, 방문목욕·방문간호는 1회 방문당, 방문간호지시서는 1회당. 2025년 금액은 2025년 1월 1일 시행 보건복지부고시
              제2024-295호의 제25조제1항·제28조제1항·제78조제1항 표이고, 2025년 중 시행된 개정(제2025-27호·제2025-115호)에서는 이
              표들의 금액이 바뀌지 않았습니다. 인상액은 두 해의 금액을 케어브이가 뺀 값이고, 인상률은 인상액 ÷ 2025년 금액(소수 둘째 자리
              반올림)입니다.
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
                {BATH_NURSING_RAISE_ROWS.map((row) => (
                  <tr key={`${row.code}-${row.label}`}>
                    <th scope="row">{row.code}</th>
                    <td>{row.label}</td>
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
                인상률은 방문목욕 {percentRange(BATH_RAISES)}, 방문간호 {percentRange(NURSING_RAISES)}, 방문간호지시서 발급비용{' '}
                {percentRange(ORDER_RAISES)}입니다. 2026년 금액을 정한 보건복지부고시 제2025-247호의 개정이유에서 이 세 표의 금액에 관한
                내용은 &lsquo;장기요양위원회에서 심의·의결한 2026년 급여유형별 급여비용을 고시&rsquo;한다는 것뿐이고, 칸별 인상 이유는 적혀
                있지 않습니다.
              </li>
              <li>
                같은 제2025-247호가 1·2등급 수급자의 방문목욕 중증 수급자 가산(제26조의2 — 1회 {BATH_SEVERE_ADD_ON.minMinutes}분
                이상이면 요양보호사 1인당 {won(BATH_SEVERE_ADD_ON.perCaregiver)}, 1일 최대 {won(BATH_SEVERE_ADD_ON.dailyCap)})과, 1·2등급
                수급자가 방문간호를 처음 이용하면 {FIRST_NURSING_FREE_VISITS}회까지 본인부담을 하지 않을 수 있게 한 규정(제28조제8항)을 새로
                만들었습니다(개정이유 주요내용 마목 &lsquo;… 방문목욕 중증 수급자 가산 신설 및 방문간호급여 중증 수급자 지원 확대&rsquo;).
                2025년에 시행된 고시에는 두 규정이 없습니다.
              </li>
              <li>
                방문목욕 소요시간별 산정 비율과 주 1회(제26조), 간호(조무)사 가산 금액(제29조), 심야·일요일·유급휴일 가산 비율(제20조),
                방문간호지시서 유효기간(제78조제4항)은 2025년과 같습니다.
              </li>
            </ul>
          </div>
        </LtcBlock>

        <LtcBlock
          title="본인부담금 — 1회와 월 4회"
          description={
            <p>
              재가급여 본인부담률 {HOME_CARE_COPAY_PERCENT}%(노인장기요양보험법 시행령 제15조의8제1호)로 케어브이가 계산한 값입니다. 가산,
              80%·70% 산정, 비급여는 넣지 않았습니다. 월 4회는 예시이고 본인부담은 10원 미만을 버렸습니다.
            </p>
          }
        >
          <ScrollTable>
            <table className="carev-ltc-table">
              <thead>
                <tr>
                  <th scope="col">분류</th>
                  <th scope="col" className="carev-ltc-num">1회 급여비용</th>
                  <th scope="col" className="carev-ltc-num carev-ltc-focus">1회 본인부담</th>
                  <th scope="col" className="carev-ltc-num">월 4회 급여비용</th>
                  <th scope="col" className="carev-ltc-num">월 4회 본인부담</th>
                </tr>
              </thead>
              <tbody>
                {COPAY_ROWS.map((row) => {
                  const four = visitsTotal(row.fee, FOUR);
                  return (
                    <tr key={row.code}>
                      <th scope="row">
                        {row.code} {row.label}
                      </th>
                      <td className="carev-ltc-num">{won(row.fee)}</td>
                      <td className="carev-ltc-num carev-ltc-focus">{won(copayExact(row.fee))}</td>
                      <td className="carev-ltc-num">{won(four.totalFee)}</td>
                      <td className="carev-ltc-num">{won(four.copay)}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </ScrollTable>
          <div className="carev-ltc-prose">
            <ul>
              <li>
                장기요양기관이 공단에 내는 청구명세서의 본인부담금은 &lsquo;산정총액에 본인부담률을 곱한 금액에서 10원 미만을 절사한
                금액&rsquo;입니다(「장기요양급여비용 청구 및 심사·지급업무 처리기준」 별첨 1 작성요령, 끝수 규정은 제14조). 방문목욕과 방문간호는 따로 구분해 청구하고(제10조제2항)
                명세서는 수급자별로 한 달 치를 합쳐 쓰므로(제11조제1항), 1회마다가 아니라 명세서마다 한 달 금액에서 한 번 버립니다. 그달에 등급이나
                본인부담률 등이 바뀌면 명세서를 나눠 씁니다(제11조제2항). 1회 본인부담 칸은 버리기 전 계산값이라 0.5원이 생기는 칸이 있습니다.
              </li>
              <li>
                가장 비싼 차량 내 목욕(나-1)을 4회 받아도 {won(MOST_EXPENSIVE_FOUR)}으로 5등급 월 한도액 {won(monthlyLimit('5'))}보다
                적습니다. 다만 월 한도액은 방문요양·주·야간보호 등 다른 재가급여(복지용구 제외)와 합한 금액에 적용되고, 넘는 금액은 수급자가
                전부 부담합니다(고시 제13조제1항·제6항). 등급별 한도는{' '}
                <Link href="/ltc/monthly-limit-2026">2026년 장기요양 등급별 월 한도액</Link>에 있습니다.
              </li>
              <li>
                「의료급여법」 제3조제1항제1호에 따른 수급자는 본인부담금을 내지 않고, 같은 항 제2호~제9호의 수급권자, 소득·재산 등이 고시
                금액 이하인 사람, 천재지변 등으로 생계가 곤란한 사람은 본인부담금의 100분의 60 범위에서 차등 감경될 수 있습니다(법
                제40조제2항·제4항).
              </li>
            </ul>
          </div>
        </LtcBlock>

        <LtcBlock title="누가 받고, 같은 시간에 함께 받을 수 있나">
          <div className="carev-ltc-prose">
            <ul>
              <li>
                수급자는 같은 시간에 방문요양, 방문목욕, 방문간호, 주·야간보호 또는 단기보호 급여를 2가지 이상 받을 수 없습니다. 다만
                방문목욕과 방문간호, 방문요양과 방문간호는 원활한 급여 이용을 위해 부득이한 경우 같은 시간에도 각각 받을 수 있습니다(노인장기요양보험법
                시행규칙 제17조제2항).
              </li>
              <li>
                고시는 그 부득이한 경우를 응급처치, 수급자 상태로 인한 보조자 필요 등으로 들고, 사유를 급여제공기록지에 적게 합니다(제14조).
              </li>
              <li>
                1~5등급 수급자는 재가급여를 이용할 수 있고(제2조제2항), 인지지원등급 수급자는 주·야간보호, 가족휴가제 단기보호·종일
                방문요양, 기타재가급여만 이용할 수 있어 방문목욕·방문간호는 이용할 수 없습니다(제2조제3항).
              </li>
              <li>
                방문요양 수가는 <Link href="/ltc/home-care-fee-2026">2026년 방문요양 수가표</Link>에 정리했습니다.
              </li>
            </ul>
          </div>
        </LtcBlock>

        <LtcBlock
          title="계산 예시"
          description={
            <p>
              본인부담률 15%(일반)를 적용했습니다. 본인부담금은 그달 급여비용 합계의 15%에서 10원 미만을 버린 금액입니다(시행령
              제15조의8제1호, 처리기준 제14조). 수급자가 부담하지 않는 가산은 따로 적었고, 공단 부담 금액에 넣지 않았습니다.
            </p>
          }
        >
          <div className="carev-ltc-prose">
            <h3>예시 1 — 2등급, 차량 이용 가정 내 목욕(나-2) 70분·요양보호사 2명, 한 달 4회</h3>
            <ol>
              <li>
                급여비용: 80,230원 × 4회 = {won(EX1.totalFee)}. 2등급 월 한도액 {won(monthlyLimit('2'))} 안입니다.
              </li>
              <li>
                본인부담금: {won(EX1.totalFee)} × 15% = {won(rawCopay(EX1.totalFee, HOME_CARE_COPAY_PERCENT))}에서 10원 미만을 버려{' '}
                <strong>{won(EX1.copay)}</strong>, 공단 부담 {won(EX1.insurerShare)}.
              </li>
              <li>
                중증 수급자 가산: 요양보호사 2명 × 3,000원 = 1회 {won(EX1_SEVERE)} × 4회 = {won(EX1_SEVERE * FOUR)}. 수급자가 부담하지 않고
                기관이 요양보호사에게 지급합니다.
              </li>
            </ol>

            <h3>예시 2 — 4등급, 차량 미이용(나-3) 50분·요양보호사 2명, 한 달 4회</h3>
            <ol>
              <li>
                요양보호사 2명이 제공했고 소요시간이 40분 이상 60분 미만이라 50,100원 × 80% = {won(EX2_FEE)}, × 4회 = {won(EX2.totalFee)}.
              </li>
              <li>
                본인부담금: {won(EX2.totalFee)} × 15% = {won(rawCopay(EX2.totalFee, HOME_CARE_COPAY_PERCENT))}에서 10원 미만을 버려{' '}
                <strong>{won(EX2.copay)}</strong>, 공단 부담 {won(EX2.insurerShare)}.
              </li>
            </ol>

            <h3>예시 3 — 3등급, 간호사 방문간호 40분, 월 2회</h3>
            <ol>
              <li>
                40분은 30분 이상 60분 미만이라 {EX3_ROW.code}: 53,770원 × {EX3_VISITS}회 = {won(EX3.totalFee)}.
              </li>
              <li>
                본인부담금: {won(EX3.totalFee)} × 15% = {won(rawCopay(EX3.totalFee, HOME_CARE_COPAY_PERCENT))}에서 10원 미만을 버려{' '}
                <strong>{won(EX3.copay)}</strong>, 공단 부담 {won(EX3.insurerShare)}.
              </li>
              <li>
                간호사 가산: 3,000원 × {EX3_VISITS}회 = {won(NURSING_STAFF_ADD_ON.nurse * EX3_VISITS)}. 수급자가 부담하지 않고 월 한도액에도
                포함되지 않습니다(제29조, 제13조제2항제3호).
              </li>
            </ol>
            <p>
              방문간호는 방문간호지시서에 따라 제공합니다(노인장기요양보험법 제23조제1항제1호다목). 지시서 발급비용(예: 의료기관 의사가
              가정을 방문하면 71,280원, 일반 수급자 부담은 20%에서 10원 미만을 버린 14,250원)은 위 급여비용과 별도이고 월 한도액에 포함되지 않습니다.
            </p>
          </div>
        </LtcBlock>

        <LtcFaq items={FAQ} />

        <LtcSources
          sources={HOME_BATH_NURSING_SOURCES}
          verifiedAt={HOME_BATH_NURSING_VERIFIED_AT}
          note={
            <p>
              제25조제1항(방문목욕)·제28조제1항(방문간호)·제78조제1항(방문간호지시서 발급비용)의 표는 국가법령정보센터 본문에 그림으로만
              실려 있어, 현행 제2026-189호(2026년 10월 1일 시행)와 연혁 제2025-247호(2026년 1월 1일 시행) 두 판의 그림을 내려받아 확대해
              칸마다 읽고, 국민건강보험공단 건강Law에 올라 있는 현행 고시 전문 PDF의 글자와 한 칸씩 대조했습니다(방문목욕 3칸, 방문간호 3칸,
              방문간호지시서 4칸 모두 일치). 두 판의 방문목욕·방문간호 조문(제24조~제29조)과 제13조·제20조·제78조 글자도 같습니다. 2025년
              금액은 2025년에 시행된 연혁 세 판(제2024-295호·제2025-27호·제2025-115호)의 제25조제1항·제28조제1항·제78조제1항 그림을 읽고,
              건강Law 연혁에 첨부된 제2024-295호 일부개정고시 PDF의 글자(개정문과 신·구조문대비표)와 대조했습니다(10칸 모두 일치). 세 판의
              표 값은 서로 같고, 국가법령정보센터 연혁 목록에서 2025년에 시행된 판은 이 셋입니다. 2026년 1월 1일 시행 금액은 건강Law 연혁
              제2025-247호판 고시 전문 PDF의 글자와도 같습니다. 제26조의2와 제28조제8항의 신설은 제2025-247호 제정·개정문과 2025년 세 판의
              본문으로 확인했습니다. 2025년 금액, 두 규정의 신설과 출처 목록의 제2024-295호·건강Law 연혁 두 항목은 2026년 12월 13일에 받아
              대조했습니다. 본인부담금의 10원 미만 절사는 「장기요양급여비용 청구 및 심사·지급업무 처리기준」(보건복지부고시 제2026-113호)
              제6조·제10조·제11조·제14조와 별첨 1 작성요령을 2026년 12월 17일에 국가법령정보센터에서 받아 확인했습니다. 2026년 5월 13일까지 시행된
              이전 판(제2025-66호)의 제14조와 별첨 1의 본인부담금 문장도 같습니다.
              80%·50% 금액, 본인부담금 표, 계산 예시, 인상액·인상률은 원문 금액으로 케어브이가 계산한 값입니다.
            </p>
          }
        />

        <LtcRelated currentPath={PATH} />
      </LtcPage>
    </>
  );
}
