/**
 * 장기요양등급 판정기준 — `node --test src/lib/ltcGradeCriteria.test.ts`
 *
 * 기대값은 원문 규칙을 손으로 적용한 값이다(코드에서 베끼지 않는다).
 * - 시행령 제7조제1항: 1등급 95점 이상, 2등급 75점 이상 95점 미만, 3등급 60점 이상 75점 미만, 4등급 51점 이상 60점 미만,
 *   5등급 치매환자로서 45점 이상 51점 미만, 인지지원등급 치매환자로서 45점 미만.
 * - 시행령 제8조제1항: 처음 2년, 갱신되면 1등급 5년·2~4등급 4년·5등급 및 인지지원등급 2년.
 * - 등급판정기준 고시 제2조: 52개 항목(신체기능 12·인지기능 7·행동변화 14·간호처치 9·재활 10),
 *   점수표(기능자립정도 1~3, 증상여부 예1/아니오0, 증상유무 있다1/없다0, 운동장애정도 1~3, 관절제한정도 1~3),
 *   제5호 — 75점 미만 + 치매 요건 + 회귀모형 0.5 이상이면 한 단계 위 등급의 최저점수.
 *   영역별 100점 득점 환산표(그림 35746899·35746901)의 원점수 칸도 신체기능 12~36, 인지기능 0~7, 행동변화 0~14,
 *   간호처치 0~9, 재활 10~30으로 되어 있다 — 아래 원점수 범위와 같다.
 *   환산점수 칸은 공단 건강Law 고시 전문(HWP) 글자 표에서 손으로 옮겼다(2026-12-15): 신체기능 13→13.19·24→53.06·35→88.40,
 *   인지기능 3→44.61·6→80.06, 행동변화 1→15.58·13→84.37, 간호처치 2→36.90·8→85.86, 재활 11→11.51·20→50.72·29→89.57,
 *   각 영역 처음 칸 .00·끝 칸 100.00.
 * - 시행령 별표 1: 노인성 질병 가~처 24개, 질병명에 '치매'가 들어간 것은 가~라(F00*·F01·F02*·F03).
 */
import test from 'node:test';
import assert from 'node:assert/strict';

import {
  ASSESSMENT_DOMAINS,
  CONVERSION_TABLE,
  GERIATRIC_DISEASES,
  GRADE_CRITERIA,
  INITIAL_VALIDITY_YEARS,
  conversionRawScores,
  convertedHundredths,
  dementiaAdjustedScore,
  formatConverted,
  domainItemCount,
  gradeById,
  gradeFor,
  rawScoreRange,
  scoreRangeLabel,
  totalItemCount,
} from './ltcGradeCriteria.ts';

test('여섯 등급의 점수 구간 — 시행령 제7조제1항 원문 표현', () => {
  assert.deepEqual(
    GRADE_CRITERIA.map((g) => [g.label, scoreRangeLabel(g), g.dementiaRequired]),
    [
      ['1등급', '95점 이상', false],
      ['2등급', '75점 이상 95점 미만', false],
      ['3등급', '60점 이상 75점 미만', false],
      ['4등급', '51점 이상 60점 미만', false],
      ['5등급', '45점 이상 51점 미만', true],
      ['인지지원등급', '45점 미만', true],
    ],
  );
});

test('경계 점수는 "이상" 쪽 등급 — 95·75·60·51·45', () => {
  assert.equal(gradeFor(100, false), '1');
  assert.equal(gradeFor(95, false), '1');
  assert.equal(gradeFor(94.9, false), '2');
  assert.equal(gradeFor(75, false), '2');
  assert.equal(gradeFor(74.9, false), '3');
  assert.equal(gradeFor(60, false), '3');
  assert.equal(gradeFor(59.9, false), '4');
  assert.equal(gradeFor(51, false), '4');
  assert.equal(gradeFor(51, true), '4'); // 치매가 있어도 51점이면 4등급
  assert.equal(gradeFor(50.9, true), '5');
  assert.equal(gradeFor(45, true), '5');
  assert.equal(gradeFor(44.9, true), 'cognitive');
  assert.equal(gradeFor(0, true), 'cognitive');
});

test('치매가 없으면 51점 미만은 어느 등급에도 해당하지 않는다', () => {
  assert.equal(gradeFor(50.9, false), null);
  assert.equal(gradeFor(45, false), null);
  assert.equal(gradeFor(30, false), null);
});

test('치매가 있어도 1~4등급은 점수대로', () => {
  assert.equal(gradeFor(96, true), '1');
  assert.equal(gradeFor(80, true), '2');
  assert.equal(gradeFor(65, true), '3');
  assert.equal(gradeFor(55, true), '4');
});

