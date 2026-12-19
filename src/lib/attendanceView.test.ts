import test from 'node:test';
import assert from 'node:assert/strict';
import ExcelJS from 'exceljs';
import {
  isMissingCheckout, dayMinutes, dayStateOf, dayCounts, filterByState, vacationFirst, sortRows, parseDaySort, matchPerson, teamOptions, stateLabel, filterLabel,
  shortWhere, groupRejected, rejectedTitle, canFillTime, attemptCountFor, monthCell, attendeeCount, memberSummary,
  personDayLines, excelFileName, buildMonthMatrix, buildDayRecordRows, buildPersonTotalRows,
  type DayRowLike, type RejectedLike, type MonthMemberLike,
} from './attendanceView.ts';
import { buildAttendanceWorkbook } from './attendanceExcel.ts';

const TODAY = '2026-12-11';
const PAST = '2026-12-10';

const done: DayRowLike = { personId: '1', name: '강민서', checkInTime: '08:12', checkOutTime: '17:21', periods: [{ in: '08:12', out: '17:21' }] };
const open: DayRowLike = { personId: '2', name: '박예린', team: '요양팀', checkInTime: '08:19', checkOutTime: null, periods: [{ in: '08:19', out: null }] };
const twoOpen: DayRowLike = { personId: '3', name: '권지우', checkInTime: '07:44', checkOutTime: null, periods: [{ in: '07:44', out: '10:01' }, { in: '15:20', out: null }] };
// 오전에 나갔다가 오후에 다시 퇴근 없이 — 요약 퇴근은 오전 것이 아니라 마지막 구간으로 판단해야 한다
const none: DayRowLike = { personId: '4', name: '이수아' };
const vac: DayRowLike = { personId: '5', name: '유나연', vacation: '연차' };
const legacyOpen: DayRowLike = { memberId: 6, name: '옛서버', checkInTime: '09:00', checkOutTime: null };

test('퇴근 안 찍음 — 오늘은 근무 중, 지난 날만', () => {
  assert.equal(isMissingCheckout(TODAY, TODAY, open.periods, open.checkInTime, open.checkOutTime), false);
  assert.equal(isMissingCheckout(PAST, TODAY, open.periods, open.checkInTime, open.checkOutTime), true);
  assert.equal(isMissingCheckout(PAST, TODAY, done.periods, done.checkInTime, done.checkOutTime), false);
  assert.equal(isMissingCheckout(PAST, TODAY, undefined, null, null), false, '출근이 없으면 아니다');
});

test('퇴근 안 찍음 — 구간이 있으면 마지막 구간, 요약만 있으면(옛 서버) 요약 퇴근', () => {
  // 요약 퇴근이 있어도 마지막 구간이 열려 있으면 안 찍은 것
  assert.equal(isMissingCheckout(PAST, TODAY, twoOpen.periods, '07:44', '10:01'), true);
  assert.equal(isMissingCheckout(PAST, TODAY, undefined, '09:00', null), true);
  assert.equal(isMissingCheckout(PAST, TODAY, undefined, '09:00', '18:00'), false);
  // 구간이 있으면 요약 퇴근이 비어 있어도 마지막 구간으로 본다
  assert.equal(isMissingCheckout(PAST, TODAY, [{ in: '07:00', out: '10:00' }], '07:00', null), false);
});

test('상태 순서 — 휴가(출근 없을 때) > 퇴근 안 찍음 > 근무 중 > 퇴근 > 아직', () => {
  assert.equal(dayStateOf(TODAY, TODAY, vac), 'vacation');
  assert.equal(dayStateOf(TODAY, TODAY, { ...vac, checkInTime: '09:00', periods: [{ in: '09:00', out: null }] }), 'working', '반차 출근은 휴가가 아니다');
  assert.equal(dayStateOf(PAST, TODAY, open), 'missing');
  assert.equal(dayStateOf(TODAY, TODAY, open), 'working');
  assert.equal(dayStateOf(TODAY, TODAY, done), 'done');
  assert.equal(dayStateOf(TODAY, TODAY, none), 'none');
  assert.equal(dayStateOf(PAST, TODAY, legacyOpen), 'missing');
  assert.equal(stateLabel('none', false), '아직');
  assert.equal(stateLabel('none', true), '기록 없음', '지난 날은 아직이 아니라 기록 없음');
  assert.equal(stateLabel('vacation', true, '반차'), '반차');
  assert.equal(filterLabel('none', true), '기록 없음');
  assert.equal(filterLabel('none', false), '아직');
});

