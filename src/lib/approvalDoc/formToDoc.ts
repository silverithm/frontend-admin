import type { FormFieldSchema, FormSchema } from '../../types/formSchema.ts';
import { formatNumberDisplay, formatNumberValue, parseNumber } from './docCalc.ts';

/**
 * 폼 양식 ↔ 문서 본문 변환 — '문서로 쓰기'의 바탕.
 *
 * 폼 양식의 항목을 공문 모양 표로 바꾸고(이름 칸은 머리 칸, 값 칸은 채울 칸), 쓴 값을 채워 넣는다.
 * 문서에서 폼으로 되돌릴 땐 채울 칸의 값만 같은 칸 id 로 옮긴다(그 밖에 고친 글·서식은 사라진다).
 * 화면에 의존하지 않는 순수 함수라 node --test 로 검증한다.
 */

type Values = Record<string, any>;

const WIDE = new Set(['full', 'twoThirds', undefined]);
const KEY_BAD = /[^a-z0-9_]/g;

const esc = (s: unknown) =>
  String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const unesc = (s: string) =>
  s.replace(/&nbsp;/g, '\u00a0').replace(/&quot;/g, '"').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&#39;/g, "'").replace(/&amp;/g, '&');

/** 칸 id → 문서 칸 key. 같은 양식이면 언제나 같은 값이 나온다(되돌릴 때 같은 표를 다시 만든다) */
class KeyBook {
  private used = new Set<string>();
  readonly byKey = new Map<string, { fieldId: string; role: string }>();
  make(base: string, fieldId: string, role: string): string {
    let k = base.toLowerCase().replace(KEY_BAD, '_').slice(0, 36) || 'f';
    let n = 1;
    let out = k;
    while (this.used.has(out)) out = `${k.slice(0, 33)}_${n++}`;
    this.used.add(out);
    this.byKey.set(out, { fieldId, role });
    return out;
  }
}

function optionLabels(f: FormFieldSchema): string[] {
  return (f.options ?? []).map((o) => String(o.label).replace(/,/g, '·')).filter(Boolean);
}
function labelOf(f: FormFieldSchema, v: unknown): string {
  const hit = (f.options ?? []).find((o) => o.value === v);
  return hit ? String(hit.label).replace(/,/g, '·') : String(v ?? '');
}
function valueOfLabel(f: FormFieldSchema, label: string): string {
  const hit = (f.options ?? []).find((o) => String(o.label).replace(/,/g, '·') === label);
  return hit ? hit.value : label;
}

function displayText(type: string, value: string): string {
  if (type === 'checkbox') return value === 'true' ? '☑' : '☐';
  if (!value) return '    ';
  return type === 'number' ? formatNumberDisplay(value) : value;
}

interface Cell { type: string; key: string; label: string; required: boolean; value?: string; options?: string; calc?: string; group?: string }
const fieldSpan = (c: Cell) => {
  const attrs = [
    `data-carev-field="${c.type}"`,
    `data-key="${esc(c.key)}"`,
    `data-label="${esc(c.label.slice(0, 40))}"`,
    `data-required="${c.required ? 'true' : 'false'}"`,
  ];
  if (c.options) attrs.push(`data-options="${esc(c.options.slice(0, 500))}"`);
  if (c.value) attrs.push(`data-value="${esc(c.value.slice(0, c.type === 'textarea' ? 5000 : 200))}"`);
  if (c.calc) attrs.push(`data-calc="${c.calc}"`);
  if (c.group) attrs.push(`data-sum-group="${c.group}"`);
  return `<span ${attrs.join(' ')}>${esc(displayText(c.type, c.value ?? ''))}</span>`;
};

const th = (t: string, extra = '') => `<th${extra}><p>${esc(t)}</p></th>`;
const tdp = (inner: string, extra = ' data-va="middle"') => `<td${extra}><p>${inner}</p></td>`;

