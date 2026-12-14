import { mergeAttributes, Node } from '@tiptap/core';
import { Plugin, PluginKey } from '@tiptap/pm/state';
import {
  FIELD_TYPE_LABEL,
  FIELD_VALUE_DEFAULT_MAX,
  FIELD_VALUE_MAX,
  GROUP_RE,
  KEY_RE,
  type FieldType,
} from '@/lib/approvalDoc/docConfig';
import { computeSums, formatNumberDisplay, type CalcField } from '@/lib/approvalDoc/docCalc';

export type FieldMode = 'builder' | 'fill' | 'view';

export interface FieldAttrs {
  type: FieldType;
  key: string;
  label: string;
  required: boolean;
  options: string;
  value: string;
  calc: string | null;
  group: string | null;
}

export interface FieldNodeOptions {
  mode: FieldMode;
  /** 양식 만들기에서 칸을 눌렀을 때 — 속성 패널을 연다 */
  onSelect?: (attrs: FieldAttrs, pos: number) => void;
  /** 앱 웹뷰: 날짜 칸을 눌렀을 때 앱 달력을 부른다. true 를 돌려주면 웹 기본 달력을 열지 않는다. */
  onPickDate?: (key: string, value: string) => boolean;
}

declare module '@tiptap/core' {
  interface Commands<ReturnType> {
    carevField: {
      insertField: (attrs: Partial<FieldAttrs> & { type: FieldType }) => ReturnType;
      updateFieldAt: (pos: number, attrs: Partial<FieldAttrs>) => ReturnType;
      setFieldValue: (key: string, value: string) => ReturnType;
    };
  }
}

const TYPES: FieldType[] = ['text', 'textarea', 'date', 'number', 'select', 'checkbox'];

/** 문서에 보이는 글 — 다른 곳(상세·인쇄)에서는 HTML 안의 이 글이 그대로 나온다 */
export function fieldDisplayText(a: FieldAttrs): string {
  if (a.type === 'checkbox') return a.value === 'true' ? '☑' : '☐';
  if (!a.value) return '    ';
  if (a.type === 'number') return formatNumberDisplay(a.value);
  return a.value;
}

function readAttrs(el: HTMLElement): FieldAttrs {
  const type = el.getAttribute('data-carev-field') as FieldType;
  const key = el.getAttribute('data-key') || '';
  const group = el.getAttribute('data-sum-group');
  return {
    type: TYPES.includes(type) ? type : 'text',
    key: KEY_RE.test(key) ? key : '',
    label: (el.getAttribute('data-label') || '').slice(0, 40),
    required: el.getAttribute('data-required') === 'true',
    options: (el.getAttribute('data-options') || '').slice(0, 500),
    value: (el.getAttribute('data-value') || '').slice(0, FIELD_VALUE_MAX[type] ?? FIELD_VALUE_DEFAULT_MAX),
    calc: /^sum:[a-z0-9_]{1,20}$/.test(el.getAttribute('data-calc') || '') ? el.getAttribute('data-calc') : null,
    group: group && GROUP_RE.test(group) ? group : null,
  };
}

const fieldsKey = new PluginKey('carevFieldCalc');

/** 문서 안 채울 칸 목록(위치 포함) */
export function collectFields(doc: any): Array<{ pos: number; attrs: FieldAttrs }> {
  const out: Array<{ pos: number; attrs: FieldAttrs }> = [];
  doc.descendants((node: any, pos: number) => {
    if (node.type.name === 'carevField') out.push({ pos, attrs: node.attrs as FieldAttrs });
  });
  return out;
}