test('유효기간 — 처음 2년, 갱신 1등급 5년·2~4등급 4년·5등급·인지지원등급 2년', () => {
  assert.equal(INITIAL_VALIDITY_YEARS, 2);
  assert.equal(gradeById('1').renewedValidityYears, 5);
  assert.equal(gradeById('2').renewedValidityYears, 4);
  assert.equal(gradeById('3').renewedValidityYears, 4);
  assert.equal(gradeById('4').renewedValidityYears, 4);
  assert.equal(gradeById('5').renewedValidityYears, 2);
  assert.equal(gradeById('cognitive').renewedValidityYears, 2);
});

test('52개 항목 — 신체기능 12·인지기능 7·행동변화 14·간호처치 9·재활 10(운동장애 4 + 관절제한 6)', () => {
  assert.deepEqual(
    ASSESSMENT_DOMAINS.map((d) => [d.name, domainItemCount(d)]),
    [
      ['신체기능(기본적 일상생활기능)', 12],
      ['인지기능', 7],
      ['행동변화', 14],
      ['간호처치', 9],
      ['재활', 10],
    ],
  );
  const rehab = ASSESSMENT_DOMAINS[4];
  assert.deepEqual(
    rehab.groups.map((g) => [g.name, g.items.length]),
    [
      ['운동장애', 4],
      ['관절제한', 6],
    ],
  );
  assert.equal(totalItemCount(), 52);
});

test('영역별 원점수 범위 — 항목 수 × 최저·최고 점수 = 환산표 원점수 칸의 처음과 끝', () => {
  assert.deepEqual(
    ASSESSMENT_DOMAINS.map((d) => [d.name, rawScoreRange(d)]),
    [
      ['신체기능(기본적 일상생활기능)', { min: 12, max: 36 }], // 12 × 1, 12 × 3
      ['인지기능', { min: 0, max: 7 }],
      ['행동변화', { min: 0, max: 14 }],
      ['간호처치', { min: 0, max: 9 }],
      ['재활', { min: 10, max: 30 }], // (4 + 6) × 1, (4 + 6) × 3
    ],
  );
});

test('환산표 — 영역 다섯, 원점수 칸이 원점수 범위와 같고 79칸', () => {
  assert.deepEqual(
    CONVERSION_TABLE.map((c) => c.domain),
    ASSESSMENT_DOMAINS.map((d) => d.name),
  );
  for (const column of CONVERSION_TABLE) {
    const domain = ASSESSMENT_DOMAINS.find((d) => d.name === column.domain);
    assert.ok(domain);
    const range = rawScoreRange(domain);
    assert.equal(column.fromRaw, range.min, column.domain);
    assert.equal(column.fromRaw + column.hundredths.length - 1, range.max, column.domain);
  }
  // 25 + 8 + 15 + 10 + 21
  assert.equal(
    CONVERSION_TABLE.reduce((sum, c) => sum + c.hundredths.length, 0),
    79,
  );
  assert.deepEqual(conversionRawScores(), Array.from({ length: 37 }, (_, i) => i));
});

test('환산표 — 원문 칸(공단 고시 전문 HWP 글자 표에서 손으로 옮김)', () => {
  const read = (domain: string, raw: number) => {
    const h = convertedHundredths(domain, raw);
    return h === null ? null : formatConverted(h);
  };
  const body = '신체기능(기본적 일상생활기능)';
  assert.equal(read(body, 12), '0.00');
  assert.equal(read(body, 13), '13.19');
  assert.equal(read(body, 24), '53.06');
  assert.equal(read(body, 35), '88.40');
  assert.equal(read(body, 36), '100.00');
  assert.equal(read('인지기능', 0), '0.00');
  assert.equal(read('인지기능', 3), '44.61');
  assert.equal(read('인지기능', 6), '80.06');
  assert.equal(read('인지기능', 7), '100.00');
  assert.equal(read('행동변화', 1), '15.58');
  assert.equal(read('행동변화', 13), '84.37');
  assert.equal(read('행동변화', 14), '100.00');
  assert.equal(read('간호처치', 2), '36.90');
  assert.equal(read('간호처치', 8), '85.86');
  assert.equal(read('간호처치', 9), '100.00');
  assert.equal(read('재활', 10), '0.00');
  assert.equal(read('재활', 11), '11.51');
  assert.equal(read('재활', 20), '50.72');
  assert.equal(read('재활', 29), '89.57');
  assert.equal(read('재활', 30), '100.00');
  // 그 영역에 없는 원점수
  assert.equal(read(body, 11), null);
  assert.equal(read(body, 37), null);
  assert.equal(read('인지기능', 8), null);
  assert.equal(read('재활', 9), null);
  assert.equal(read('재활', 31), null);
  assert.equal(read('간호처치', 2.5), null);
});

