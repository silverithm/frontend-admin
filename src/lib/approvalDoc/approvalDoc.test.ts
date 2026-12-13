import assert from 'node:assert/strict';
import { test } from 'node:test';
import { computeSums, firstMissingRequired, formatNumberDisplay, parseNumber } from './docCalc.ts';
import { diffBlocks, diffText } from './docDiff.ts';
import { filterStyle, isAllowedImageSrc } from './docStyle.ts';
import { pageRule, scaleColumnWidths } from './docPrintRules.ts';
import { pickBreak, planSlices } from './docPdfSlices.ts';
import { buildDocFormData, docClassFor, isDocFormData, parseDocSchema, serializeDocSchema } from './docModel.ts';
import { backupKey, clearAllBackups, clearBackup, loadBackup, saveBackup } from './docBackup.ts';
import { DOC_PRESETS } from './docPresets.ts';

// ── 채울 칸 계산 ──
test('숫자 읽기: 콤마·원·공백을 걷어낸다', () => {
  assert.equal(parseNumber('1,234'), 1234);
  assert.equal(parseNumber(' 5,000원 '), 5000);
  assert.equal(parseNumber(''), null);
  assert.equal(parseNumber('가나다'), null);
  assert.equal(formatNumberDisplay('1234567'), '1,234,567');
});

test('합계 칸은 같은 묶음의 숫자 칸만 더한다', () => {
  const fields = [
    { key: 'a', type: 'number', value: '1,000', group: 'amount' },
    { key: 'b', type: 'number', value: '2500', group: 'amount' },
    { key: 'c', type: 'number', value: '999', group: 'other' },
    { key: 'sum', type: 'number', value: '', calc: 'sum:amount' },
  ];
  assert.deepEqual(computeSums(fields), { sum: '3500' });
});

test('합계: 더할 값이 없으면 비우고, 이미 맞으면 바꾸지 않는다', () => {
  assert.deepEqual(computeSums([{ key: 's', type: 'number', value: '10', calc: 'sum:x' }]), { s: '' });
  assert.deepEqual(computeSums([
    { key: 'a', type: 'number', value: '4', group: 'x' },
    { key: 's', type: 'number', value: '4', calc: 'sum:x' },
  ]), {});
});

test('필수 칸 검사: 비었거나 체크 안 된 첫 칸을 알려 준다', () => {
  const base = { key: 'k', label: '사유', required: true, type: 'text', value: '' };
  assert.deepEqual(firstMissingRequired([base]), { key: 'k', label: '사유' });
  assert.equal(firstMissingRequired([{ ...base, value: '있음' }]), null);
  assert.equal(firstMissingRequired([{ ...base, required: false }]), null);
  assert.ok(firstMissingRequired([{ ...base, type: 'checkbox', value: 'false' }]));
  assert.equal(firstMissingRequired([{ ...base, type: 'checkbox', value: 'true' }]), null);
});

// ── 차수 비교 ──
test('글 비교: 바뀐 곳만 추가·삭제로 나온다', () => {
  const parts = diffText('휴가 3일 신청', '휴가 5일 신청');
  assert.ok(parts.some((p) => p.kind === 'del' && p.text.includes('3일')));
  assert.ok(parts.some((p) => p.kind === 'add' && p.text.includes('5일')));
  assert.equal(parts.filter((p) => p.kind === 'same').map((p) => p.text).join('').includes('신청'), true);
  assert.deepEqual(diffText('같음', '같음'), [{ kind: 'same', text: '같음' }]);
});

test('문단 비교: 붙은 삭제+추가는 고친 문단으로 묶는다', () => {
  const out = diffBlocks(['가', '나', '다'], ['가', '나 수정', '다', '라']);
  assert.equal(out[0].kind, 'same');
  assert.equal(out[1].kind, 'changed');
  assert.equal(out[out.length - 1].kind, 'add');
});

// ── 스타일 소독 ──
test('style: 허용 속성만 남기고 위험한 값은 버린다', () => {
  assert.equal(filterStyle('color:#a50c25;font-size:14px'), 'color:#a50c25;font-size:14px');
  assert.equal(filterStyle('background:url(http://x/y.png)'), '');
  assert.equal(filterStyle('position:fixed;color:red'), 'color:red');
  assert.equal(filterStyle('width:expression(alert(1))'), '');
  assert.equal(filterStyle('margin-left:-20px'), '');
});

test('그림 주소: png·jpeg·webp data URI 만 통과', () => {
  assert.equal(isAllowedImageSrc('data:image/png;base64,iVBORw0KGgo='), true);
  assert.equal(isAllowedImageSrc('data:image/svg+xml;base64,PHN2Zz4='), false);
  assert.equal(isAllowedImageSrc('https://evil.example/x.png'), false);
  assert.equal(isAllowedImageSrc('javascript:alert(1)'), false);
});

// ── 인쇄 규칙 ──
test('넓은 표는 비율로 바꾸고, 쪽에 들어가면 그대로 둔다', () => {
  assert.equal(scaleColumnWidths([300, 300]), null);
  const scaled = scaleColumnWidths([400, 400, 400])!;
  assert.equal(scaled.length, 3);
  assert.equal(scaled[0], '33.33%');
  const withUnknown = scaleColumnWidths([800, 0])!;
  assert.equal(withUnknown.length, 2);
});

test('@page 는 방향을 따른다', () => {
  assert.match(pageRule('landscape'), /A4 landscape/);
  assert.doesNotMatch(pageRule('portrait'), /landscape/);
});