test('휴무자를 맨 위로 — 하루 쉰 사람 → 휴무 있으며 출근한 사람(반차) → 나머지, 같은 무리는 서버 순서', () => {
  const half: DayRowLike = { personId: '7', name: '문서준', vacation: '반차', checkInTime: '13:00', periods: [{ in: '13:00', out: null }] };
  const vac2: DayRowLike = { personId: '8', name: '한지민', vacation: '연차' };
  const rows = [done, open, half, none, vac, vac2, twoOpen];
  assert.deepEqual(filterByState(TODAY, TODAY, rows, 'all').map((r) => r.name), ['유나연', '한지민', '문서준', '강민서', '박예린', '이수아', '권지우']);
  assert.deepEqual(filterByState(TODAY, TODAY, rows, 'working').map((r) => r.name), ['문서준', '박예린', '권지우'], '반차 근무자도 근무 중 칸에서 위로');
  assert.deepEqual(vacationFirst(TODAY, TODAY, [done, open]).map((r) => r.name), ['강민서', '박예린'], '휴무자가 없으면 순서 그대로');
  assert.deepEqual(rows.map((r) => r.name)[0], '강민서', '원래 배열은 건드리지 않는다');
});

test('걸러 보기 칸 숫자 — rows에서 센다', () => {
  const rows = [done, open, twoOpen, none, vac, legacyOpen];
  assert.deepEqual(dayCounts(TODAY, TODAY, rows), { all: 6, working: 3, done: 1, missing: 0, none: 1, vacation: 1 });
  assert.deepEqual(dayCounts(PAST, TODAY, rows), { all: 6, working: 0, done: 1, missing: 3, none: 1, vacation: 1 });
  assert.deepEqual(filterByState(PAST, TODAY, rows, 'missing').map((r) => r.name), ['박예린', '권지우', '옛서버']);
  assert.equal(filterByState(PAST, TODAY, rows, 'all').length, 6);
  assert.equal(filterByState(TODAY, TODAY, rows, 'missing').length, 0);
});

test('이름 찾기(부분 일치)·팀 거르기·팀 목록', () => {
  assert.equal(matchPerson(open, '예', ''), true);
  assert.equal(matchPerson(open, ' 린 ', ''), true);
  assert.equal(matchPerson(open, '김', ''), false);
  assert.equal(matchPerson(open, '', '요양팀'), true);
  assert.equal(matchPerson(open, '', '간호팀'), false);
  assert.equal(matchPerson({ name: 'a', team: '요양팀', teams: ['요양팀', '지원팀'] }, '', '지원팀'), true, 'teams가 있으면 teams로');
  assert.deepEqual(teamOptions([{ team: '지원팀' }, { teams: ['요양팀', '지원팀'] }, { name: 'x' } as never, {}]), ['요양팀', '지원팀']);
});

test('짧은 장소 — QR 12m · 반경 밖 · 어르신 댁', () => {
  assert.equal(shortWhere('QR', 12, null, 50)?.text, 'QR 12m');
  assert.equal(shortWhere('QR', 120, null, 50)?.text, 'QR 120m · 반경 밖');
  assert.equal(shortWhere('QR', 50, null, 50)?.text, 'QR 50m');
  assert.equal(shortWhere('HOME', 40, '김순자 어르신 댁', 50, '김순자')?.text, '김순자 어르신 댁');
  assert.equal(shortWhere('HOME', 40, '김순자 어르신 댁', 50, '김순자')?.title, '김순자 어르신 댁 · 40m');
  assert.equal(shortWhere('HOME', 40, '박말순 어르신 댁', 50)?.text, '박말순 어르신 댁', '옛 서버는 장소에서 이름');
  assert.equal(shortWhere('MANUAL', null, null, 50), null);
});

const attempt = (p: Partial<RejectedLike>): RejectedLike => ({ memberName: '이수아', time: '08:00', result: 'OUT_OF_RANGE', distanceM: 200, method: 'HOME', elderName: '김순자', personId: '31', ...p });

