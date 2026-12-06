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
import {
  BASE_AMOUNT_PERCENT,
  HOME_CARE_SW_BONUS_VERIFIED_AT,
  POINTS_PER_PERSON,
  SERVICE_TYPE_POINTS,
  SW_BONUS_SOURCES,
  TEAM_LEADER_MONTHLY_HOURS,
  TEAM_LEADER_MONTHS,
  TWO_OR_MORE_EXTRA,
  amountByAverageCost,
  formatPoints,
  pointsSum,
  swBonusAmountWon,
  visitRatePercent,
  visitThresholdRows,
} from '@/lib/ltcHomeCareSocialWorkerBonus';
import { OG_IMAGES, SITE_URL, buildBreadcrumbJsonLd, jsonLdScriptProps } from '@/lib/seo';

const PATH = '/ltc/home-care-social-worker-bonus';
const URL = `${SITE_URL}${PATH}`;
const TITLE = '방문요양 사회복지사 등 배치 가산';
const DESCRIPTION =
  '방문요양을 포함해 가정방문급여를 하는 기관의 수급자가 15명 이상이고, 사회복지사·간호(조무)사·팀장급 요양보호사가 모든 수급자 가정을 매월 방문해 급여관리를 하면 받는 가산입니다. 직종별 가산점수(의무 배치 사회복지사 1.8점), 서비스유형점수 1.8점, 방문 비율별 산정, 계산식과 예시를 장기요양 고시 제57·58조 원문과 대조해 정리했습니다.';

const won = (amount: number) => `${amount.toLocaleString('ko-KR')}원`;
const points = (tenths: number) => `${formatPoints(tenths)}점`;

// 예시 1·2 — 방문요양 수급자 20명, 의무 사회복지사 1명, 방문요양 급여비용 합 2,400만 원
const EX1 = { recipients: 20, cost: 24_000_000 };
const EX1_BASE = (EX1.cost * BASE_AMOUNT_PERCENT) / 100;
const EX1_POINTS = pointsSum(['mandatorySocialWorker']);
const EX1_AMOUNT = swBonusAmountWon(EX1.cost, EX1_POINTS, EX1.recipients, 100);
const EX2_VISITED_A = 18;
const EX2_RATE_A = visitRatePercent(EX2_VISITED_A, EX1.recipients) ?? 0;
const EX2_AMOUNT_A = swBonusAmountWon(EX1.cost, EX1_POINTS, EX1.recipients, EX2_RATE_A);
const EX2_VISITED_B = 16;
const EX2_RATE_B = visitRatePercent(EX2_VISITED_B, EX1.recipients) ?? 0;
const EX2_AMOUNT_B = swBonusAmountWon(EX1.cost, EX1_POINTS, EX1.recipients, EX2_RATE_B);

// 예시 3 — 방문요양 수급자 40명, 의무 사회복지사 + 팀장급 요양보호사, 급여비용 합 4,800만 원
const EX3 = { recipients: 40, cost: 48_000_000 };
const EX3_BASE = (EX3.cost * BASE_AMOUNT_PERCENT) / 100;
const EX3_POINTS = pointsSum(['mandatorySocialWorker', 'teamLeaderCaregiver']);
const EX3_AMOUNT = swBonusAmountWon(EX3.cost, EX3_POINTS, EX3.recipients, 100);

const VISIT_ROWS = visitThresholdRows([15, 16, 17, 18, 19, 20, 21, 22, 23, 24, 25, 26, 27, 28, 29, 30, 40, 50, 60]);
const AVERAGE_COSTS = [600_000, 800_000, 1_000_000, 1_200_000, 1_400_000];