/** 폼 항목 하나가 문서 안에서 차지하는 칸을 만든다. 반려값: 값 칸 안의 HTML */
function valueCell(f: FormFieldSchema, v: Values, book: KeyBook, groupOf: Map<string, string>, required: boolean): string {
  const req = required;
  switch (f.type) {
    case 'text':
      return fieldSpan({ type: 'text', key: book.make(f.id, f.id, 'v'), label: f.label, required: req, value: v[f.id] != null ? String(v[f.id]) : '' });
    case 'textarea':
      return fieldSpan({ type: 'textarea', key: book.make(f.id, f.id, 'v'), label: f.label, required: req, value: v[f.id] != null ? String(v[f.id]) : '' });
    case 'number': {
      const g = groupOf.get(f.id);
      return fieldSpan({ type: 'number', key: book.make(f.id, f.id, 'v'), label: f.label, required: req, value: v[f.id] != null ? String(v[f.id]) : '', group: g });
    }
    case 'date':
      return fieldSpan({ type: 'date', key: book.make(f.id, f.id, 'v'), label: f.label, required: req, value: v[f.id] != null ? String(v[f.id]) : '' });
    case 'select':
    case 'radio':
      return fieldSpan({ type: 'select', key: book.make(f.id, f.id, 'v'), label: f.label, required: req, options: optionLabels(f).join(','), value: v[f.id] ? labelOf(f, v[f.id]) : '' });
    case 'dateRange':
      return [
        fieldSpan({ type: 'date', key: book.make(`${f.id}_start`, f.id, 'start'), label: `${f.label} 시작일`, required: req, value: String(v[`${f.id}_start`] ?? '') }),
        ' ~ ',
        fieldSpan({ type: 'date', key: book.make(`${f.id}_end`, f.id, 'end'), label: `${f.label} 종료일`, required: req, value: String(v[`${f.id}_end`] ?? '') }),
      ].join('');
    case 'checkbox': {
      const picked: string[] = Array.isArray(v[f.id]) ? v[f.id] : [];
      return (f.options ?? [])
        .map((o, i) => `${fieldSpan({ type: 'checkbox', key: book.make(`${f.id}_c${i}`, f.id, `c${i}`), label: String(o.label), required: false, value: picked.includes(o.value) ? 'true' : 'false' })} ${esc(o.label)}`)
        .join('&nbsp;&nbsp;');
    }
    default:
      return '';
  }
}

/** 합계(computed sum) → 더할 숫자 칸의 묶음 이름 */
function sumGroups(schema: FormSchema): { byField: Map<string, string>; byRepeaterCol: Map<string, string>; groupOfComputed: Map<string, string> } {
  const byField = new Map<string, string>();
  const byRepeaterCol = new Map<string, string>();
  const groupOfComputed = new Map<string, string>();
  let n = 0;
  for (const f of schema.fields) {
    if (f.type !== 'computed' || f.computed?.operation !== 'sum') continue;
    const g = `s${++n}`;
    groupOfComputed.set(f.id, g);
    (f.computed.sourceFieldIds ?? []).forEach((id) => { if (!byField.has(id)) byField.set(id, g); });
    if (f.computed.sourceRepeaterId && f.computed.sourceRepeaterFieldId) {
      const k = `${f.computed.sourceRepeaterId}::${f.computed.sourceRepeaterFieldId}`;
      if (!byRepeaterCol.has(k)) byRepeaterCol.set(k, g);
    }
  }
  return { byField, byRepeaterCol, groupOfComputed };
}

/** 계산 칸의 지금 값 — 편집기는 고칠 때만 다시 계산하므로 처음 본문에도 계산해 넣는다 */
function computedValue(f: FormFieldSchema, v: Values): string {
  const nums: number[] = [];
  let filled = 0;
  const add = (raw: unknown) => {
    if (raw != null && String(raw) !== '') filled += 1;
    const n = parseNumber(raw == null ? '' : String(raw));
    if (n !== null) nums.push(n);
  };
  (f.computed?.sourceFieldIds ?? []).forEach((id) => add(v[id]));
  const rid = f.computed?.sourceRepeaterId;
  const col = f.computed?.sourceRepeaterFieldId;
  if (rid && col && Array.isArray(v[rid])) (v[rid] as Values[]).forEach((row) => add(row?.[col]));
  const op = f.computed?.operation;
  if (op === 'count') return filled ? String(filled) : '';
  if (!nums.length) return '';
  const total = nums.reduce((a, b) => a + b, 0);
  return formatNumberValue(op === 'average' ? total / nums.length : total);
}

function subCell(sub: FormFieldSchema, value: unknown, key: string, group?: string): string {
  const base = { key, label: sub.label, required: !!sub.required };
  switch (sub.type) {
    case 'number': return fieldSpan({ ...base, type: 'number', value: value != null ? String(value) : '', group });
    case 'date': return fieldSpan({ ...base, type: 'date', value: value != null ? String(value) : '' });
    case 'textarea': return fieldSpan({ ...base, type: 'textarea', value: value != null ? String(value) : '' });
    case 'select':
    case 'radio': return fieldSpan({ ...base, type: 'select', options: optionLabels(sub).join(','), value: value ? labelOf(sub, value) : '' });
    case 'checkbox': return fieldSpan({ ...base, type: 'checkbox', required: false, value: Array.isArray(value) && value.length ? 'true' : 'false' });
    default: return fieldSpan({ ...base, type: 'text', value: value != null ? String(value) : '' });
  }
}