test('인정 안 된 시도 묶기 — 계약 예시 문장', () => {
  const list: RejectedLike[] = [];
  const dists = [182, 190, 204, 211, 226, 233, 240, 251, 262];
  const times = ['08:14', '08:12', '08:11', '08:09', '08:08', '08:06', '08:04', '08:01', '07:58'];
  dists.forEach((d, i) => list.push(attempt({ distanceM: d, time: times[i] })));
  list.push(attempt({ memberName: '오지환', personId: '40', time: '07:45', result: 'LOW_ACCURACY', method: 'QR', distanceM: null }));
  list.push(attempt({ memberName: '박예린', personId: '2', time: '08:17', method: 'QR', distanceM: 85, elderName: null }));
  const groups = groupRejected(list);
  assert.equal(groups.length, 3);
  const g = groups[0];
  assert.equal(`${g.name} ${g.count}번 · ${g.timeText} · ${g.reasonText}`, '이수아 9번 · 07:58~08:14 · 김순자 어르신 댁에서 182~262m');
  assert.equal(groups[1].timeText, '07:45');
  assert.equal(groups[1].reasonText, '위치 부정확');
  assert.equal(groups[2].reasonText, '센터 밖 85m');
  assert.equal(rejectedTitle(groups), '인정 안 된 시도 · 3명 11번');
});

test('인정 안 된 시도 — 거리 하나·여러 종류·personId 없을 때 이름으로', () => {
  assert.equal(groupRejected([attempt({ distanceM: 182 })])[0].reasonText, '김순자 어르신 댁에서 182m');
  assert.equal(groupRejected([attempt({ method: 'QR', distanceM: 120 }), attempt({ method: 'QR', distanceM: 300 })])[0].reasonText, '센터 밖 120~300m');
  const mixed = groupRejected([attempt({ distanceM: 200 }), attempt({ distanceM: 210 }), attempt({ result: 'LOW_ACCURACY', method: 'QR', distanceM: null })])[0];
  assert.equal(mixed.reasonText, '김순자 어르신 댁에서 200~210m 외 1번');
  assert.equal(mixed.count, 3);
  // 같은 이름 두 사람도 personId가 다르면 따로
  assert.equal(groupRejected([attempt({ personId: '1' }), attempt({ personId: '2' })]).length, 2);
  // personId가 없으면 이름으로 묶는다
  assert.equal(groupRejected([attempt({ personId: null }), attempt({ personId: null })]).length, 1);
  assert.equal(groupRejected([attempt({ result: 'BAD_QR', method: 'QR', distanceM: null })])[0].reasonText, '옛 QR 또는 잘못된 QR');
  assert.deepEqual(groupRejected([]), []);
});

test('시간 넣기 — 출근 기록이 없는 사람만, 표 메모에 시도 횟수', () => {
  const g = groupRejected([attempt({ personId: '4' }), attempt({ personId: '4' }), attempt({ personId: '1', memberName: '강민서' })]);
  const rows = [done, none];
  assert.equal(canFillTime(g[0], rows), true, '이수아는 출근 기록 없음');
  assert.equal(canFillTime(g[1], rows), false, '강민서는 출근 있음');
  assert.equal(canFillTime(groupRejected([attempt({ personId: '99', memberName: '없는사람' })])[0], rows), false, '줄을 못 찾으면 안 보임');
  assert.equal(attemptCountFor(none, g), 2);
  assert.equal(attemptCountFor(open, g), 0);
});

// ───── 월별 ─────

const mDay = (p: Partial<NonNullable<MonthMemberLike['days']>[string]>) => ({ in: '08:02', out: '17:40', inMethod: 'QR', outMethod: 'QR', periods: [], workedMinutes: 578, ...p });