export const metadata: Metadata = {
  title: `${TITLE} — 요건·급여관리·가산점수 1.8점과 계산 예시(고시 제57·58조)`,
  description: DESCRIPTION,
  keywords:
    '방문요양 사회복지사 가산, 사회복지사 등 배치 가산, 방문요양 사회복지사 배치 가산, 방문요양 급여관리, 팀장급 요양보호사 가산, 방문요양 가산금, 방문요양 사회복지사 1.8점, 제57조 제58조',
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
    question: '방문요양 사회복지사 등 배치 가산은 어떤 기관이 받나요?',
    answer:
      '방문요양급여를 포함해 1가지 이상 가정방문급여(방문요양·방문목욕·방문간호)를 제공하는 기관의 수급자 수가 15명 이상이고, 사회복지사·간호(조무)사·팀장급 요양보호사 중 1명 이상을 배치해 급여관리 업무를 모두 수행한 경우입니다. 방문요양 수급자가 15인 이상인 기관은 사회복지사를 1명 이상 배치해야 합니다(장기요양급여 제공기준 및 급여비용 산정방법 등에 관한 고시 제57조제1항).',
  },
  {
    question: '방문요양 사회복지사 가산점수는 몇 점인가요?',
    answer:
      '노인복지법 시행규칙 별표 9에 따라 수급자 15인 이상 방문요양기관이 의무적으로 배치해야 하는 사회복지사는 1인당 1.8점(가목), 팀장급 요양보호사·간호(조무)사는 1인당 1점, 사회복지사는 1.2점(나목)입니다. 가산인정 인원수가 2명 이상이면 0.2점을 추가로 산정하고, 서비스유형점수는 1.8점입니다(고시 제58조제1항제3호·제4호).',
  },
  {
    question: '사회복지사 등 배치 가산금액은 어떻게 계산하나요?',
    answer:
      '가산금액 = 해당 월 가산 기준금액 × [가산점수의 합/입소자수] × 서비스유형점수입니다. 기준금액은 가산을 받으려는 급여유형의 수급자별 급여비용 합의 85%, 입소자수는 그 급여를 제공한 수급자 수(종일 방문요양급여만 이용한 수급자 제외), 서비스유형점수는 1.8점이고 10원 미만은 반올림합니다(고시 제58조제1항, 제56조제1항, 제52조제2항). 방문요양 수급자 20명·급여비용 합 2,400만 원인 기관의 의무 사회복지사 1명이 모든 가정을 방문했다면 3,304,800원입니다.',
  },
  {
    question: '급여관리 업무는 무엇을 해야 하나요?',
    answer:
      '가산을 받으려는 급여종류의 모든 수급자 가정을 매월 1회 이상 급여제공 시간 중에 방문해 적정 서비스 제공 여부를 확인하고 기록하는 업무와, 매월 수급자 욕구사정 및 수급자별 급여제공계획을 수립하고 기록하는 업무입니다(고시 제57조제2항).',
  },
  {
    question: '모든 수급자 가정을 방문하지 못하면 가산을 못 받나요?',
    answer:
      '수급자 수의 90% 이상의 가정을 방문했으면 가산점수의 80%, 80% 이상이면 50%를 산정합니다(고시 제58조제2항). 수급자의 사망·입원 등으로 방문이 불가능하거나 수급자 사정으로 월 중에 급여제공을 종료한 경우는 업무를 수행한 것으로 볼 수 있습니다(제57조제3항). 다만 특정 수급자에 대해 3개월 연속 급여관리를 누락하면 가산점수를 일체 산정하지 않습니다(제57조제4항, 제58조제2항 단서).',
  },
  {
    question: '팀장급 요양보호사는 어떤 사람인가요?',
    answer:
      '장기요양기관에서 요양보호사 실무경력이 5년(월 60시간 이상 근무한 기간이 60개월) 이상인 요양보호사입니다(고시 제11조의2제5항제2호). 팀장급 요양보호사가 급여관리 업무를 하면 1인당 가산점수 1점입니다(제58조제1항제3호나목).',
  },
  {
    question: '가족인 요양보호사가 돌보는 수급자도 방문해야 하나요?',
    answer:
      '수급자 수가 15인 이상으로 사회복지사 1명을 배치해야 하는 방문요양기관은 요양보호사가 가족 관계인 수급자에게 제공하는 방문요양급여에 대해서도 급여관리 업무를 수행해야 합니다. 사회복지사 등이 수급자 수의 50% 미만의 가정을 방문하거나 3개월 연속 누락이 있으면 그달 가족 관계인 수급자에게 제공한 전체 방문요양 급여비용의 90%를 산정합니다(고시 제69조의2).',
  },
  {
    question: '가산 대상인 팀장급 요양보호사가 방문요양을 직접 제공해도 되나요?',
    answer:
      '기관에 종사하는 요양보호사·간호(조무)사의 부득이한 사정으로 미리 계획된 방문요양·방문목욕·방문간호를 제공할 수 없는 경우에 한해 제공할 수 있고, 이때 해당 급여비용은 산정하지 않습니다. 방문목욕은 팀장급 요양보호사 1인을 포함한 요양보호사 2인이 제공하면 급여비용의 50%를 산정할 수 있습니다(고시 제58조제5항·제6항).',
  },
  {
    question: '수급자가 30명을 넘으면 사회복지사를 더 둬야 가산을 다 받나요?',
    answer:
      '가산인정 인원수는 가산을 적용받는 급여의 수급자 15명 이상 30명 미만이 1명이고, 30명 이상부터 수급자 30명 이하 단위로 1명씩 추가됩니다(고시 제58조제4항). 수급자가 30인 이상이고 사회복지사를 1인만 배치한 기관은 매월 수급자 30인 이상을 방문해 급여관리 업무를 하면 가산점수 100%를 산정합니다(제58조제3항). 사람을 더 두면 금액이 얼마나 늘어나는지는 30명 이상의 인원 경계가 원문 문장만으로 하나로 정해지지 않아 이 페이지에서 단정하지 않습니다.',
  },
];

const datasetJsonLd = {
  '@context': 'https://schema.org',
  '@type': 'Dataset',
  '@id': `${URL}#dataset`,
  name: '방문요양 사회복지사 등 배치 가산 — 종사자 직종별 가산점수, 방문 비율별 산정 비율, 수급자 수별 최소 방문 가정 수, 평균 급여비용별 가산금액',
  description:
    '장기요양급여 제공기준 및 급여비용 산정방법 등에 관한 고시 제57조·제58조의 방문요양 사회복지사 등 배치 가산 요건, 급여관리 업무, 종사자 직종별 가산점수와 서비스유형점수, 방문 비율에 따른 산정 비율(제58조제2항)을 옮기고, 수급자 수별로 가산점수 80%·50%가 되는 최소 방문 가정 수와 의무 배치 사회복지사 1명 기준 평균 급여비용별 가산금액을 계산한 표입니다.',
  url: URL,
  inLanguage: 'ko-KR',
  dateModified: HOME_CARE_SW_BONUS_VERIFIED_AT,
  isBasedOn: SW_BONUS_SOURCES.map((source) => source.url),
  variableMeasured: ['종사자 직종', '1인당 가산점수', '방문 비율', '가산점수 산정 비율', '수급자 수', '최소 방문 가정 수', '수급자 1인당 평균 급여비용', '가산금액(원)'],
  creator: { '@type': 'Organization', '@id': `${SITE_URL}/#organization`, name: '케어브이' },
  publisher: { '@id': `${SITE_URL}/#organization` },
};

