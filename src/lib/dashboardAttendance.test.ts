import { test } from 'node:test';
import assert from 'node:assert/strict';
import { summarizeDailyAttendance, attendanceHeadline, attendanceRowId } from './dashboardAttendance.ts';

const rows = [
  { memberId: 1, name: '한소연', checkInTime: '08:52', checkOutTime: null },
  { memberId: 2, name: '김민지', checkInTime: '08:31', checkOutTime: '17:02' },
  { memberId: 3, name: '정다은', checkInTime: null, vacation: '연차' },
  { memberId: 4, name: '최유진', checkInTime: null },
  { memberId: 5, name: '강태윤', checkInTime: null },
];

test('출근한 사람은 출근 시각 순, 아직은 이름 순 — 휴무자는 아직에 넣지 않는다', () => {
  const s = summarizeDailyAttendance(rows, { siteConfigured: true });
  assert.equal(s.mode, 'qr');
  assert.deepEqual(s.checkedIn.map((r) => r.name), ['김민지', '한소연']);
  assert.deepEqual(s.notYet.map((r) => r.name), ['강태윤', '최유진']);
  assert.equal(s.onVacationCount, 1);
  assert.equal(s.checkedOutCount, 1);
  assert.equal(attendanceHeadline(s), '출근 2명 · 아직 2명 · 퇴근 1명');
});

test('위치를 안 정했고 오늘 찍은 사람도 없으면 숫자 요약으로 돌아간다', () => {
  const none = rows.map((r) => ({ ...r, checkInTime: null, checkOutTime: null }));
  assert.equal(summarizeDailyAttendance(none, { siteConfigured: false }).mode, 'summary');
  // 위치를 정했으면 0명이어도 QR 현황을 보여 준다(아직 안 찍은 사람이 누구인지가 중요하다)
  assert.equal(summarizeDailyAttendance(none, { siteConfigured: true }).mode, 'qr');
  // 위치를 아직 안 정했어도 누가 찍었으면(직접 입력 등) QR 현황
  assert.equal(summarizeDailyAttendance(rows, { siteConfigured: false }).mode, 'qr');
});

test('0인 항목은 머리줄에서 뺀다', () => {
  const s = summarizeDailyAttendance([{ memberId: 1, name: '가', checkInTime: '09:00' }], { siteConfigured: true });
  assert.equal(attendanceHeadline(s), '출근 1명');
});

test('관리자 줄(memberId 없음)도 출근·아직에 들어가고 줄 키는 personId', () => {
  const withAdmin = [
    { memberId: null, personId: 'admin_3', admin: true, name: '김원장', checkInTime: '07:58' },
    { memberId: 1, personId: '1', name: '한소연', checkInTime: null },
  ];
  const s = summarizeDailyAttendance(withAdmin, { siteConfigured: true });
  assert.deepEqual(s.checkedIn.map(attendanceRowId), ['admin_3']);
  assert.deepEqual(s.notYet.map(attendanceRowId), ['1']);
  // 서버가 아직 personId를 안 주는 때(옛 서버)
  assert.equal(attendanceRowId({ memberId: 7, name: '누구' }), '7');
  assert.equal(attendanceRowId({ memberId: null, name: '김원장' }), '김원장');
});