test('월별 칸 — 종류와 글자', () => {
  assert.deepEqual(monthCell(mDay({}), PAST, TODAY), { kind: 'normal', top: '08:02', bottom: '17:40', multi: 0 });
  assert.equal(monthCell(mDay({ outMethod: 'MANUAL' }), PAST, TODAY).kind, 'manual');
  assert.deepEqual(monthCell(mDay({ out: null }), PAST, TODAY), { kind: 'missing', top: '08:02', bottom: '퇴근?', multi: 0 });
  assert.deepEqual(monthCell(mDay({ out: null }), TODAY, TODAY), { kind: 'working', top: '08:02', bottom: '근무 중', multi: 0 });
  assert.equal(monthCell(mDay({ out: null }), '2026-12-12', TODAY).bottom, '');
  assert.deepEqual(monthCell({ vacation: '연차' }, PAST, TODAY), { kind: 'vacation', top: '연차', bottom: '', multi: 0 });
  assert.equal(monthCell(undefined, PAST, TODAY).kind, 'empty');
  assert.equal(monthCell({}, PAST, TODAY).kind, 'empty');
  const two = monthCell(mDay({ periods: [{ in: '08:02', out: '10:00' }, { in: '15:00', out: '17:40' }] }), PAST, TODAY);
  assert.equal(two.multi, 2);
  // 구간이 있으면 마지막 구간이 열려 있을 때 퇴근 안 찍음
  assert.equal(monthCell(mDay({ out: '10:00', periods: [{ in: '08:02', out: '10:00' }, { in: '15:00', out: null }] }), PAST, TODAY).kind, 'missing');
  // 반차인데 출근이 있으면 시간을 보인다
  assert.equal(monthCell(mDay({ vacation: '반차' }), PAST, TODAY).kind, 'normal');
});

const members: MonthMemberLike[] = [
  { memberId: 22, personId: '22', name: '권지우', position: '운전원', team: '지원팀', workedDays: 3, workedMinutes: 1000, days: {
    '2026-12-01': mDay({ periods: [{ in: '08:02', out: '10:00', inMethod: 'QR', outMethod: 'QR', minutes: 118 }, { in: '15:00', out: '17:40', inMethod: 'QR', outMethod: 'QR', minutes: 160 }], workedMinutes: 278 }),
    '2026-12-02': mDay({ in: '07:46', out: null, periods: [{ in: '07:46', out: null, inMethod: 'QR' }], workedMinutes: null }),
    '2026-12-03': { vacation: '연차' },
  } },
  { memberId: null, personId: 'admin_3', admin: true, name: '김도형', position: '시설장', teams: ['사무팀', '요양팀'], workedDays: 1, days: {
    '2026-12-01': mDay({ inMethod: 'MANUAL', note: '배터리 꺼짐', workedMinutes: 100 }),
    '2026-12-11': mDay({ out: null }),
  } },
];

test('출근 인원 — 그날 출근 기록 있는 사람 수, 미래 날은 빈칸', () => {
  assert.equal(attendeeCount(members, '2026-12-01', TODAY), 2);
  assert.equal(attendeeCount(members, '2026-12-03', TODAY), 0, '휴가만 있는 날은 출근이 아니다');
  assert.equal(attendeeCount(members, '2026-12-11', TODAY), 1);
  assert.equal(attendeeCount(members, '2026-12-12', TODAY), null);
});

test('사람 한 달 요약 — 퇴근 안 찍은 날·휴가·직접 입력', () => {
  assert.deepEqual(memberSummary(members[0], TODAY), { workedDays: 3, workedMinutes: 1000, missingDays: 1, vacationDays: 1, manualDays: 0 });
  // 서버가 일수·분을 안 주면(옛 서버) 날마다 센다
  const legacy = memberSummary({ name: 'x', days: { '2026-12-01': mDay({}), '2026-12-02': mDay({ workedMinutes: 60 }) } }, TODAY);
  assert.equal(legacy.workedDays, 2);
  assert.equal(legacy.workedMinutes, 638);
  assert.equal(memberSummary(members[1], TODAY).manualDays, 1);
  assert.equal(memberSummary(members[1], TODAY).missingDays, 0, '오늘 근무 중은 퇴근 안 찍음이 아니다');
});

test('사람별 패널 줄 — 기록·휴가 있는 날만, 최근이 위', () => {
  const lines = personDayLines(members[0], '2026-12', TODAY);
  assert.deepEqual(lines.map((l) => l.dayLabel), ['3 (목)', '2 (수)', '1 (화)']);
  assert.equal(lines[0].vacation, '연차');
  assert.equal(lines[1].cell.kind, 'missing');
  assert.equal(lines[2].rangesText, '08:02~10:00 · 15:00~17:40');
  assert.equal(lines[2].total, '4시간 38분');
  const adm = personDayLines(members[1], '2026-12', TODAY);
  assert.equal(adm[0].isToday, true);
  assert.equal(adm[1].note, '배터리 꺼짐');
  assert.equal(adm[1].manual, true);
});

// ───── 엑셀 행 ─────

