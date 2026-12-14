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

// ── 폼 → 문서 변환 ──
import { docHtmlToFormValues, formToDocHtml, hasFileField, readFilledFields } from './formToDoc.ts';
const SCHEMA: any = {
  version: 1,
  fields: [
    { id: 'sec', type: 'section', label: '기본 사항', required: false },
    { id: 'name', type: 'text', label: '담당자', required: true, width: 'half' },
    { id: 'kind', type: 'select', label: '구분', required: false, width: 'half', options: [{ label: '일반', value: 'n' }, { label: '특별', value: 's' }] },
    { id: 'term', type: 'dateRange', label: '기간', required: true },
    { id: 'tags', type: 'checkbox', label: '표시', required: false, options: [{ label: '긴급', value: 'u' }, { label: '비공개', value: 'p' }] },
    { id: 'amt', type: 'number', label: '금액', required: true, width: 'third' },
    { id: 'total', type: 'computed', label: '합계', required: false, computed: { operation: 'sum', sourceFieldIds: ['amt'], sourceRepeaterId: 'items', sourceRepeaterFieldId: 'price', unit: '원' } },
    { id: 'why', type: 'textarea', label: '사유', required: true },
    { id: 'photo', type: 'image', label: '현장 사진', required: false },
    { id: 'file1', type: 'file', label: '첨부', required: false },
    { id: 'sp', type: 'text', label: '특별 사유', required: true, visibleWhen: { match: 'all', conditions: [{ fieldId: 'kind', operator: 'equals', value: 's' }] } },
    { id: 'items', type: 'repeater', label: '품목', required: false, repeater: { minRows: 1, fields: [
      { id: 'iname', type: 'text', label: '품명', required: true },
      { id: 'icnt', type: 'number', label: '수량', required: false },
      { id: 'price', type: 'number', label: '단가', required: false },
    ] } },
  ],
};
const VALUES = { name: '김이름', kind: 's', term_start: '2026-12-20', term_end: '2026-12-22', tags: ['p'], amt: '5000', why: '이어 쓰는\n사유', sp: '특별', items: [{ iname: '종이', icnt: '3', price: '1000' }, { iname: '볼펜', icnt: '10', price: '500' }] };

test('폼→문서: 표·채울 칸이 만들어지고 파일 칸은 본문에 없다', () => {
  const html = formToDocHtml(SCHEMA, VALUES);
  assert.match(html, /<table data-fit="page">/);
  assert.match(html, /<th[^>]*><p>담당자<\/p><\/th>/);
  assert.equal(/첨부/.test(html), false);
  assert.equal(hasFileField(SCHEMA), true);
  const f = readFilledFields(html);
  assert.ok(f.every((x) => /^[a-z0-9_]{1,40}$/.test(x.key)), '모든 칸 key 가 규칙에 맞는다');
  // 필수 표시: 담당자는 필수, 조건부 칸은 필수 해제
  assert.match(html, /data-label="담당자" data-required="true"/);
  assert.match(html, /data-label="특별 사유" data-required="false"/);
  // 합계 칸은 더할 묶음에 연결
  assert.match(html, /data-calc="sum:s1"/);
  assert.match(html, /data-sum-group="s1"/);
});

test('폼→문서→폼: 채울 칸 값은 그대로 돌아온다(긴 글 줄바꿈 포함, 사진은 제외)', () => {
  const html = formToDocHtml(SCHEMA, VALUES);
  const back = docHtmlToFormValues(html, SCHEMA);
  assert.equal(back.name, '김이름');
  assert.equal(back.kind, 's');
  assert.equal(back.term_start, '2026-12-20');
  assert.equal(back.term_end, '2026-12-22');
  assert.deepEqual(back.tags, ['p']);
  assert.equal(back.amt, '5000');
  assert.equal(back.sp, '특별');
  assert.deepEqual(back.items, [
    { iname: '종이', icnt: '3', price: '1000' },
    { iname: '볼펜', icnt: '10', price: '500' },
  ]);
  assert.equal(back.why, '이어 쓰는\n사유');
});

