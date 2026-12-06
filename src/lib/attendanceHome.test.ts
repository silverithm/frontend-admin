import test from 'node:test';
import assert from 'node:assert/strict';
import {
  homeSourceLabel, homeSourceVariant, hasHomeLocation, homeCountText, filterHomes, geocodeResultText,
  elderNameFromPlace, attendanceWhereText, rejectedWhereText, attendanceRowKey, recordWho,
  filterStaffCandidates, toggleStaff, rejectedBadgeLabel, homeSettingsWarning, sameSettings, HOME_RADIUS_OPTIONS,
} from './attendanceHome.ts';
import { distanceVerdict, methodLabel, scanResultLabel } from './attendanceDisplay.ts';

test('위치를 정한 방법 배지 문구', () => {
  assert.equal(homeSourceLabel('ADDRESS'), '주소로 찾음');
  assert.equal(homeSourceLabel('MAP'), '지도에서 정함');
  assert.equal(homeSourceLabel('DRIVER'), '송영 담당이 등록');
  assert.equal(homeSourceLabel(null, false), '위치 없음');
  assert.equal(homeSourceLabel('ADDRESS', false), '위치 없음');
  assert.equal(homeSourceVariant(null, false), 'neutral');
  assert.equal(homeSourceVariant('DRIVER'), 'purple');
});

test('위치 유무·개수 문구', () => {
  assert.equal(hasHomeLocation({ latitude: 35.1, longitude: 128.1 }), true);
  assert.equal(hasHomeLocation({ latitude: null, longitude: 128.1 }), false);
  assert.equal(hasHomeLocation({}), false);
  assert.equal(homeCountText(82, 3), '82명 중 3명 위치 있음');
});

test('어르신 목록 거르기 — 이름·주소·위치 유무, 차례는 그대로', () => {
  const rows = [
    { name: '박말순', address: '진주시 동진로 1', latitude: null, longitude: null },
    { name: '김순자', address: '진주시 칠암동 2', latitude: 35.1, longitude: 128.1 },
    { name: '이영희', address: null, latitude: null, longitude: null },
  ];
  assert.deepEqual(filterHomes(rows, '', 'ALL').map((r) => r.name), ['박말순', '김순자', '이영희']);
  assert.deepEqual(filterHomes(rows, '', 'NONE').map((r) => r.name), ['박말순', '이영희']);
  assert.deepEqual(filterHomes(rows, '', 'HAS').map((r) => r.name), ['김순자']);
  assert.deepEqual(filterHomes(rows, ' 칠암 ', 'ALL').map((r) => r.name), ['김순자']);
  assert.deepEqual(filterHomes(rows, '영', 'NONE').map((r) => r.name), ['이영희']);
});

test('주소로 한꺼번에 찾기 결과 문구', () => {
  assert.equal(geocodeResultText({ found: 10, failed: 2, skipped: 70 }), '10명의 위치를 찾았어요 · 2명은 못 찾았어요');
  assert.equal(geocodeResultText({ found: 3, failed: 0, skipped: 79 }), '3명의 위치를 찾았어요');
  assert.equal(geocodeResultText({ found: 0, failed: 0, skipped: 82 }), '새로 찾을 주소가 없어요');
});

test('장소 이름에서 어르신 이름만', () => {
  assert.equal(elderNameFromPlace('김순자 어르신 댁'), '김순자');
  assert.equal(elderNameFromPlace('김순자 댁'), '김순자');
  assert.equal(elderNameFromPlace('김순자'), '김순자');
  assert.equal(elderNameFromPlace(null), '');
});

test('오늘 현황 칸 — QR은 지금처럼, 어르신 댁은 이름·거리', () => {
  assert.equal(attendanceWhereText('QR', 42, null, 100, distanceVerdict), 'QR · 42m (반경 100m 안)');
  assert.equal(attendanceWhereText('QR', null, null, 100, distanceVerdict), null);
  assert.equal(attendanceWhereText('HOME', 40, '김순자 어르신 댁', 150, distanceVerdict), '어르신 댁 · 김순자 40m');
  assert.equal(attendanceWhereText('HOME', null, '김순자 어르신 댁', 150, distanceVerdict), '어르신 댁 · 김순자');
  assert.equal(attendanceWhereText('HOME', 40, null, 150, distanceVerdict), '어르신 댁 · 40m');
  assert.equal(attendanceWhereText('MANUAL', null, null, 100, distanceVerdict), null);
  assert.equal(methodLabel('HOME'), '어르신 댁');
});