test('엑셀 파일 이름', () => {
  assert.equal(excelFileName('숲속주간보호센터', '2026-12'), '숲속주간보호센터_출퇴근_2026-12.xlsx');
  assert.equal(excelFileName('숲속주간보호센터', '2026-12', '오지환'), '숲속주간보호센터_오지환_출퇴근_2026-12.xlsx');
  assert.equal(excelFileName('', '2026-12'), '케어브이_출퇴근_2026-12.xlsx');
  assert.equal(excelFileName('a/b:c', '2026-12'), 'abc_출퇴근_2026-12.xlsx');
});

test('엑셀 월별 표 — 머리·칸 글자·칸 종류', () => {
  const mx = buildMonthMatrix('2026-12', members, TODAY);
  assert.equal(mx.header.length, 6 + 31);
  assert.deepEqual(mx.header.slice(0, 7), ['직원', '직책', '팀', '일수', '근무 시간', '근무(분)', '1']);
  const r0 = mx.rows[0];
  assert.deepEqual(r0.cells.slice(0, 6), ['권지우', '운전원', '지원팀', '3', '16시간 40분', '1000']);
  assert.equal(r0.cells[6], '08:02\n17:40');
  assert.equal(r0.cells[7], '07:46\n퇴근?');
  assert.equal(r0.cells[8], '연차');
  assert.equal(r0.cells[9], '');
  assert.deepEqual(r0.kinds.slice(0, 4), ['normal', 'missing', 'vacation', 'empty']);
  const r1 = mx.rows[1];
  assert.equal(r1.cells[1], '시설장', '직책이 있으면 직책');
  assert.equal(r1.cells[2], '사무팀, 요양팀');
  assert.equal(r1.kinds[0], 'manual');
  assert.equal(r1.cells[6 + 10], '08:02\n근무 중');
});

test('엑셀 하루 기록 — 구간마다 한 줄, 휴가만 있는 날도 한 줄', () => {
  const rows = buildDayRecordRows('2026-12', members, TODAY);
  // 권지우 12/1 두 줄 + 12/2 한 줄 + 12/3 휴가 한 줄, 김도형 12/1 · 12/11
  assert.equal(rows.length, 6);
  assert.deepEqual(rows[0], ['12-01 (화)', '권지우', '운전원', '지원팀', '1', '08:02', '센터 QR', '10:00', '센터 QR', '118', '', '']);
  assert.deepEqual(rows[1].slice(4, 10), ['2', '15:00', '센터 QR', '17:40', '센터 QR', '160']);
  assert.equal(rows[2][10], '퇴근 안 찍음');
  assert.equal(rows[2][7], '');
  assert.deepEqual(rows[3], ['12-03 (목)', '권지우', '운전원', '지원팀', '', '', '', '', '', '', '연차', '']);
  assert.equal(rows[4][6], '직접 입력');
  assert.equal(rows[4][10], '직접 입력');
  assert.equal(rows[4][11], '배터리 꺼짐');
  assert.equal(rows[4][9], '100', '구간이 없는 옛 서버는 하루 합계 분');
  assert.equal(rows[5][10], '', '오늘 근무 중은 표시 없음');
  const home = buildDayRecordRows('2026-12', [{ name: 'a', days: { '2026-12-02': { periods: [{ in: '09:00', out: '18:00', inMethod: 'HOME', outMethod: 'HOME', inElderName: '김순자', outPlace: '박말순 어르신 댁' }] } } }], TODAY)[0];
  assert.equal(home[6], '김순자 어르신 댁');
  assert.equal(home[8], '박말순 어르신 댁');
  assert.equal(home[9], '540', '분이 없으면 출근~퇴근으로 계산');
});

test('엑셀 사람별 합계', () => {
  assert.deepEqual(buildPersonTotalRows(members, TODAY), [
    ['권지우', '운전원', '지원팀', '3', '1000', '16시간 40분', '1', '1', '0'],
    ['김도형', '시설장', '사무팀, 요양팀', '1', '678', '11시간 18분', '0', '0', '1'],
  ]);
});