test('빈 값이면 필수 반복 줄 한 줄이 놓이고, 같은 값이면 같은 본문이 나온다', () => {
  const a = formToDocHtml(SCHEMA, {});
  assert.equal(a, formToDocHtml(SCHEMA, null));
  assert.equal(docHtmlToFormValues(a, SCHEMA).items.length, 1);
  const again = formToDocHtml(SCHEMA, docHtmlToFormValues(formToDocHtml(SCHEMA, VALUES), SCHEMA));
  assert.equal(again, formToDocHtml(SCHEMA, VALUES));
});

test('값 속 따옴표·꺾쇠는 깨지지 않고 되돌아온다', () => {
  const v = { name: '"A" <b>&', items: [{ iname: 'x"y', icnt: '', price: '' }] };
  const back = docHtmlToFormValues(formToDocHtml(SCHEMA, v), SCHEMA);
  assert.equal(back.name, '"A" <b>&');
  assert.equal(back.items[0].iname, 'x"y');
});

test('합계 칸은 처음 본문에도 계산돼 들어가고, 속성값 속 > 도 읽힌다', () => {
  const html = formToDocHtml(SCHEMA, VALUES);
  // 금액 5000 + 단가 1000 + 500 = 6500 (합계는 금액·단가 열을 더한다)
  assert.match(html, /data-calc="sum:s1"[^>]*>/);
  assert.ok(readFilledFields(html).some((x) => x.value === '6500'));
  const tricky = '<p><span data-carev-field="text" data-key="name" data-label="a > b" data-required="false" data-value="x > y">x &gt; y</span></p>';
  assert.equal(readFilledFields(tricky)[0].value, 'x > y');
});

test('줄이 꼭 필요하지 않은 반복 그룹의 빈 한 줄은 필수가 아니다', () => {
  const s: any = { version: 1, fields: [{ id: 'r', type: 'repeater', label: '목록', required: false, repeater: { fields: [{ id: 'a', type: 'text', label: '이름', required: true }] } }] };
  assert.match(formToDocHtml(s, {}), /data-label="이름" data-required="false"/);
  s.fields[0].repeater.minRows = 1;
  assert.match(formToDocHtml(s, {}), /data-label="이름" data-required="true"/);
});

test('긴 글은 여러 줄 채울 칸으로, 5000자까지 담긴다. 필수 표시도 유지', () => {
  const long = '가나다\n'.repeat(1200);
  const html = formToDocHtml(SCHEMA, { why: long });
  assert.match(html, /data-carev-field="textarea"[^>]*data-label="사유" data-required="true"/);
  assert.equal(docHtmlToFormValues(html, SCHEMA).why, long.slice(0, 5000));
});

test('평균·개수 계산 칸은 값이 채워진 숫자 칸으로, 합계 칸의 단위는 이름 칸에', () => {
  const s: any = { version: 1, fields: [
    { id: 'a', type: 'number', label: 'A', required: false }, { id: 'b', type: 'number', label: 'B', required: false },
    { id: 'avg', type: 'computed', label: '평균점수', required: false, computed: { operation: 'average', sourceFieldIds: ['a', 'b'], unit: '점' } },
    { id: 'cnt', type: 'computed', label: '입력수', required: false, computed: { operation: 'count', sourceFieldIds: ['a', 'b'] } },
  ] };
  const html = formToDocHtml(s, { a: '10', b: '20' });
  assert.match(html, /<p>평균점수 \(평균\) \(점\)<\/p>/);
  assert.ok(readFilledFields(html).some((x) => x.value === '15'));
  assert.ok(readFilledFields(html).some((x) => x.value === '2'));
  assert.equal(/data-calc/.test(html), false);
});

test('올려 둔 사진은 문서 안 그림으로 들어간다', () => {
  const html = formToDocHtml(SCHEMA, {}, { photo: 'data:image/png;base64,AAAA' });
  assert.match(html, /<img src="data:image\/png;base64,AAAA" alt="현장 사진">/);
});