/** 채울 칸 — 글 속에 끼우는 칩. 양식 만들기에서는 칩, 쓰기에서는 입력창, 보기에서는 글자. */
export const FieldNode = Node.create<FieldNodeOptions>({
  name: 'carevField',
  group: 'inline',
  inline: true,
  atom: true,
  selectable: true,
  draggable: false,

  addOptions() {
    return { mode: 'view' };
  },

  addAttributes() {
    return {
      type: { default: 'text' },
      key: { default: '' },
      label: { default: '' },
      required: { default: false },
      options: { default: '' },
      value: { default: '' },
      calc: { default: null },
      group: { default: null },
    };
  },

  parseHTML() {
    return [
      {
        tag: 'span[data-carev-field]',
        getAttrs: (el) => readAttrs(el as HTMLElement),
      },
    ];
  },

  renderHTML({ node, HTMLAttributes }) {
    const a = node.attrs as FieldAttrs;
    const attrs: Record<string, string> = { 'data-carev-field': a.type, 'data-required': a.required ? 'true' : 'false' };
    if (a.key) attrs['data-key'] = a.key;
    if (a.label) attrs['data-label'] = a.label;
    if (a.options) attrs['data-options'] = a.options;
    if (a.value) attrs['data-value'] = a.value;
    if (a.calc) attrs['data-calc'] = a.calc;
    if (a.group) attrs['data-sum-group'] = a.group;
    return ['span', mergeAttributes(HTMLAttributes, attrs), fieldDisplayText(a)];
  },

  addCommands() {
    return {
      insertField:
        (attrs) =>
        ({ chain }) =>
          chain()
            .insertContent({ type: this.name, attrs: { label: FIELD_TYPE_LABEL[attrs.type], required: false, ...attrs } })
            .run(),
      updateFieldAt:
        (pos, attrs) =>
        ({ tr, dispatch }) => {
          const node = tr.doc.nodeAt(pos);
          if (!node || node.type.name !== this.name) return false;
          if (dispatch) tr.setNodeMarkup(pos, undefined, { ...node.attrs, ...attrs });
          return true;
        },
      setFieldValue:
        (key, value) =>
        ({ tr, dispatch }) => {
          if (!key) return false; // 키 없는 칸 전체에 값이 번지지 않게
          let changed = false;
          tr.doc.descendants((node, pos) => {
            if (node.type.name === this.name && node.attrs.key === key && node.attrs.value !== value) {
              tr.setNodeMarkup(pos, undefined, { ...node.attrs, value });
              changed = true;
            }
          });
          if (changed && dispatch) dispatch(tr);
          return changed;
        },
    };
  },

  addProseMirrorPlugins() {
    // 합계 칸은 더할 칸이 바뀔 때마다 자동으로 다시 계산한다
    return [
      new Plugin({
        key: fieldsKey,
        appendTransaction: (trs, _old, state) => {
          if (!trs.some((t) => t.docChanged)) return null;
          const fields = collectFields(state.doc);
          const calcFields: CalcField[] = fields.map(({ attrs, pos }) => ({
            key: `@${pos}`,
            type: attrs.type,
            value: attrs.value,
            group: attrs.group,
            calc: attrs.calc,
          }));
          const changes = computeSums(calcFields);
          const keys = Object.keys(changes);
          if (keys.length === 0) return null;
          const tr = state.tr;
          fields.forEach(({ pos, attrs }) => {
            const k = `@${pos}`;
            if (attrs.calc && k in changes) tr.setNodeMarkup(pos, undefined, { ...attrs, value: changes[k] });
          });
          tr.setMeta('addToHistory', false);
          return tr;
        },
      }),
    ];
  },

  addNodeView() {
    const options = this.options;
    const editor = this.editor;
    return ({ node: initial, getPos }) => {
      let node = initial;
      const dom = document.createElement('span');
      dom.contentEditable = 'false';
      dom.className = 'carev-field';

      const commit = (patch: Partial<FieldAttrs>) => {
        const pos = getPos();
        if (typeof pos !== 'number') return;
        const { state, view } = editor;
        const cur = state.doc.nodeAt(pos);
        if (!cur) return;
        view.dispatch(state.tr.setNodeMarkup(pos, undefined, { ...cur.attrs, ...patch }));
      };

      const render = () => {
        const a = node.attrs as FieldAttrs;
        dom.textContent = '';
        dom.dataset.type = a.type;
        dom.dataset.empty = a.value ? 'false' : 'true';
        dom.dataset.required = a.required ? 'true' : 'false';
        const editable = options.mode === 'fill' && editor.isEditable;
        const readOnlyCalc = !!a.calc;

        if (options.mode === 'builder') {
          dom.classList.add('is-chip');
          const name = a.label || FIELD_TYPE_LABEL[a.type];
          dom.textContent = `${a.required ? '＊' : ''}${name}`;
          const tag = document.createElement('small');
          tag.textContent = a.calc ? '합계' : FIELD_TYPE_LABEL[a.type];
          dom.appendChild(tag);
          const select = () => {
            const pos = getPos();
            if (typeof pos === 'number') options.onSelect?.(a, pos);
          };
          dom.onclick = select;
          dom.tabIndex = 0;
          dom.setAttribute('role', 'button');
          dom.onkeydown = (e) => {
            if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); select(); }
          };
          return;
        }
        if (!editable || (readOnlyCalc && options.mode !== 'view')) {
          dom.textContent = fieldDisplayText(a);
          if (readOnlyCalc) dom.classList.add('is-calc');
          return;
        }
        // 쓰기 — 칸 종류별 입력창
        if (a.type === 'checkbox') {
          const box = document.createElement('input');
          box.type = 'checkbox';
          box.checked = a.value === 'true';
          box.setAttribute('aria-label', a.label || '체크');
          if (a.required) box.setAttribute('aria-required', 'true');
          box.onchange = () => commit({ value: box.checked ? 'true' : 'false' });
          dom.appendChild(box);
          return;
        }
        if (a.type === 'select') {
          const select = document.createElement('select');
          select.setAttribute('aria-label', a.label || '선택');
          if (a.required) select.setAttribute('aria-required', 'true');
          const first = document.createElement('option');
          first.value = '';
          first.textContent = a.label ? `${a.label} 선택` : '선택';
          select.appendChild(first);
          a.options
            .split(',')
            .map((s) => s.trim())
            .filter(Boolean)
            .forEach((opt) => {
              const o = document.createElement('option');
              o.value = opt;
              o.textContent = opt;
              if (opt === a.value) o.selected = true;
              select.appendChild(o);
            });
          select.onchange = () => commit({ value: select.value });
          dom.appendChild(select);
          return;
        }
        const input = document.createElement('input');
        input.setAttribute('aria-label', a.label || FIELD_TYPE_LABEL[a.type]);
        input.placeholder = a.label || FIELD_TYPE_LABEL[a.type];
        if (a.required) input.setAttribute('aria-required', 'true');
        if (a.type === 'date') {
          input.type = 'date';
          input.value = a.value;
          input.onclick = (e) => {
            // 앱 웹뷰에서는 앱의 달력을 쓴다
            if (a.key && options.onPickDate?.(a.key, a.value)) e.preventDefault();
          };
          input.onchange = () => commit({ value: input.value });
        } else if (a.type === 'textarea') {
          // 긴 글 — 여러 줄, 쓴 만큼 높이가 늘어난다(손잡이 없음). 줄바꿈은 Enter
          const area = document.createElement('textarea');
          area.setAttribute('aria-label', a.label || FIELD_TYPE_LABEL.textarea);
          if (a.required) area.setAttribute('aria-required', 'true');
          area.placeholder = a.label || FIELD_TYPE_LABEL.textarea;
          area.rows = 1;
          area.maxLength = FIELD_VALUE_MAX.textarea;
          area.value = a.value;
          const grow = () => { area.style.height = 'auto'; area.style.height = `${area.scrollHeight}px`; };
          area.oninput = grow;
          area.onblur = () => { if (area.value !== a.value) commit({ value: area.value }); };
          dom.appendChild(area);
          requestAnimationFrame(grow);
          return;
        } else if (a.type === 'number') {
          input.type = 'text';
          input.inputMode = 'decimal';
          input.value = a.value ? formatNumberDisplay(a.value) : '';
          // 마우스로 눌러 들어오면 누른 자리에 커서, Tab 으로 들어오면 전체 선택 —
          // 값을 원본 숫자로 바꾸면 브라우저의 전체 선택이 풀려서, 그대로 두면 새 숫자가 뒤에 이어 붙는다
          let byMouse = false;
          input.onmousedown = () => { byMouse = document.activeElement !== input; };
          input.onfocus = () => {
            input.value = a.value;
            if (!byMouse) input.select();
            byMouse = false;
          };
          input.onblur = () => {
            byMouse = false;
            const cleaned = input.value.replace(/[^0-9.\-]/g, '');
            if (cleaned !== a.value) commit({ value: cleaned });
            else input.value = cleaned ? formatNumberDisplay(cleaned) : '';
          };
          input.onkeydown = (e) => {
            if (e.key === 'Enter') input.blur();
          };
        } else {
          input.type = 'text';
          input.maxLength = 200;
          input.value = a.value;
          input.onblur = () => {
            if (input.value !== a.value) commit({ value: input.value });
          };
          input.onkeydown = (e) => {
            if (e.key === 'Enter') input.blur();
          };
        }
        dom.appendChild(input);
      };
      render();

      return {
        dom,
        update(next) {
          if (next.type !== node.type) return false;
          const prev = node.attrs as FieldAttrs;
          node = next;
          const cur = next.attrs as FieldAttrs;
          // 입력 중인 칸을 다시 그려 커서가 튀지 않게 — 값 말고 다른 것이 바뀌었을 때만 다시 그린다
          const same = (Object.keys(cur) as Array<keyof FieldAttrs>).every((k) => cur[k] === prev[k]);
          if (!same) {
            const onlyValue = (Object.keys(cur) as Array<keyof FieldAttrs>).every((k) => k === 'value' || cur[k] === prev[k]);
            const focused = dom.contains(document.activeElement) && cur.value === prev.value;
            if (focused) dom.dataset.empty = cur.value ? 'false' : 'true';
            else if (onlyValue && cur.type === 'checkbox' && dom.querySelector('input[type=checkbox]')) {
              // 체크칸은 다시 그리지 않고 제자리에서 바꾼다 — 키보드 포커스를 잃지 않게
              (dom.querySelector('input[type=checkbox]') as HTMLInputElement).checked = cur.value === 'true';
            } else if (onlyValue && cur.type === 'select' && dom.querySelector('select')) {
              (dom.querySelector('select') as HTMLSelectElement).value = cur.value;
            } else render();
          }
          return true;
        },
        stopEvent: () => options.mode !== 'view',
        ignoreMutation: () => true,
      };
    };
  },
});