const breadcrumbJsonLd = buildBreadcrumbJsonLd([
  { name: '장기요양 기준표', path: '/ltc' },
  { name: TITLE, path: PATH },
]);

const ROLE_ROWS: ReadonlyArray<{ role: string; points: string; basis: string }> = [
  {
    role: '노인복지법 시행규칙 별표 9에 따라 수급자 15인 이상 방문요양기관이 의무적으로 배치해야 하는 사회복지사',
    points: `1인당 ${points(POINTS_PER_PERSON.mandatorySocialWorker)}`,
    basis: '제58조제1항제3호가목',
  },
  { role: '팀장급 요양보호사', points: `1인당 ${points(POINTS_PER_PERSON.teamLeaderCaregiver)}`, basis: '제58조제1항제3호나목' },
  { role: '간호(조무)사', points: `1인당 ${points(POINTS_PER_PERSON.nurse)}`, basis: '제58조제1항제3호나목' },
  { role: '사회복지사(나목)', points: `1인당 ${points(POINTS_PER_PERSON.socialWorker)}`, basis: '제58조제1항제3호나목' },
  { role: '가산인정 인원수가 2명 이상인 경우', points: `${points(TWO_OR_MORE_EXTRA)} 추가`, basis: '제58조제1항제3호 단서' },
  { role: '서비스유형점수', points: points(SERVICE_TYPE_POINTS), basis: '제58조제1항제4호' },
];