test('elderName이 있으면 그것을 쓰고, 없을 때만 장소 문장에서 자른다', () => {
  assert.equal(attendanceWhereText('HOME', 40, '김순자 어르신 댁', 150, distanceVerdict, '김순자'), '어르신 댁 · 김순자 40m');
  assert.equal(attendanceWhereText('HOME', 40, '이름 이상한 댁', 150, distanceVerdict, '박말순'), '어르신 댁 · 박말순 40m');
  assert.equal(rejectedWhereText('HOME', null, 320, '김순자'), '어르신 댁 · 김순자 댁에서 320m');
});

test('한꺼번에 찾기 — 남은 인원 안내', () => {
  assert.equal(geocodeResultText({ found: 100, failed: 0, skipped: 0, remaining: 12 }), '100명의 위치를 찾았어요 · 남은 12명은 한 번 더 눌러 주세요');
});

test('거절 줄', () => {
  assert.equal(rejectedWhereText('HOME', '김순자 어르신 댁', 320), '어르신 댁 · 김순자 댁에서 320m');
  assert.equal(rejectedWhereText('HOME', null, 320), '어르신 댁 · 가장 가까운 댁에서 320m');
  assert.equal(rejectedWhereText('QR', null, 320), '320m 떨어짐');
  assert.equal(rejectedWhereText(undefined, null, 1500), '1.5km 떨어짐');
  assert.equal(rejectedWhereText('QR', null, null), null);
});

test('줄 키·시간 고치기 대상 — 관리자는 personId, 옛 서버(personId 없음)는 memberId', () => {
  assert.equal(attendanceRowKey({ personId: 'admin_3', memberId: null, name: '김원장' }), 'admin_3');
  assert.equal(attendanceRowKey({ memberId: 12, name: '이영희' }), '12');
  assert.equal(attendanceRowKey({ name: '누구' }), '누구');
  assert.deepEqual(recordWho({ personId: 'admin_3', memberId: null, admin: true }), { personId: 'admin_3' });
  assert.deepEqual(recordWho({ personId: '12', memberId: 12 }), { memberId: 12 });
  assert.deepEqual(recordWho({ memberId: 12 }), { memberId: 12 });
  assert.equal(recordWho({}), null);
});

test('송영 담당 고르기', () => {
  const people = [
    { personId: 'admin_3', name: '김원장', position: '시설장', admin: true },
    { personId: '12', name: '이영희', position: '요양보호사' },
  ];
  assert.equal(filterStaffCandidates(people, '').length, 2);
  assert.deepEqual(filterStaffCandidates(people, '요양').map((p) => p.personId), ['12']);
  assert.deepEqual(filterStaffCandidates(people, '김').map((p) => p.personId), ['admin_3']);
  assert.deepEqual(toggleStaff(['12'], 'admin_3'), ['12', 'admin_3']);
  assert.deepEqual(toggleStaff(['12', 'admin_3'], '12'), ['admin_3']);
});

test('설정 경고·변경 비교·반경 선택지', () => {
  assert.equal(homeSettingsWarning({ homeCheckOn: true, staff: [] }), '송영 담당을 한 명 이상 골라야 앱에서 쓸 수 있어요');
  assert.equal(homeSettingsWarning({ homeCheckOn: true, staff: ['12'] }), null);
  assert.equal(homeSettingsWarning({ homeCheckOn: false, staff: [] }), null);
  const a = { homeCheckOn: true, homeRadiusM: 150, homeRegisterOn: true, staff: ['12', 'admin_3'] };
  assert.equal(sameSettings(a, { ...a, staff: ['admin_3', '12'] }), true);
  assert.equal(sameSettings(a, { ...a, homeRadiusM: 200 }), false);
  assert.equal(sameSettings(a, { ...a, staff: ['12'] }), false);
  assert.deepEqual([...HOME_RADIUS_OPTIONS], [100, 150, 200, 300]);
});

test('거절 배지 — 어르신 댁만 새 문구, 나머지는 기존 문구', () => {
  assert.equal(rejectedBadgeLabel('HOME', 'OUT_OF_RANGE', scanResultLabel), '어르신 댁에서 멂');
  assert.equal(rejectedBadgeLabel('QR', 'OUT_OF_RANGE', scanResultLabel), '장소 밖에서 시도');
  assert.equal(rejectedBadgeLabel('HOME', 'LOW_ACCURACY', scanResultLabel), '위치가 부정확');
  assert.equal(rejectedBadgeLabel(undefined, 'BAD_QR', scanResultLabel), '옛 QR 또는 잘못된 QR');
});