test('환산표 — 원점수가 오르면 환산점수도 오른다(모든 영역)', () => {
  for (const column of CONVERSION_TABLE) {
    for (let i = 1; i < column.hundredths.length; i++) {
      assert.ok(column.hundredths[i] > column.hundredths[i - 1], `${column.domain} ${column.fromRaw + i}`);
    }
  }
});

test('환산 예시 — 항목 점수를 더한 원점수로 표를 찾는다', () => {
  // 신체기능 12개 항목 모두 부분도움(2점): 12 × 2 = 24 → 53.06
  assert.equal(formatConverted(convertedHundredths('신체기능(기본적 일상생활기능)', 12 * 2) ?? -1), '53.06');
  // 인지기능 7개 중 3개 '예'(1점): 3 → 44.61
  assert.equal(formatConverted(convertedHundredths('인지기능', 3) ?? -1), '44.61');
  // 재활 10개 항목 모두 2점(불완전운동장애·한쪽관절제한): 4 × 2 + 6 × 2 = 20 → 50.72
  assert.equal(formatConverted(convertedHundredths('재활', 4 * 2 + 6 * 2) ?? -1), '50.72');
  // 원점수 1점이 오를 때 환산점수가 오르는 폭(신체기능): 12→13 13.19, 24→25 55.17 − 53.06 = 2.11, 35→36 100 − 88.40 = 11.60
  const body = (raw: number) => convertedHundredths('신체기능(기본적 일상생활기능)', raw) ?? NaN;
  assert.equal(body(13) - body(12), 1319);
  assert.equal(body(25) - body(24), 211);
  assert.equal(body(36) - body(35), 1160);
});

test('환산점수 표기 — 소수 둘째 자리까지', () => {
  assert.equal(formatConverted(0), '0.00');
  assert.equal(formatConverted(5), '0.05');
  assert.equal(formatConverted(1319), '13.19');
  assert.equal(formatConverted(3690), '36.90');
  assert.equal(formatConverted(10000), '100.00');
});

test('없는 영역은 거절', () => {
  assert.throws(() => convertedHundredths('신체기능', 12), RangeError);
});

test('치매 보정 — 한 단계 위 등급의 최저점수, 75점 이상은 대상 아님', () => {
  assert.equal(dementiaAdjustedScore(74.9), 75); // 3등급 → 2등급 최저 75
  assert.equal(dementiaAdjustedScore(60), 75);
  assert.equal(dementiaAdjustedScore(59.9), 60); // 4등급 → 3등급 최저 60
  assert.equal(dementiaAdjustedScore(51), 60);
  assert.equal(dementiaAdjustedScore(50.9), 51); // 5등급 → 4등급 최저 51
  assert.equal(dementiaAdjustedScore(45), 51);
  assert.equal(dementiaAdjustedScore(44.9), 45); // 인지지원등급 → 5등급 최저 45
  assert.equal(dementiaAdjustedScore(10), 45);
  assert.equal(dementiaAdjustedScore(75), null);
  assert.equal(dementiaAdjustedScore(96), null);
});

test('노인성 질병 별표 1 — 24개, 치매가 들어간 질병명은 가~라', () => {
  assert.equal(GERIATRIC_DISEASES.length, 24);
  assert.equal(GERIATRIC_DISEASES[0].mark, '가');
  assert.equal(GERIATRIC_DISEASES[23].mark, '처');
  assert.deepEqual(
    GERIATRIC_DISEASES.filter((d) => d.name.includes('치매')).map((d) => [d.mark, d.code]),
    [
      ['가', 'F00*'],
      ['나', 'F01'],
      ['다', 'F02*'],
      ['라', 'F03'],
    ],
  );
  assert.equal(GERIATRIC_DISEASES.find((d) => d.mark === '버')?.code, 'U23.4');
  assert.equal(GERIATRIC_DISEASES.find((d) => d.mark === '서')?.code, 'R25.1');
  assert.equal(GERIATRIC_DISEASES.find((d) => d.mark === '처')?.code, 'G35');
});

test('잘못된 점수는 거절', () => {
  assert.throws(() => gradeFor(-1, true), RangeError);
  assert.throws(() => gradeFor(Number.NaN, false), RangeError);
});
