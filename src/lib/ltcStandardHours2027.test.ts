/**
 * 2027년 월 기준 근무시간 — `node --test src/lib/ltcStandardHours2027.test.ts`
 *
 * 기대값은 원문 규칙을 2027년 달력에 손으로 적용한 값이다(코드에서 베끼지 않는다).
 * - 고시 제49조제1항: (공휴일·근로자의 날·토요일 뺀 근무가능일수) × 8시간. 일요일은 규정 제2조제1호의 공휴일.
 * - 2027년 1월 1일은 금요일(한국천문연구원 음양력: 2월 1일 월요일 → 1월 31일 일요일에서 30일 거꾸로 셈).
 *   1년 365일 = 52주 + 금요일 하루 → 평일 261일.
 * - 천문연 음양력: 2/6(토) = 음력 2026년 12월 30일(말일), 2/7(일) = 음력 1월 1일, 2/8(월), 5/13(목) = 음력 4월 8일,
 *   9/14(화)·9/15(수)·9/16(목) = 음력 8월 14~16일.
 * - 대체공휴일(규정 제3조): 설날 2/7(일) → 2/8은 이미 공휴일이라 2/9(화). 노동절 5/1(토) → 5/2 일요일 다음 5/3(월).
 *   제헌절 7/17(토) → 7/19(월). 광복절 8/15(일) → 8/16(월). 개천절 10/3(일) → 10/4(월). 한글날 10/9(토) → 10/11(월).
 *   기독탄신일 12/25(토) → 12/27(월). 설날 전날 2/6(토)은 설·추석 연휴가 일요일과 겹칠 때만이라 없음, 현충일 6/6(일)은 대상 아님.
 * - 평일에 걸린 공휴일: 1/1, 2/8·9, 3/1, 5/3·5·13, 7/19, 8/16, 9/14·15·16, 10/4·11, 12/27 — 15일 → 근무가능일 261 − 15 = 246일.
 * - 우주항공청 「2027년 월력요항」(2026.6.29.): 주5일제 휴일 119일 → 365 − 119 = 246일. 토요일과 겹치는 공휴일 5일
 *   (2.6.·5.1.·7.17.·10.9.·12.25.), 일요일과 겹치는 공휴일 4일(2.7.·6.6.·8.15.·10.3.), 3일 이상 연휴 10번.
 */
import test from 'node:test';
import assert from 'node:assert/strict';

import {
  HOLIDAYS_2026,
  HOLIDAYS_2027,
  dayOfWeek,
  formatMonthDay,
  isWeekend,
  partTimeHeadcount,
  standardHours2027,
  standardHoursRows,
} from './ltcStandardHours.ts';

const rows = standardHours2027();

test('2027 월별 평일(월~금) 날수 — 1월 1일 금요일에서 손으로 센 값', () => {
  // 1월: 1일 금 1 + 4~29일 네 주 20 = 21 / 2월: 1일 월, 네 주 20 / 3월: 1일 월, 1~26일 20 + 29~31일 3 = 23
  // 4월: 1일 목, 1~2일 2 + 5~23일 15 + 26~30일 5 = 22 / 5월: 1일 토, 3~28일 20 + 31일 1 = 21 / 6월: 1일 화, 1~4일 4 + 7~25일 15 + 28~30일 3 = 22
  // 7월: 1일 목, 2 + 5~23일 15 + 26~30일 5 = 22 / 8월: 1일 일, 2~27일 20 + 30·31일 2 = 22 / 9월: 1일 수, 3 + 6~24일 15 + 27~30일 4 = 22
  // 10월: 1일 금, 1 + 4~29일 20 = 21 / 11월: 1일 월, 1~26일 20 + 29·30일 2 = 22 / 12월: 1일 수, 3 + 6~24일 15 + 27~31일 5 = 23
  assert.deepEqual(
    rows.map((r) => r.weekdays),
    [21, 20, 23, 22, 21, 22, 22, 22, 22, 21, 22, 23],
  );
  assert.equal(rows.reduce((sum, r) => sum + r.weekdays, 0), 261);
});

test('2027 월별 근무가능일수와 월 기준 근무시간', () => {
  assert.deepEqual(
    rows.map((r) => r.workableDays),
    [20, 18, 22, 22, 18, 22, 21, 21, 19, 19, 22, 22],
  );
  assert.deepEqual(
    rows.map((r) => r.hours),
    [160, 144, 176, 176, 144, 176, 168, 168, 152, 152, 176, 176],
  );
  // 우주항공청 월력요항: 주5일제 휴일 119일 → 근무가능일 365 − 119 = 246일
  assert.equal(rows.reduce((sum, r) => sum + r.workableDays, 0), 365 - 119);
  assert.equal(rows.reduce((sum, r) => sum + r.hours, 0), 1968);
});