// ── PDF 줄 경계 자르기 ──
test('줄 한가운데를 가르지 않고 그 줄 위에서 자른다', () => {
  const rows = [{ top: 0, bottom: 100 }, { top: 100, bottom: 200 }, { top: 200, bottom: 300 }];
  // 쪽 높이 250 → 200~300 줄이 걸치므로 200 에서 자른다
  assert.equal(pickBreak(0, 250, rows, 250), 200);
  // 걸치는 줄이 없으면 그대로
  assert.equal(pickBreak(0, 200, rows, 200), 200);
});

test('너무 짧은 쪽이 되면 그냥 자른다', () => {
  const rows = [{ top: 10, bottom: 240 }];
  assert.equal(pickBreak(0, 100, rows, 1000), 100);
});

test('쪽 계획: 이어진 쪽에는 표 머리줄을 다시 그린다', () => {
  const rows = [
    { top: 0, bottom: 50 },
    ...Array.from({ length: 10 }, (_, i) => ({ top: 50 + i * 100, bottom: 150 + i * 100 })),
  ];
  const slices = planSlices(1050, 400, rows, [{ top: 0, bottom: 1050, header: { top: 0, bottom: 50 } }]);
  assert.ok(slices.length >= 3);
  assert.equal(slices[0].header, null);
  assert.ok(slices.slice(1).every((s) => s.header !== null));
  // 빠짐없이 이어진다
  for (let i = 1; i < slices.length; i++) assert.equal(slices[i].from, slices[i - 1].to);
  assert.equal(slices[slices.length - 1].to, 1050);
  // 어떤 줄도 쪽 경계에서 갈리지 않는다
  for (const s of slices.slice(0, -1)) assert.equal(rows.some((r) => r.top < s.to && r.bottom > s.to), false);
});

// ── 저장 형식 ──
test('양식·기안 저장 형식을 풀고 만든다', () => {
  const raw = serializeDocSchema({ docHtml: '<p>a</p>', orientation: 'landscape', protectHeaders: false });
  assert.deepEqual(parseDocSchema(raw), { kind: 'doc', v: 1, docHtml: '<p>a</p>', orientation: 'landscape', protectHeaders: false });
  assert.equal(parseDocSchema('{"fields":[]}'), null);
  assert.equal(parseDocSchema('깨진 글'), null);
  assert.equal(parseDocSchema(null), null);
  const data = buildDocFormData('<p>x</p>');
  assert.deepEqual(data, { __v: 1, __doc: '<p>x</p>' });
  assert.deepEqual(buildDocFormData('<p>x</p>', 'landscape'), { __v: 1, __doc: '<p>x</p>', __o: 'landscape' });
  assert.equal(isDocFormData(data), true);
  assert.equal(isDocFormData({ a: 1 }), false);
  assert.equal(docClassFor(1), 'carev-doc v1');
  assert.equal(docClassFor(undefined), 'carev-doc v1');
});

test('예시 양식 6종: 이름이 겹치지 않고 본문이 있다', () => {
  assert.equal(DOC_PRESETS.length, 6);
  assert.equal(new Set(DOC_PRESETS.map((p) => p.id)).size, 6);
  for (const p of DOC_PRESETS) assert.ok(p.html.includes('<table') || p.html.includes('<h3'), p.name);
  // 지출결의서 합계 칸은 같은 묶음 이름을 가리킨다
  const expense = DOC_PRESETS.find((p) => p.id === 'expense')!;
  assert.match(expense.html, /data-calc="sum:amount"/);
  assert.match(expense.html, /data-sum-group="amount"/);
  // 회의록은 연동 키 다섯 개를 모두 쓴다
  const minutes = DOC_PRESETS.find((p) => p.id === 'minutes')!;
  for (const k of ['meeting_name', 'meeting_datetime', 'meeting_place', 'meeting_attendees', 'meeting_content']) {
    assert.ok(minutes.html.includes(`data-field-key="${k}"`), k);
  }
});

// ── 브라우저 백업 ──
test('백업: 저장·불러오기·7일 만료·지우기', () => {
  const mem = new Map<string, string>();
  (globalThis as any).window = {
    localStorage: {
      get length() { return mem.size; },
      key: (i: number) => Array.from(mem.keys())[i] ?? null,
      getItem: (k: string) => mem.get(k) ?? null,
      setItem: (k: string, v: string) => { mem.set(k, v); },
      removeItem: (k: string) => { mem.delete(k); },
    },
  };
  const key = backupKey('1', '7', 'req:55');
  assert.equal(key, 'carev-doc:1:7:req:55');
  saveBackup(key, '<p>쓰던 글</p>', 1_000);
  assert.equal(loadBackup(key, 2_000)?.html, '<p>쓰던 글</p>');
  assert.equal(loadBackup(key, 1_000 + 8 * 24 * 3600 * 1000), null);
  assert.equal(mem.has(key), false); // 만료된 건 지워진다
  saveBackup(key, 'a'); saveBackup('다른 키', 'b');
  clearBackup(key);
  assert.equal(loadBackup(key), null);
  saveBackup(key, 'a');
  clearAllBackups();
  assert.equal(mem.has(key), false);
  assert.equal(mem.has('다른 키'), true); // 문서 백업이 아닌 건 건드리지 않는다
  delete (globalThis as any).window;
});

test('예시 양식 표는 모든 줄의 칸 수가 같다 (칸이 삐져나오지 않는다)', () => {
  for (const p of DOC_PRESETS) {
    const tables = p.html.match(/<table[\s\S]*?<\/table>/g) ?? [];
    for (const t of tables) {
      const widths = (t.match(/<tr>[\s\S]*?<\/tr>/g) ?? []).map((row) =>
        (row.match(/<(?:td|th)\b[^>]*>/g) ?? []).reduce((sum, cell) => sum + Number(/colspan="(\d+)"/.exec(cell)?.[1] ?? 1), 0),
      );
      assert.equal(new Set(widths).size, 1, `${p.name}: ${widths.join(',')}`);
    }
  }
});