test('엑셀 워크북 — 시트 3개, 머리 줄 고정, 채움색, 숫자 칸', async () => {
  const wb = buildAttendanceWorkbook(ExcelJS, '2026-12', members, TODAY);
  assert.deepEqual(wb.worksheets.map((s) => s.name), ['월별 표', '하루 기록', '사람별 합계']);
  const s1 = wb.getWorksheet('월별 표')!;
  assert.equal(s1.views[0].state, 'frozen');
  assert.equal(s1.getCell('G2').value, '08:02\n17:40');
  assert.equal(s1.getCell('H2').fill?.type, 'pattern');
  assert.equal((s1.getCell('H2').fill as { fgColor?: { argb?: string } }).fgColor?.argb, 'FFFFE0CC', '퇴근 안 찍음 주황');
  assert.equal((s1.getCell('I2').fill as { fgColor?: { argb?: string } }).fgColor?.argb, 'FFE6F0FF', '휴가 파랑');
  assert.equal((s1.getCell('G3').fill as { fgColor?: { argb?: string } }).fgColor?.argb, 'FFFFF3C4', '직접 입력 노랑');
  assert.equal(s1.getCell('F2').value, 1000);
  const buf = await wb.xlsx.writeBuffer();
  assert.ok(buf.byteLength > 1000);
  const back = new ExcelJS.Workbook();
  await back.xlsx.load(buf);
  assert.equal(back.getWorksheet('하루 기록')!.rowCount, 7);
});

test('지난 날은 마지막이 아니어도 퇴근 없는 구간이 있으면 퇴근 안 찍음', () => {
  const periods = [{ in: '08:00', out: null }, { in: '16:00', out: '18:00' }];
  assert.equal(isMissingCheckout(PAST, TODAY, periods, '08:00', '18:00'), true);
  assert.equal(isMissingCheckout(TODAY, TODAY, periods, '08:00', '18:00'), false, '오늘은 아니다');
  assert.equal(monthCell({ in: '08:00', out: '18:00', periods }, PAST, TODAY).kind, 'missing');
  const rows = buildDayRecordRows('2026-12', [{ name: 'a', days: { '2026-12-02': { periods } } }], TODAY);
  assert.equal(rows[0][10], '퇴근 안 찍음');
  assert.equal(rows[1][10], '');
});

test('출근 없이 퇴근만 있는 행은 퇴근으로, 분이 없으면 구간에서 계산', () => {
  assert.equal(dayStateOf(PAST, TODAY, { name: 'x', checkOutTime: '18:00' }), 'done');
  assert.equal(dayMinutes({ periods: [{ in: '08:00', out: '10:00' }, { in: '15:00', out: '16:30' }] }), 210);
  assert.equal(dayMinutes({ in: '08:00', out: null }), null);
  const s = memberSummary({ name: 'x', days: { '2026-12-01': { in: '08:00', out: '09:00' }, '2026-12-02': null as never } }, TODAY);
  assert.equal(s.workedMinutes, 60);
});

test('시도 횟수 — rows에 personId가 없어도 이름으로 맞춘다', () => {
  const g = groupRejected([attempt({ personId: '4' })]);
  assert.equal(attemptCountFor({ name: '이수아' }, g), 1);
  assert.equal(attemptCountFor({ name: '이수아', personId: '9' }, g), 0);
});

test('정렬 고르기 — 이름순·출근 시각순·휴무자 먼저, 모르는 값은 기본', () => {
  const mk = (name: string, checkInTime: string | null, vacation?: string) => ({ name, checkInTime, checkOutTime: null, vacation: vacation ?? null });
  const rows = [mk('최하나', '09:10'), mk('가나다', null, '연차'), mk('박둘', '08:30'), mk('이셋', null)];
  assert.deepEqual(sortRows(TODAY, TODAY, rows, 'name').map((r) => r.name), ['가나다', '박둘', '이셋', '최하나']);
  assert.deepEqual(sortRows(TODAY, TODAY, rows, 'time').map((r) => r.name), ['박둘', '최하나', '가나다', '이셋'], '출근 없는 사람은 맨 아래, 그 안은 이름순');
  assert.deepEqual(sortRows(TODAY, TODAY, rows, 'vacation').map((r) => r.name), ['가나다', '최하나', '박둘', '이셋'], '휴무자만 위로, 나머지는 서버 순서');
  assert.equal(parseDaySort('name'), 'name');
  assert.equal(parseDaySort('time'), 'time');
  assert.equal(parseDaySort('엉뚱'), 'vacation');
  assert.equal(parseDaySort(null), 'vacation');
});