/** 폼 양식(+ 지금까지 쓴 값)을 문서 본문 HTML 로 바꾼다. 같은 양식·값이면 언제나 같은 HTML 이다 */
export function formToDocHtml(schema: FormSchema, values?: Values | null, images?: Record<string, string>): string {
  const v: Values = values ?? {};
  const book = new KeyBook();
  const groups = sumGroups(schema);
  const rows: string[] = [];
  let pending: FormFieldSchema | null = null;
  const flush = () => {
    if (pending) { rows.push(rowFor([pending])); pending = null; }
  };
  const colspanFull = ' colspan="3"';
  const blocks: string[] = [];
  const rowFor = (fs: FormFieldSchema[]): string => {
    const cells = fs.map((f) => {
      const required = !!f.required && !f.visibleWhen;
      if (f.type === 'image') {
        const src = images?.[f.id];
        return { label: f.label, html: src ? `<p><img src="${esc(src)}" alt="${esc(f.label.slice(0, 100))}"></p>` : '<p><br></p>', raw: true };
      }
      if (f.type === 'computed') {
        const g = groups.groupOfComputed.get(f.id);
        const key = book.make(`calc_${f.id}`, f.id, 'calc');
        const op = f.computed?.operation;
        const note = op === 'average' ? ' (평균)' : op === 'count' ? ' (개수)' : '';
        const unit = f.computed?.unit ? ` (${f.computed.unit})` : '';
        return {
          label: `${f.label}${note}${unit}`,
          // 합계는 문서의 합계 칸으로, 평균·개수는 문서에 계산 규칙이 없어 지금 값을 채운 숫자 칸으로 둔다
          html: `<p>${fieldSpan({ type: 'number', key, label: f.label, required: false, value: computedValue(f, v), calc: g ? `sum:${g}` : undefined })}</p>`,
          raw: true,
        };
      }
      return { label: f.label, html: `<p>${valueCell(f, v, book, groups.byField, required)}</p>`, raw: true };
    });
    if (cells.length === 1) return `<tr>${th(cells[0].label)}<td${colspanFull} data-va="middle">${cells[0].html}</td></tr>`;
    return `<tr>${cells.map((c) => `${th(c.label)}<td data-va="middle">${c.html}</td>`).join('')}</tr>`;
  };

  const flushTable = () => {
    flush();
    if (rows.length) blocks.push(`<table data-fit="page"><tbody>${rows.join('')}</tbody></table>`);
    rows.length = 0;
  };

  for (const f of schema.fields) {
    if (f.type === 'file') continue; // 파일은 기안 첨부로 — 본문에 넣지 않는다
    if (f.type === 'section') {
      flush();
      rows.push(`<tr><th colspan="4"><p>${esc(f.label)}</p></th></tr>`);
      continue;
    }
    if (f.type === 'repeater') {
      flushTable();
      blocks.push(repeaterTable(f, v, book, groups));
      continue;
    }
    if (WIDE.has(f.width)) { flush(); rows.push(rowFor([f])); continue; }
    if (pending) { rows.push(rowFor([pending, f])); pending = null; } else pending = f;
  }
  flushTable();
  return blocks.join('<p><br></p>') || '<p><br></p>';
}

function repeaterTable(f: FormFieldSchema, v: Values, book: KeyBook, groups: ReturnType<typeof sumGroups>): string {
  const subs = f.repeater?.fields ?? [];
  const given: Values[] = Array.isArray(v[f.id]) ? v[f.id] : [];
  const n = Math.max(given.length, f.repeater?.minRows ?? 0, 1);
  // 줄이 꼭 있어야 하는 그룹이 아니면 빈 한 줄은 '필수 아님'으로 둔다 — 안 쓰면 상신이 막히지 않게
  const softEmpty = given.length === 0 && !(f.repeater?.minRows);
  // 줄마다 같은 칸 key 를 쓴다 — 되돌릴 때 같은 key 를 문서 순서대로 모아 줄을 되살린다
  const keys = subs.map((s) => book.make(`${f.id}_${s.id}`, f.id, `sub:${s.id}`));
  const head = `<tr>${th('번호')}${subs.map((s) => th(s.label)).join('')}</tr>`;
  const body = Array.from({ length: n }, (_, i) =>
    `<tr>${tdp(String(i + 1), ' data-va="middle"')}${subs.map((s, j) => tdp(subCell(softEmpty ? { ...s, required: false } : s, given[i]?.[s.id], keys[j], groups.byRepeaterCol.get(`${f.id}::${s.id}`)))).join('')}</tr>`,
  ).join('');
  const total = subs.length + 1;
  return `<table data-fit="page"><tbody><tr><th colspan="${total}"><p>${esc(f.label)}</p></th></tr>${head}${body}</tbody></table>`;
}

interface Found { type: string; key: string; value: string }

