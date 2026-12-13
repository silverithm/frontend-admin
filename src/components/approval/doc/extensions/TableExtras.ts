import { Extension } from '@tiptap/core';
import { Plugin, PluginKey } from '@tiptap/pm/state';
import type { EditorView } from '@tiptap/pm/view';
import { BORDER_WIDTHS, type BorderSide, type BorderWidth } from '@/lib/approvalDoc/docConfig';

const SIDES: BorderSide[] = ['bt', 'br', 'bb', 'bl'];
const isWidth = (v: unknown): v is BorderWidth => typeof v === 'string' && (BORDER_WIDTHS as string[]).includes(v);

/**
 * 표에 붙이는 직접 만든 속성들 — 칸 배경색·세로 정렬·변별 테두리·테두리 색·줄 높이·표 너비/정렬.
 * 저장 모양은 서버 소독 규칙(ApprovalDocSanitizer)이 허용하는 data-* 속성과 같다.
 */
export const TableExtras = Extension.create({
  name: 'tableExtras',

  addGlobalAttributes() {
    const cell = ['tableCell', 'tableHeader'];
    const sideAttrs = Object.fromEntries(
      SIDES.map((side) => [
        side,
        {
          default: null,
          parseHTML: (el: HTMLElement) => {
            const v = el.getAttribute(`data-${side}`);
            return isWidth(v) ? v : null;
          },
          renderHTML: (attrs: Record<string, unknown>) => (isWidth(attrs[side]) ? { [`data-${side}`]: attrs[side] } : {}),
        },
      ]),
    );
    return [
      {
        types: cell,
        attributes: {
          bg: {
            default: null,
            parseHTML: (el: HTMLElement) => el.style.backgroundColor || null,
            renderHTML: (a: Record<string, unknown>) => (a.bg ? { style: `background-color:${a.bg}` } : {}),
          },
          va: {
            default: null,
            parseHTML: (el: HTMLElement) => {
              const v = el.getAttribute('data-va') || el.style.verticalAlign;
              return v === 'top' || v === 'middle' || v === 'bottom' ? v : null;
            },
            renderHTML: (a: Record<string, unknown>) => (a.va ? { 'data-va': a.va, style: `vertical-align:${a.va}` } : {}),
          },
          bc: {
            default: null,
            parseHTML: (el: HTMLElement) => {
              const v = el.getAttribute('data-bc');
              return v && /^#[0-9a-fA-F]{3,6}$/.test(v) ? v : null;
            },
            renderHTML: (a: Record<string, unknown>) => (a.bc ? { 'data-bc': a.bc, style: `border-color:${a.bc}` } : {}),
          },
          ...sideAttrs,
          // 칸이 가진 연동 키 (회의록 자동 채우기)
          fieldKey: {
            default: null,
            parseHTML: (el: HTMLElement) => {
              const v = el.getAttribute('data-field-key');
              return v && /^[a-z0-9_]{1,40}$/.test(v) ? v : null;
            },
            renderHTML: (a: Record<string, unknown>) => (a.fieldKey ? { 'data-field-key': a.fieldKey } : {}),
          },
        },
      },
      {
        types: ['tableRow'],
        attributes: {
          rh: {
            default: null,
            parseHTML: (el: HTMLElement) => {
              const n = parseInt(el.getAttribute('data-rh') || '', 10);
              return Number.isFinite(n) && n >= 16 && n <= 800 ? n : null;
            },
            renderHTML: (a: Record<string, unknown>) => (a.rh ? { 'data-rh': a.rh, style: `height:${a.rh}px` } : {}),
          },
        },
      },
      {
        types: ['table'],
        attributes: {
          fit: {
            default: null,
            parseHTML: (el: HTMLElement) => {
              const v = el.getAttribute('data-fit');
              return v === 'page' || v === 'content' ? v : null;
            },
            renderHTML: (a: Record<string, unknown>) =>
              a.fit === 'page' ? { 'data-fit': 'page' } : a.fit === 'content' ? { 'data-fit': 'content' } : {},
          },
          align: {
            default: null,
            parseHTML: (el: HTMLElement) => {
              const v = el.getAttribute('data-align');
              return v === 'left' || v === 'center' ? v : null;
            },
            renderHTML: (a: Record<string, unknown>) => (a.align ? { 'data-align': a.align } : {}),
          },
        },
      },
    ];
  },

  addProseMirrorPlugins() {
    return [rowHeightDragPlugin(() => this.editor.isEditable && !this.editor.storage.tableExtras?.noRowDrag)];
  },

  addStorage() {
    return { noRowDrag: false };
  },
});