export default function HomeCareSocialWorkerBonusPage() {
  return (
    <>
      <script {...jsonLdScriptProps(datasetJsonLd)} />
      <script {...jsonLdScriptProps(buildLtcFaqJsonLd(URL, FAQ))} />
      <script {...jsonLdScriptProps(breadcrumbJsonLd)} />

      <LtcPage
        title={TITLE}
        badge="고시 제57·58조 · 제2026-189호 기준"
        verifiedAt={HOME_CARE_SW_BONUS_VERIFIED_AT}
        lede={
          <>
            <p>
              <strong>
                방문요양 사회복지사 등 배치 가산은 방문요양을 포함해 가정방문급여를 1가지 이상 제공하는 기관의 수급자가 15명 이상일 때,
                사회복지사·간호(조무)사·팀장급 요양보호사 중 1명 이상을 배치해 급여관리 업무를 모두 수행하면 받습니다(고시 제57조제1항).
                가산점수는 별표 9에 따라 의무 배치하는 사회복지사 1인당 1.8점, 팀장급 요양보호사·간호(조무)사 1인당 1점이고, 같은 호
                나목은 사회복지사를 1.2점으로 정합니다.
              </strong>
            </p>
            <p>
              급여관리 업무는 모든 수급자의 가정을 매월 1회 이상 급여제공 시간 중에 방문해 확인·기록하고, 매월 욕구사정과 급여제공계획을
              수립·기록하는 일입니다. 가산금액은 그달 가산을 받으려는 급여유형의 수급자별 급여비용 합의 85% × (가산점수의 합 ÷ 수급자
              수) × 서비스유형점수
              1.8점으로, 방문요양 수급자 20명·급여비용 합 2,400만 원인 기관의 의무 사회복지사 1명이 모든 가정을 방문했다면{' '}
              {won(EX1_AMOUNT)}입니다. 90% 이상만 방문하면 가산점수의 80%, 80% 이상이면 50%를 산정하고, 특정 수급자에 대해 3개월
              연속 급여관리를 누락하면 가산점수를 일체 산정하지 않습니다.
            </p>
          </>
        }
      >
        <LtcBlock
          title="가산 요건 — 고시 제57조제1항·제54조"
          description={
            <p>
              고시 제53조 가산 유형 표는 &lsquo;방문요양 사회복지사 등 배치&rsquo; 가산이 적용되는 기관을 &lsquo;방문요양급여를 포함하여
              1개 이상의 가정방문급여를 제공하는 기관&rsquo;으로 적고 있습니다. 가정방문급여는 방문요양·방문목욕·방문간호
              급여입니다(제6조제4항제3호).
            </p>
          }
        >
          <div className="carev-ltc-prose">
            <ul>
              <li>
                <strong>수급자 15명 이상</strong> — 기관의 수급자수가 15명 이상인 경우 사회복지사, 간호(조무)사 및 팀장급 요양보호사 중
                1명 이상을 배치해 제57조제2항의 급여관리 업무를 모두 수행하면 가산합니다(제57조제1항 본문).
              </li>
              <li>
                <strong>방문요양 수급자 15인 이상이면 사회복지사 의무</strong> — 방문요양 수급자 수가 15인 이상인 기관은 사회복지사를 1명
                이상 배치해야 합니다(제57조제1항 단서). 노인복지법 시행규칙 별표 9 제4호가목 표도 방문요양 사회복지사를
                &lsquo;1명(수급자 15명 이상)&rsquo;으로 정합니다.
              </li>
              <li>
                <strong>팀장급 요양보호사</strong> — 장기요양기관에서 요양보호사 실무경력 5년(월 {TEAM_LEADER_MONTHLY_HOURS}시간 이상 근무한
                기간이 {TEAM_LEADER_MONTHS}개월) 이상인 요양보호사입니다(제11조의2제5항제2호).
              </li>
              <li>
                <strong>인력배치기준 충족</strong> — 이 가산을 받으려면 제48조의 인력배치기준을 충족해야 합니다(제54조제1항). 재가급여의
                인력은 노인복지법 시행규칙 별표 9를 따르고(노인장기요양보험법 시행규칙 제23조제2항제1호), 별표 9의 방문요양 기준은 시설장
                1명, 사회복지사 1명(수급자 15명 이상), 요양보호사 15명 이상(농어촌지역의 경우 5명 이상)입니다. 주·야간보호나 단기보호를
                하는 시설이 방문요양을 함께 제공하면 방문요양 요양보호사를 10명 이상(농어촌지역 5명 이상)으로 할 수 있습니다(별표 9
                제5호나목3)). 기준을 채웠는지는 머릿수가 아니라 제51조의 근무인원수 산정방법으로 셉니다 — 근무인원 1인은 휴게시간을 빼고 월
                기준 근무시간(제49조) 이상 신고한 직종으로 실제 근무한 직원이고, 모자라는 직원들의 근무시간은 합해 셀 수 있습니다(제48조제2항,
                제51조).
              </li>
              <li>
                <strong>급여유형별 적용</strong> — 1개 이상의 재가급여를 제공하는 기관은 급여유형별로 가산을 적용합니다(제54조제4항).
              </li>
              <li>
                겸직 직원, 출산전후휴가 중인 직원, 유산·사산휴가를 30일 넘게 쓰고 있는 직원, 퇴사특례(제67조제2항·제3항)를 적용받는
                직원은 그 직종의 가산 적용을 위한 근무인원수에 넣지 않습니다(제54조제5항).
              </li>
            </ul>
          </div>
        </LtcBlock>

        <LtcBlock title="급여관리 업무 — 고시 제57조제2항~제6항">
          <div className="carev-ltc-prose">
            <ol>
              <li>
                가산을 적용받고자 하는 급여종류의 <strong>모든 수급자의 가정을 매월 1회 이상 급여제공 시간 중에 방문</strong>하여 적정
                서비스 제공 여부를 확인하고 기록하는 업무(제2항제1호)
              </li>
              <li>매월 수급자 욕구사정 및 수급자별 급여제공계획을 수립하고 기록하는 업무(제2항제2호)</li>
            </ol>
            <ul>
              <li>
                <strong>업무를 수행한 것으로 볼 수 있는 경우(제3항)</strong> — 제1호는 불가피하게 방문하지 못한 경우로, 수급자의 사망,
                입원 등의 사유로 가정 방문이 불가능한 경우와 수급자의 사정으로 월 중에 급여제공을 종료한 경우입니다. 제2호는 급여제공이
                18시 이후 06시 이전에만 이루어져 급여제공 이외의 시간에 방문한 경우이고, 이때는 매월 1회 이상 수급자와 급여제공자를 모두
                면담해야 합니다.
              </li>
              <li>
                <strong>3개월 연속 누락 금지(제4항)</strong> — 특정 수급자에 대해 3개월 연속 급여관리 업무수행을 누락해서는 안 됩니다. 이를
                위반하면 가산점수를 일체 산정하지 않습니다(제58조제2항·제3항 단서).
              </li>
              <li>
                <strong>통합재가서비스 제공기관(제5항)</strong> — 사회복지사, 간호사, 간호조무사, 팀장급 요양보호사 중 1명 이상이
                노인장기요양보험법 시행규칙 별표 1에 따른 급여관리 업무를 수행한 경우, 주·야간보호형 통합재가서비스 제공기관은 사회복지사,
                간호사, 간호조무사 중 1명 이상이 주·야간보호를 월 10일 이상 이용하는 수급자에게 주·야간보호 제공 시간 중에 그 업무를
                수행한 경우 급여관리 업무를 수행한 것으로 볼 수 있습니다.
              </li>
              <li>
                <strong>인지활동형 방문요양</strong> — 프로그램관리자(프로그램관리자인 시설장 포함)가 수급자의 가정을 월 1회 이상 방문해
                급여관리 업무를 함께 수행하면 제57조제2항과 제69조의2제1항에 따른 방문으로 봅니다(제17조제6항제5호).
              </li>
              <li>그 밖의 업무수행 시 주의사항 등 세부사항은 국민건강보험공단 이사장이 정합니다(제57조제6항).</li>
            </ul>
          </div>
        </LtcBlock>

        <LtcBlock
          title="종사자 직종별 가산점수 — 고시 제58조제1항"
          description={
            <p>
              급여관리 업무를 하는 사람 1명당 점수입니다. 제58조제1항은 가산금액 산정에 제56조제1항의 각 호를 제외한 본문(계산식)을
              준용한다고 적고, 제58조제4항은 수급자 수 규모에 따른 &lsquo;사회복지사 등의 가산인정 인원수&rsquo;를 따로 정합니다.
            </p>
          }
        >
          <div className="carev-ltc-tablewrap">
            <table className="carev-ltc-table">
              <thead>
                <tr>
                  <th scope="col">구분</th>
                  <th scope="col" className="carev-ltc-num carev-ltc-focus">가산점수</th>
                  <th scope="col">근거</th>
                </tr>
              </thead>
              <tbody>
                {ROLE_ROWS.map((row) => (
                  <tr key={row.role}>
                    <th scope="row">{row.role}</th>
                    <td className="carev-ltc-num carev-ltc-focus">{row.points}</td>
                    <td>{row.basis}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="carev-ltc-prose">
            <p>
              나목의 원문은 &ldquo;팀장급 요양보호사 또는 간호(조무)사는 1인당 1점, 사회복지사는 1.2점&rdquo;입니다. 가목의 의무 배치
              사회복지사가 1.8점이므로 나목의 1.2점은 가목에 해당하지 않는 사회복지사의 점수로 읽히지만, 원문이 그렇게 적은 것은
              아닙니다.
            </p>
            <p>
              단서의 원문은 &ldquo;가산인정 인원수가 2명 이상인 경우 0.2점을 추가로 산정한다&rdquo;입니다. &lsquo;가산인정
              인원수&rsquo;를 실제로 인정된 사람 수로 볼지 수급자 규모별 인정 인원으로 볼지는 문장에 없어, 이 페이지는 두 수가 모두
              2명 이상인 경우(예시 3)만 계산했습니다. 이 0.2점에도 아래 방문 비율(80%·50%)을 곱하는지도 원문에 적혀 있지 않습니다.
            </p>
          </div>
        </LtcBlock>

        <LtcBlock title="가산인정 인원수 — 고시 제58조제4항·제3항">
          <div className="carev-ltc-prose">
            <p>
              제4항은 &ldquo;사회복지사 등의 가산인정 인원수는 가산을 적용받는 급여의 수급자수 규모에 따라 다음 각 호와 같다&rdquo;고
              적습니다. 기관 전체(제57조제1항 본문)나 방문요양(같은 항 단서)이 아니라 가산을 적용받는 급여의 수급자 수가 기준입니다.
            </p>
            <ul>
              <li>&ldquo;수급자 수 15명 이상 30명 미만 : 1명&rdquo;(제4항제1호)</li>
              <li>
                &ldquo;수급자 수 30명 이상부터 사회복지사 등 가산 인원은 수급자 수 30명 이하 단위로 1명씩 추가&rdquo;(제4항제2호)
              </li>
              <li>
                <strong>수급자 30인 이상·사회복지사 1인만 배치</strong> — 가정방문급여 수급자가 30인 이상이고 제57조제1항 단서에 따라
                사회복지사를 1인만 배치한 경우, 매월 수급자 30인 이상을 방문해 급여관리 업무를 수행하면 가산점수 100%를
                산정합니다(제3항). 3개월 연속 누락이 있으면 일체 산정하지 않습니다.
              </li>
            </ul>
            <p>
              15명 이상 30명 미만은 1명으로 분명합니다. 30명 이상은 &lsquo;30명 이하 단위&rsquo;를 어디서부터 세는지(예를 들어 30명·31명·60명이
              각각 몇 명인지)가 문장만으로 하나로 정해지지 않아, 수급자 수별 인원 표로 옮기지 않았습니다. 가산 지급기준 등 세부사항은
              국민건강보험공단 이사장이 정합니다(제54조제7항). 가산인정 인원수는 방문요양 사회복지사·가산 대상 간호(조무)사·팀장급
              요양보호사를 인건비 지출비율의 장기요양요원으로 인정하는 인원으로도 쓰입니다(제11조의2제5항제2호).
            </p>
          </div>
        </LtcBlock>

        <LtcBlock
          title="방문 비율에 따른 산정 — 고시 제58조제2항"
          description={
            <>
              <p>
                사회복지사 등이 모든 수급자의 가정을 방문해 업무를 수행하면 가산점수의 100%, 수급자수의 90% 이상의 가정을 방문하면 80%,
                80% 이상의 가정을 방문하면 50%를 산정합니다. 80% 미만을 방문한 경우의 비율은 제2항에 없습니다.
              </p>
              <p>
                아래 표는 수급자 1명 = 가정 1곳으로 놓고 셌습니다(한 가정에 수급자가 여럿인 경우의 셈은 원문에 없습니다). 제57조제3항에
                해당하는 수급자는 업무를 수행한 것으로 볼 수 있습니다.
              </p>
              <p>
                <strong>30명 이상 행(30·40·50·60명)</strong>은 제2항만 적용한 값입니다. 가정방문급여 수급자가 30인 이상이고 사회복지사를
                1명만 배치한 기관은 매월 30명 이상을 방문하면 100%를 산정합니다(제3항) — 예를 들어 40명 기관이라도 30가정 이상이면
                100%입니다.
              </p>
            </>
          }
        >
          <div className="carev-ltc-tablewrap">
            <table className="carev-ltc-table">
              <thead>
                <tr>
                  <th scope="col">수급자 수</th>
                  <th scope="col" className="carev-ltc-num">가산점수 100%</th>
                  <th scope="col" className="carev-ltc-num carev-ltc-focus">가산점수 80%(90% 이상)</th>
                  <th scope="col" className="carev-ltc-num">가산점수 50%(80% 이상)</th>
                </tr>
              </thead>
              <tbody>
                {VISIT_ROWS.map((row) => (
                  <tr key={row.recipients}>
                    <th scope="row">{row.recipients}명</th>
                    <td className="carev-ltc-num">{row.recipients}가정 모두</td>
                    <td className="carev-ltc-num carev-ltc-focus">{row.for80}가정 이상</td>
                    <td className="carev-ltc-num">{row.for50}가정 이상</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </LtcBlock>

        <LtcBlock title="가산금액 계산식 — 고시 제58조제1항·제56조제1항">
          <div className="carev-ltc-prose">
            <p>
              <strong>가산금액 = 해당 월 가산 기준금액 × [가산점수의 합/입소자수] × 서비스유형점수</strong>
            </p>
            <ul>
              <li>
                <strong>입소자수</strong> — 해당 월 가산을 적용받고자 하는 급여유형의 급여를 제공한 수급자수입니다. 제36조의2의 종일
                방문요양급여만 이용한 수급자는 제외합니다(제58조제1항제1호).
              </li>
              <li>
                <strong>해당 월 가산 기준금액</strong> — 그 수급자별로 해당 급여유형 급여비용의 합의 85%입니다. 종일 방문요양급여만 이용한
                수급자의 종일 방문요양급여비용과, 가산이 적용되는 두 가지 이상 급여유형을 이용한 수급자에게 일부 급여유형의 급여관리
                업무를 하지 않은 경우 그 급여유형의 급여비용은 합에서 뺍니다(제58조제1항제2호). 가산을 계산하는 급여비용은 월 한도액
                범위 안의 비용만이고, 다만 월 한도액 밖에서 이용한 방문간호급여비용(제13조제2항제2호)과 단기보호 연장분·가족휴가제
                급여비용(제5호)은 포함합니다(제52조제1항).
              </li>
              <li>
                <strong>가산점수의 합</strong> — 위 직종별 점수의 합에 방문 비율에 따른 산정 비율(100%·80%·50%)을 적용합니다(제58조제1항제3호,
                제2항).
              </li>
              <li>
                <strong>서비스유형점수</strong> — 1.8점입니다(제58조제1항제4호).
              </li>
              <li>계산한 금액에 10원 미만 단수가 있으면 반올림합니다(제52조제2항).</li>
              <li>
                제5장제2절에서 정하는 가산금은 재가급여 월 한도액에 포함되지 않습니다(제13조제2항제8호). 제57조·제58조는 제5장제2절(급여비용
                가산산정 기준)에 있습니다.
              </li>
            </ul>
            <p>
              계산식은 국가법령정보센터 고시 본문(제56조제1항)에 그림으로 실려 있어, 케어브이가 그림을 내려받아 확대해 읽은 문장을 그대로
              옮겼습니다.
            </p>
          </div>
        </LtcBlock>

        <LtcBlock
          title="수급자 1인당 평균 급여비용별 가산금액"
          description={
            <p>
              의무 배치 사회복지사 1명(1.8점)이 모든 가정을 방문한 달(수급자 15명 이상 30명 미만, 가산인정 인원수 1명)입니다. 계산식에서
              수급자 수가 약분되어 가산금액은 평균 급여비용 × 0.85 × 1.8 × 1.8 = 평균 급여비용 × 2.754가 되므로, 수급자가 15명이든
              29명이든 평균이 같으면 금액이 같습니다. 평균 급여비용은 월 한도액 범위 안의 금액입니다.
            </p>
          }
        >
          <div className="carev-ltc-tablewrap">
            <table className="carev-ltc-table">
              <thead>
                <tr>
                  <th scope="col">수급자 1인당 평균 급여비용(월)</th>
                  <th scope="col" className="carev-ltc-num carev-ltc-focus">가산금액(월)</th>
                </tr>
              </thead>
              <tbody>
                {AVERAGE_COSTS.map((average) => (
                  <tr key={average}>
                    <th scope="row">{won(average)}</th>
                    <td className="carev-ltc-num carev-ltc-focus">{won(amountByAverageCost(average))}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </LtcBlock>

        <LtcBlock
          title="계산 예시"
          description={
            <p>
              방문요양 급여유형에 대한 가산이고, 종일 방문요양급여만 이용한 수급자는 없다고 가정했습니다. 급여비용 합은 계산 과정을 보이려고
              정한 값이며 월 한도액 범위 안의 금액이라고 봅니다.
            </p>
          }
        >
          <div className="carev-ltc-prose">
            <h3>예시 1 — 방문요양 수급자 20명, 의무 사회복지사 1명, 급여비용 합 2,400만 원, 모든 가정 방문</h3>
            <ol>
              <li>방문요양 수급자가 15인 이상이라 사회복지사 1명이 의무이고, 그 사회복지사의 가산점수는 {points(EX1_POINTS)}입니다.</li>
              <li>기준금액: 24,000,000원 × 85% = {won(EX1_BASE)}.</li>
              <li>
                가산금액: {won(EX1_BASE)} × ({formatPoints(EX1_POINTS)} ÷ {EX1.recipients}) × 1.8 = <strong>{won(EX1_AMOUNT)}</strong>.
              </li>
            </ol>

            <h3>예시 2 — 같은 기관이 일부 가정을 방문하지 못한 달</h3>
            <ol>
              <li>
                {EX2_VISITED_A}가정 방문(수급자 수의 90%): 가산점수의 {EX2_RATE_A}% = 1.44점 → {won(EX1_BASE)} × (1.44 ÷ {EX1.recipients})
                × 1.8 = <strong>{won(EX2_AMOUNT_A)}</strong>.
              </li>
              <li>
                {EX2_VISITED_B}가정 방문(80%): 가산점수의 {EX2_RATE_B}% = 0.9점 → {won(EX1_BASE)} × (0.9 ÷ {EX1.recipients}) × 1.8 ={' '}
                <strong>{won(EX2_AMOUNT_B)}</strong>.
              </li>
              <li>15가정 방문(75%): 제58조제2항에 이 비율은 없습니다.</li>
              <li>
                방문하지 못한 수급자 가운데 사망·입원이나 월 중 급여 종료처럼 제57조제3항에 해당하는 사람은 업무를 수행한 것으로 볼 수
                있습니다. 어느 수급자든 3개월 연속 누락되면 가산점수 일체를 산정하지 않습니다.
              </li>
            </ol>

            <h3>예시 3 — 방문요양 수급자 40명, 의무 사회복지사와 팀장급 요양보호사 1명씩, 급여비용 합 4,800만 원, 모든 가정 방문</h3>
            <ol>
              <li>
                수급자 40명은 제58조제4항제2호(30명 이상부터 1명씩 추가)의 문장상 가산인정 인원수가 2명 이상으로 읽혀 두 사람이 모두
                인정되고, 실제로 인정된 사람도 2명이라 단서의 0.2점을 더했습니다. 사회복지사는 1명이라 제58조제3항(30가정 이상 방문 시
                100%)에도 해당하지만, 모든 가정을 방문했으므로 결과는 같습니다.
              </li>
              <li>
                가산점수의 합: {points(POINTS_PER_PERSON.mandatorySocialWorker)} + {points(POINTS_PER_PERSON.teamLeaderCaregiver)} +{' '}
                {points(TWO_OR_MORE_EXTRA)} = {points(EX3_POINTS)}.
              </li>
              <li>기준금액: 48,000,000원 × 85% = {won(EX3_BASE)}.</li>
              <li>
                가산금액: {won(EX3_BASE)} × ({formatPoints(EX3_POINTS)} ÷ {EX3.recipients}) × 1.8 = <strong>{won(EX3_AMOUNT)}</strong>.
              </li>
            </ol>
          </div>
        </LtcBlock>

        <LtcBlock title="가족인 요양보호사가 돌보는 수급자 — 고시 제69조의2">
          <div className="carev-ltc-prose">
            <ul>
              <li>
                수급자 수가 15인 이상으로 사회복지사 1명을 배치해야 하는 방문요양기관은 요양보호사가 가족 관계인 수급자에게 제공하는
                방문요양급여에 대해서도 제57조제2항의 급여관리 업무를 수행해야 합니다(제1항).
              </li>
              <li>
                사회복지사, 간호(조무)사, 팀장급 요양보호사가 <strong>수급자 수의 50% 미만의 가정</strong>을 방문해 급여관리 업무를
                수행하거나 3개월 연속 누락(제57조제4항)이 있으면, 해당 월에 요양보호사가 가족 관계인 수급자에게 제공한 전체 방문요양
                급여비용의 90%를 산정합니다(제2항).
              </li>
              <li>사망·입원 등 방문하지 못해도 수행으로 보는 경우(제57조제3항)를 똑같이 적용합니다(제3항).</li>
              <li>
                가족인 요양보호사의 급여비용 산정(가-2, 월 20일 등)은{' '}
                <Link href="/ltc/home-care-fee-2026">2026년 방문요양 수가표</Link>의 &lsquo;가족인 요양보호사가 돌볼 때&rsquo;에
                정리했습니다.
              </li>
            </ul>
          </div>
        </LtcBlock>

        <LtcBlock title="가산 대상 종사자가 급여를 대신 제공할 때 — 고시 제58조제5항·제6항">
          <div className="carev-ltc-prose">
            <ul>
              <li>
                가산 대상인 간호(조무)사와 팀장급 요양보호사는 해당 기관에 종사하는 간호(조무)사·요양보호사의 부득이한 사정으로 미리 계획된
                방문요양·방문목욕·방문간호를 제공할 수 없는 경우에 한해 그 급여를 제공할 수 있고, 이때 해당 급여비용은 산정하지
                않습니다(제5항).
              </li>
              <li>
                방문목욕을 팀장급 요양보호사 1인을 포함한 요양보호사 2인이 제공하면 해당 급여비용의 50%를 산정할 수 있습니다(제6항). 방문목욕
                금액은 <Link href="/ltc/home-bath-nursing-fee-2026">2026년 방문목욕·방문간호 수가표</Link>에 있습니다.
              </li>
            </ul>
          </div>
        </LtcBlock>

        <LtcBlock title="가산 대상 종사자에게 함께 적용되는 조문">
          <div className="carev-ltc-prose">
            <ul>
              <li>
                <strong>장기근속 장려금(제11조의4)</strong> — 방문요양·방문목욕·방문간호에서 제57조의 업무를 수행하는 가산 대상
                종사자[사회복지사, 팀장급 요양보호사, 간호(조무)사]도 대상입니다(제1항제3호). 같은 기관기호에서 퇴사·휴직 없이 12개월
                이상, 월 120시간 이상 근무해야 하고(제2항, 6개월 이내 복직·재취업과 육아휴직 후 복직 등 예외는 제3항), 계속근무기간 12개월 이상 36개월 미만 월 50,000원, 36개월 이상 60개월 미만
                월 140,000원, 60개월 이상 84개월 미만 월 160,000원, 84개월 이상 월 180,000원입니다(제6항제1호). 산정하는 달에 월 120시간을
                채우지 못했거나 육아휴직 중이면 그달은 산정하지 않습니다(제6항 단서).
              </li>
              <li>
                방문 서비스를 하던 요양보호사나 간호(조무)사가 직종 변경 없이 제57조의 업무를 하는 가산 대상 종사자로 바뀐 기간은 1회에
                한해 가산 대상 종사자로 계속 근무한 것으로 봅니다. 3개월 이내에 다시 방문 서비스 요양보호사·간호(조무)사로 바꾸면 그
                종사자로 계속 근무한 것으로 보고, 가산 대상 종사자로 제57조의 업무를 한 기간은 계속근무기간에서 뺍니다(제11조의4제5항).
              </li>
              <li>
                <strong>농·어촌 인력수급취약지역 장기요양요원 지원금(제11조의8)</strong> — 고시 별표 2 또는 「가족요양비 지급 및
                의사소견서 제출 제외대상 섬·벽지지역 고시」 별표 1 중 섬 지역에 있는 기관에서 제57조제2항의
                급여관리 업무를 하며 월 120시간 이상 근무한 사회복지사, 팀장급 요양보호사, 간호사, 간호조무사(가산 대상 기관의 종사자에
                한함)에게 1인당 월 1회 최대 5만원을 산정할 수 있습니다(제1항제2호).
              </li>
              <li>
                <strong>원거리교통비용(제21조·제22조)</strong> — 기관의 장은 원거리교통비용 적용대상 수급자를 방문해 급여관리 업무를 한
                사회복지사 등에게도 원거리교통비용을 지급해야 하고(제21조제2항), 급여관리 업무를 하는 사회복지사 등이 같은 수급자를 월 중
                1회 이상 방문해도 원거리교통비용은 월 1회만 산정합니다(제22조제3항).
              </li>
            </ul>
          </div>
        </LtcBlock>

        <LtcBlock title="가산을 적용하지 않는 달 — 고시 제52조·제54조">
          <div className="carev-ltc-prose">
            <ul>
              <li>인력배치기준을 충족하지 못하면 이 가산을 받을 수 없습니다(제54조제1항).</li>
              <li>
                월 중 업무정지, 지정취소 또는 기관유형이 변경된 경우와 월 단위의 1일 평균 입소자의 수가 1명 미만인 경우에는 가산을 적용하지
                않습니다. 월 중 첫날에 기관유형이 바뀐 경우는 예외입니다(제52조제3항).
              </li>
              <li>
                공단은 가산을 받은 기관의 서비스 제공 적정성을 확인하려고 서비스 모니터링을 하고, 기관은 현장 확인 요구에 응해야
                합니다(제54조제6항).
              </li>
            </ul>
            <p>
              시설급여·주·야간보호·단기보호의 인력추가배치 가산은{' '}
              <Link href="/ltc/daycare-staffing-bonus">주간보호센터 인력추가배치 가산</Link>과{' '}
              <Link href="/ltc/nursing-home-staffing-bonus">요양원 인력추가배치 가산</Link>에 정리했습니다.
            </p>
          </div>
        </LtcBlock>

        <LtcFaq items={FAQ} />

        <LtcSources
          sources={SW_BONUS_SOURCES}
          verifiedAt={HOME_CARE_SW_BONUS_VERIFIED_AT}
          note={
            <p>
              제57조·제58조·제69조의2는 고시 본문 글자를, 제58조가 준용하는 제56조제1항의 계산식과 제53조 가산 유형 표는 본문 그림을
              내려받아 확대해 읽었습니다. 별표 9는 PDF를 그림으로 바꿔 방문요양 칸을 읽었습니다. 방문 비율별 최소 방문 가정 수, 평균
              급여비용별 가산금액, 계산 예시는 원문 규칙을 적용해 케어브이가 계산한 값입니다. 수급자 30명 이상의 가산인정 인원수는 원문
              문장만으로 경계가 하나로 정해지지 않아 표로 계산하지 않았습니다.
            </p>
          }
        />

        <LtcRelated currentPath={PATH} />
      </LtcPage>
    </>
  );
}