/** 본문 안 채울 칸(key 있는 것)을 순서대로 읽는다 — 화면 없이 정규식으로 읽어 node 시험도 된다 */
export function readFilledFields(html: string): Found[] {
  const out: Found[] = [];
  // 속성값 안의 '>' 도 있을 수 있어(브라우저는 이스케이프하지 않는다) 따옴표 안은 통째로 건너뛰며 읽는다
  const re = /<span\b((?:[^>"']|"[^"]*"|'[^']*')*?\bdata-carev-field=(?:[^>"']|"[^"]*"|'[^']*')*)>/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(html))) {
    const attrs = m[1];
    const get = (n: string) => {
      const mm = new RegExp(`\\b${n}="([^"]*)"`).exec(attrs);
      return mm ? unesc(mm[1]) : '';
    };
    out.push({ type: get('data-carev-field'), key: get('data-key'), value: get('data-value') });
  }
  return out;
}

/** 문서 본문에서 채울 칸 값만 꺼내 폼 값으로 되돌린다. 같은 양식이면 formToDocHtml 이 쓴 칸 순서·key 와 맞는다 */
export function docHtmlToFormValues(html: string, schema: FormSchema): Values {
  // 같은 양식·빈 값으로 key 표를 다시 만든다(되돌리기 규칙의 근거)
  const book = new KeyBook();
  rebuildBook(schema, book);
  const found = readFilledFields(html);
  const out: Values = {};
  const rep = new Map<string, Map<string, string[]>>();
  const fieldOf = new Map(schema.fields.map((f) => [f.id, f]));
  for (const x of found) {
    const hit = book.byKey.get(x.key);
    if (!hit) continue;
    const f = fieldOf.get(hit.fieldId);
    if (!f) continue;
    const role = hit.role;
    if (f.type === 'repeater' && role.startsWith('sub:')) {
      const subId = role.slice(4);
      const cols = rep.get(f.id) ?? new Map<string, string[]>();
      const arr = cols.get(subId) ?? [];
      arr.push(x.value);
      cols.set(subId, arr);
      rep.set(f.id, cols);
      continue;
    }
    if (role === 'calc' || role === 'g') continue;
    if (role === 'start') out[`${f.id}_start`] = x.value;
    else if (role === 'end') out[`${f.id}_end`] = x.value;
    else if (/^c\d+$/.test(role)) {
      const arr: string[] = out[f.id] ?? [];
      const opt = (f.options ?? [])[Number(role.slice(1))];
      if (x.value === 'true' && opt) arr.push(opt.value);
      out[f.id] = arr;
    } else if (f.type === 'select' || f.type === 'radio') out[f.id] = x.value ? valueOfLabel(f, x.value) : '';
    else out[f.id] = x.value;
  }
  for (const [repId, cols] of rep) {
    const f = fieldOf.get(repId)!;
    const subs = f.repeater?.fields ?? [];
    const n = Math.max(0, ...Array.from(cols.values()).map((a) => a.length));
    out[repId] = Array.from({ length: n }, (_, i) => {
      const row: Values = {};
      for (const s of subs) {
        const raw = cols.get(s.id)?.[i] ?? '';
        row[s.id] = s.type === 'select' || s.type === 'radio' ? (raw ? valueOfLabel(s, raw) : '')
          : s.type === 'checkbox' ? (raw === 'true' ? (s.options?.[0] ? [s.options[0].value] : []) : [])
          : raw;
      }
      return row;
    });
  }
  return out;
}

/** formToDocHtml 과 같은 순서로 key 를 만들어 표를 채운다 */
function rebuildBook(schema: FormSchema, book: KeyBook): void {
  for (const f of schema.fields) {
    switch (f.type) {
      case 'file': case 'section': case 'image': break;
      case 'computed': book.make(`calc_${f.id}`, f.id, 'calc'); break;
      case 'dateRange':
        book.make(`${f.id}_start`, f.id, 'start'); book.make(`${f.id}_end`, f.id, 'end'); break;
      case 'checkbox': (f.options ?? []).forEach((_, i) => book.make(`${f.id}_c${i}`, f.id, `c${i}`)); break;
      case 'repeater': {
        const subs = f.repeater?.fields ?? [];
        // 줄 수는 본문에서 다시 센다 — key 는 줄마다 같으므로 한 줄 몫만 등록해 두면 된다
        subs.forEach((s) => book.make(`${f.id}_${s.id}`, f.id, `sub:${s.id}`));
        break;
      }
      case 'text': case 'textarea': case 'number': case 'date': case 'select': case 'radio': book.make(f.id, f.id, 'v'); break;
      default: break;
    }
  }
}

/** 파일 칸이 있는가 — 있으면 문서 쪽에서는 기안 첨부로 받는다 */
export function hasFileField(schema: FormSchema): boolean {
  return schema.fields.some((f) => f.type === 'file');
}