const rowKey = new PluginKey('rowHeightDrag');
const MIN_ROW = 16;
const EDGE_PX = 4;

/** 줄 아래 경계를 끌어 줄 높이를 바꾼다. 더블클릭하면 자동 높이로 돌아간다. */
function rowHeightDragPlugin(enabled: () => boolean) {
  const setRowHeight = (view: EditorView, cell: Element, height: number | null) => {
    // 줄(tr)이 아니라 그 안의 칸에서 위치를 잡는다 — tr 은 문서 위치로 바로 환산되지 않을 때가 있다
    const inside = view.posAtDOM(cell, 0);
    if (inside < 0) return;
    const $pos = view.state.doc.resolve(inside);
    for (let d = $pos.depth; d > 0; d--) {
      const node = $pos.node(d);
      if (node.type.name === 'tableRow') {
        view.dispatch(view.state.tr.setNodeMarkup($pos.before(d), undefined, { ...node.attrs, rh: height }));
        return;
      }
    }
  };
  const nearBottomEdge = (e: MouseEvent): { tr: HTMLTableRowElement; cell: Element } | null => {
    const cell = (e.target as HTMLElement | null)?.closest?.('td,th');
    if (!cell) return null;
    const rect = cell.getBoundingClientRect();
    // rowspan 으로 아래 줄까지 걸친 칸은 걸친 끝에서만 잡는다
    if (Math.abs(e.clientY - rect.bottom) > EDGE_PX) return null;
    const tr = cell.closest('tr') as HTMLTableRowElement | null;
    return tr ? { tr, cell } : null;
  };
  return new Plugin({
    key: rowKey,
    props: {
      handleDOMEvents: {
        mousemove(view, event) {
          if (!enabled()) return false;
          const e = event as MouseEvent;
          const dragging = view.dom.classList.contains('carev-row-dragging');
          if (!dragging) view.dom.classList.toggle('carev-row-edge', !!nearBottomEdge(e));
          return false;
        },
        mouseleave(view) {
          view.dom.classList.remove('carev-row-edge');
          return false;
        },
        dblclick(view, event) {
          if (!enabled()) return false;
          const hit = nearBottomEdge(event as MouseEvent);
          if (!hit) return false;
          setRowHeight(view, hit.cell, null);
          event.preventDefault();
          return true;
        },
        mousedown(view, event) {
          if (!enabled()) return false;
          const e = event as MouseEvent;
          if (e.button !== 0) return false;
          const hit = nearBottomEdge(e);
          if (!hit) return false;
          const { tr, cell } = hit;
          e.preventDefault();
          const startY = e.clientY;
          const startH = tr.getBoundingClientRect().height;
          const tip = document.createElement('div');
          tip.className = 'carev-row-tip';
          document.body.appendChild(tip);
          view.dom.classList.add('carev-row-dragging');
          let h = startH;
          const move = (ev: MouseEvent) => {
            h = Math.max(MIN_ROW, Math.min(800, Math.round(startH + ev.clientY - startY)));
            tr.style.height = `${h}px`;
            tip.textContent = `줄 높이 ${h}px`;
            tip.style.left = `${ev.clientX + 12}px`;
            tip.style.top = `${ev.clientY + 12}px`;
          };
          const up = () => {
            document.removeEventListener('mousemove', move);
            document.removeEventListener('mouseup', up);
            tip.remove();
            view.dom.classList.remove('carev-row-dragging');
            setRowHeight(view, cell, h);
          };
          document.addEventListener('mousemove', move);
          document.addEventListener('mouseup', up);
          move(e);
          return true;
        },
      },
    },
  });
}