test('2027 빼는 날 — 평일에 걸린 공휴일·대체공휴일만', () => {
  const off = (month: number) => rows[month - 1].offWeekdays.map((h) => h.date);
  assert.deepEqual(off(1), ['2027-01-01']);
  assert.deepEqual(off(2), ['2027-02-08', '2027-02-09']);
  assert.deepEqual(off(3), ['2027-03-01']);
  assert.deepEqual(off(4), []);
  assert.deepEqual(off(5), ['2027-05-03', '2027-05-05', '2027-05-13']);
  assert.deepEqual(off(6), []);
  assert.deepEqual(off(7), ['2027-07-19']);
  assert.deepEqual(off(8), ['2027-08-16']);
  assert.deepEqual(off(9), ['2027-09-14', '2027-09-15', '2027-09-16']);
  assert.deepEqual(off(10), ['2027-10-04', '2027-10-11']);
  assert.deepEqual(off(11), []);
  assert.deepEqual(off(12), ['2027-12-27']);
  assert.equal(rows.reduce((sum, r) => sum + r.offWeekdays.length, 0), 15);
});

test('2027 주말에 걸린 공휴일 — 월력요항의 토요일 5일·일요일 4일과 같다', () => {
  const on = (dow: number) => HOLIDAYS_2027.filter((h) => dayOfWeek(h.date) === dow).map((h) => h.date);
  assert.deepEqual(on(6), ['2027-02-06', '2027-05-01', '2027-07-17', '2027-10-09', '2027-12-25']);
  assert.deepEqual(on(0), ['2027-02-07', '2027-06-06', '2027-08-15', '2027-10-03']);
  // 일요일 52일 + 24일 = 76일에서 일요일과 겹친 4일을 빼면 공휴일 72일 (월력요항)
  assert.equal(HOLIDAYS_2027.length, 24);
  assert.equal(52 + HOLIDAYS_2027.length - on(0).length, 72);
});

test('2027 요일 — 천문연 음양력에 적힌 요일과 같다', () => {
  assert.equal(formatMonthDay('2027-02-06'), '2월 6일(토)');
  assert.equal(formatMonthDay('2027-02-07'), '2월 7일(일)');
  assert.equal(formatMonthDay('2027-02-08'), '2월 8일(월)');
  assert.equal(formatMonthDay('2027-02-09'), '2월 9일(화)');
  assert.equal(formatMonthDay('2027-05-13'), '5월 13일(목)');
  assert.equal(formatMonthDay('2027-09-14'), '9월 14일(화)');
  assert.equal(formatMonthDay('2027-09-16'), '9월 16일(목)');
  // 설 연휴 대체공휴일만 화요일, 나머지 대체공휴일은 모두 월요일
  for (const h of HOLIDAYS_2027.filter((x) => x.name.endsWith('대체공휴일'))) {
    assert.equal(dayOfWeek(h.date), h.date === '2027-02-09' ? 2 : 1, h.date);
  }
  assert.equal(HOLIDAYS_2027.filter((x) => x.name.endsWith('대체공휴일')).length, 7);
});

test('2027 3일 이상 연휴 — 월력요항의 10번과 같다(주5일제 기준)', () => {
  const off = new Set(HOLIDAYS_2027.map((h) => h.date));
  const runs: string[] = [];
  let start = '';
  let length = 0;
  for (let t = Date.UTC(2027, 0, 1); t <= Date.UTC(2027, 11, 31); t += 86_400_000) {
    const date = new Date(t).toISOString().slice(0, 10);
    if (isWeekend(date) || off.has(date)) {
      if (length === 0) start = date;
      length += 1;
    } else {
      if (length >= 3) runs.push(`${start}+${length}`);
      length = 0;
    }
  }
  if (length >= 3) runs.push(`${start}+${length}`);
  assert.deepEqual(runs, [
    '2027-01-01+3',
    '2027-02-06+4',
    '2027-02-27+3',
    '2027-05-01+3',
    '2027-07-17+3',
    '2027-08-14+3',
    '2027-09-14+3',
    '2027-10-02+3',
    '2027-10-09+3',
    '2027-12-25+3',
  ]);
});

test('2027 목록 — 2027년 날짜만, 겹치지 않고 날짜순, 다른 해가 섞이면 멈춘다', () => {
  const dates = HOLIDAYS_2027.map((h) => h.date);
  assert.equal(new Set(dates).size, dates.length);
  assert.deepEqual([...dates].sort(), dates);
  for (const d of dates) assert.match(d, /^2027-\d{2}-\d{2}$/);
  assert.throws(() => standardHoursRows(2027, HOLIDAYS_2026), RangeError);
});

test('2027 시간제 합산 예시 — 9월 152시간', () => {
  // 230 ÷ 152 = 1.513… → 가산 1명, 감액 1.5 → 첫째자리 5라 남는다 → 1.5명
  assert.deepEqual(partTimeHeadcount(230, 152), { forBonus: 1, forPenalty: 1.5 });
  // 보조원(운전사) 100분의 50: 152 ÷ 2 = 76시간
  assert.equal(rows[8].hours / 2, 76);
});
