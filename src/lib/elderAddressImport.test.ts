import test from 'node:test';
import assert from 'node:assert/strict';
import {
  findImportColumns, readImportRows, parseCsv, decodeCsv, fileKind, importResultView, importSummaryText,
  importSavedText, MAX_IMPORT_ROWS, chunkRows, mergeImportResults, applySaved,
} from './elderAddressImport.ts';

test('우리 양식 — 어르신 이름 | 주소', () => {
  const grid = [
    ['어르신 이름', '주소'],
    ['김순자', '경남 진주시 진주대로 1000'],
    ['', ''],
    ['박말순', '  경남   진주시 동진로 1 '],
    ['이영자', ''],
  ];
  const r = readImportRows(grid);
  assert.equal(r.ok, true);
  if (!r.ok) return;
  assert.deepEqual(r.columns, { headerRow: 0, nameCol: 0, addressCol: 1 });
  assert.deepEqual(r.rows, [
    { row: 2, name: '김순자', address: '경남 진주시 진주대로 1000' },
    { row: 4, name: '박말순', address: '경남 진주시 동진로 1' },
    { row: 5, name: '이영자', address: '' },
  ]);
});

test('케어포식 수급자 목록 — 제목 줄 아래 머리줄, 보호자 열·번호 열은 고르지 않는다, 도로명 우선', () => {
  const grid = [
    ['수급자 현황', '', '', '', '', ''],
    ['', '', '', '', '', ''],
    ['순번', '수급자번호', '수급자명', '보호자성명', '지번주소', '도로명주소', '보호자 주소'],
    ['1', 'L123', '김순자', '김아들', '진주시 주약동 1', '경남 진주시 진주대로 1000', '서울시 어딘가'],
  ];
  const cols = findImportColumns(grid);
  assert.deepEqual(cols, { headerRow: 2, nameCol: 2, addressCol: 5 });
  const r = readImportRows(grid);
  assert.equal(r.ok, true);
  if (r.ok) assert.deepEqual(r.rows, [{ row: 4, name: '김순자', address: '경남 진주시 진주대로 1000' }]);
});

test('머리줄 별칭 — 성명·주소(우편번호 포함)·이름*', () => {
  assert.deepEqual(findImportColumns([['성명', '주소(우편번호 포함)']]), { headerRow: 0, nameCol: 0, addressCol: 1 });
  assert.deepEqual(findImportColumns([['주소', '이름*']]), { headerRow: 0, nameCol: 1, addressCol: 0 });
  assert.deepEqual(findImportColumns([['어르신', '자택 주소']]), { headerRow: 0, nameCol: 0, addressCol: 1 });
});

test('열을 못 찾거나 줄이 없거나 너무 많으면 안내 문구', () => {
  const none = readImportRows([['순번', '메모'], ['1', '가']]);
  assert.equal(none.ok, false);
  if (!none.ok) assert.match(none.error, /이름·주소 열을 찾지 못했어요/);
  const noAddress = readImportRows([['이름', '보호자 주소'], ['김순자', '서울']]);
  assert.equal(noAddress.ok, false);
  const empty = readImportRows([['이름', '주소'], ['', '']]);
  assert.equal(empty.ok, false);
  if (!empty.ok) assert.match(empty.error, /올릴 줄이 없어요/);
  const many = [['이름', '주소'], ...Array.from({ length: MAX_IMPORT_ROWS + 1 }, (_, i) => [`어르신${i}`, '진주시'])];
  const over = readImportRows(many);
  assert.equal(over.ok, false);
  if (!over.ok) assert.match(over.error, /500줄까지/);
});

test('CSV — 따옴표 안 쉼표·줄바꿈·"" 와 BOM', () => {
  const grid = parseCsv('﻿이름,주소\r\n김순자,"경남 진주시 진주대로 1000, 101동"\n"박""말순",진주시\n');
  assert.deepEqual(grid, [
    ['이름', '주소'],
    ['김순자', '경남 진주시 진주대로 1000, 101동'],
    ['박"말순', '진주시'],
  ]);
  assert.deepEqual(parseCsv('이름,주소\n"줄\n바꿈",가'), [['이름', '주소'], ['줄\n바꿈', '가']]);
});

test('CSV 글자 — UTF-8이 아니면 EUC-KR로 읽는다', () => {
  const utf8 = new TextEncoder().encode('이름,주소');
  assert.equal(decodeCsv(utf8), '이름,주소');
  // "이름" EUC-KR 바이트
  const euckr = new Uint8Array([0xc0, 0xcc, 0xb8, 0xa7]);
  assert.equal(decodeCsv(euckr), '이름');
});

test('파일 종류', () => {
  assert.equal(fileKind('명단.xlsx'), 'xlsx');
  assert.equal(fileKind('명단.CSV'), 'csv');
  assert.equal(fileKind('옛날.xls'), 'xls');
  assert.equal(fileKind('사진.png'), 'other');
});

test('결과 배지·문구', () => {
  assert.deepEqual(importResultView({ result: 'OK', label: '경남 진주시 진주대로 1000' }), {
    badge: '저장 가능', variant: 'teal', message: '경남 진주시 진주대로 1000',
  });
  assert.equal(importResultView({ result: 'OK', label: '가', replaced: true }).badge, '위치 바꿈');
  assert.match(importResultView({ result: 'OK', label: '가', replaced: true }).message, /있던 위치를 바꿔요/);
  assert.deepEqual(importResultView({ result: 'OK', label: '가', saved: true }), { badge: '저장함', variant: 'green', message: '가' });
  assert.equal(importResultView({ result: 'ALREADY' }).badge, '건너뜀');
  assert.equal(importResultView({ result: 'DUPLICATE_ROW' }).variant, 'neutral');
  assert.match(importResultView({ result: 'DUPLICATE_NAME', sameName: 2 }).message, /같은 이름이 2분/);
  assert.equal(importResultView({ result: 'NO_ELDER' }).variant, 'red');
  assert.match(importResultView({ result: 'NOT_FOUND' }).message, /위치를 찾지 못했어요/);
  assert.match(importResultView({ result: 'NO_ADDRESS' }).message, /비어 있어요/);
  assert.match(importResultView({ result: 'AT_CENTER' }).message, /센터 주소/);
  assert.equal(importResultView({ result: '???' }).badge, '확인 필요');
});

test('합계·저장 알림 문구', () => {
  assert.equal(importSummaryText({ ok: 76, skipped: 2, failed: 4 }), '저장할 수 있는 분 76 · 건너뜀 2 · 확인 필요 4');
  assert.equal(importSummaryText({ ok: 3, skipped: 0, failed: 0 }), '저장할 수 있는 분 3');
  assert.equal(importSavedText({ saved: 76, failed: 4, skipped: 2 }), '어르신 76분의 댁 위치를 저장했어요 · 4줄은 확인이 필요해요');
  assert.equal(importSavedText({ saved: 0, failed: 1, skipped: 0 }), '저장한 위치가 없어요');
});

test('나눠 보내기 — 50줄씩', () => {
  const rows = Array.from({ length: 120 }, (_, i) => i);
  assert.deepEqual(chunkRows(rows).map((c) => c.length), [50, 50, 20]);
  assert.deepEqual(chunkRows([]), []);
});

test('나눠 받은 결과 합치기 — 줄 차례, 묶음을 넘어 겹친 어르신은 위 줄과 같음으로', () => {
  const a = { rows: [
    { row: 2, result: 'OK', elderlyId: 1, saved: false },
    { row: 3, result: 'NO_ELDER', elderlyId: null, saved: false },
  ] };
  const b = { rows: [
    { row: 5, result: 'ALREADY', elderlyId: 2, saved: false },
    { row: 4, result: 'OK', elderlyId: 1, saved: false },
  ] };
  const m = mergeImportResults([b, a]);
  assert.deepEqual(m.rows.map((r) => [r.row, r.result]), [[2, 'OK'], [3, 'NO_ELDER'], [4, 'DUPLICATE_ROW'], [5, 'ALREADY']]);
  assert.deepEqual({ ok: m.ok, skipped: m.skipped, failed: m.failed, saved: m.saved }, { ok: 1, skipped: 2, failed: 1, saved: 0 });
});

test('저장 뒤 — 저장한 줄만 바꿔 끼우고 다시 센다', () => {
  const preview = [
    { row: 2, result: 'OK', elderlyId: 1, saved: false },
    { row: 3, result: 'NOT_FOUND', elderlyId: 3, saved: false },
  ];
  const r = applySaved(preview, [{ row: 2, result: 'OK', elderlyId: 1, saved: true }]);
  assert.equal(r.rows[0].saved, true);
  assert.equal(r.saved, 1);
  assert.equal(r.failed, 1);
});
