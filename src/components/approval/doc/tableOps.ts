import type { Editor } from '@tiptap/core';
import { CellSelection, TableMap, selectedRect } from '@tiptap/pm/tables';
import type { BorderSide, BorderWidth } from '@/lib/approvalDoc/docConfig';

export type BorderPreset = 'all' | 'outer' | 'inner-none' | 'none';

/** 선택한 칸들(없으면 커서가 있는 칸 하나)의 위치 목록 */
function targetCells(editor: Editor): Array<{ pos: number; attrs: Record<string, unknown> }> {
  const { state } = editor;
  const sel = state.selection;
  const out: Array<{ pos: number; attrs: Record<string, unknown> }> = [];
  if (sel instanceof CellSelection) {
    sel.forEachCell((node, pos) => out.push({ pos, attrs: node.attrs }));
    return out;
  }
  const { $from } = sel;
  for (let d = $from.depth; d > 0; d--) {
    const n = $from.node(d);
    if (n.type.name === 'tableCell' || n.type.name === 'tableHeader') {
      out.push({ pos: $from.before(d), attrs: n.attrs });
      break;
    }
  }
  return out;
}

/** 선택한 칸 전체에 같은 속성을 준다 (null 이면 지움) */
export function setCells(editor: Editor, patch: Record<string, unknown>): boolean {
  const cells = targetCells(editor);
  if (cells.length === 0) return false;
  const { state, view } = editor;
  const tr = state.tr;
  for (const c of cells) tr.setNodeMarkup(c.pos, undefined, { ...c.attrs, ...patch });
  view.dispatch(tr);
  return true;
}

/** 표 전체에 같은 속성 */
export function setAllCells(editor: Editor, patch: Record<string, unknown>): boolean {
  const { state, view } = editor;
  const { $from } = state.selection;
  for (let d = $from.depth; d > 0; d--) {
    if ($from.node(d).type.name !== 'table') continue;
    const start = $from.start(d);
    const table = $from.node(d);
    const tr = state.tr;
    table.descendants((n, rel) => {
      if (n.type.name === 'tableCell' || n.type.name === 'tableHeader') {
        tr.setNodeMarkup(start + rel, undefined, { ...n.attrs, ...patch });
        return false;
      }
      return true;
    });
    view.dispatch(tr);
    return true;
  }
  return false;
}

/** 칸 하나의 한 변 테두리 */
export function setBorderSide(editor: Editor, side: BorderSide, width: BorderWidth | null): boolean {
  return setCells(editor, { [side]: width });
}

/** 선택한 칸들의 바깥 둘레·안쪽 선 프리셋 — 선택이 한 칸이면 그 칸 하나가 곧 '바깥'이다 */
export function applyBorderPreset(editor: Editor, preset: BorderPreset, width: BorderWidth = 'thin'): boolean {
  const { state, view } = editor;
  let rect;
  try {
    rect = selectedRect(state);
  } catch {
    return false;
  }
  const { map, table, tableStart, left, right, top, bottom } = rect;
  const tr = state.tr;
  const seen = new Set<number>();
  for (let r = top; r < bottom; r++) {
    for (let c = left; c < right; c++) {
      const idx = r * map.width + c;
      const relPos = map.map[idx];
      if (seen.has(relPos)) continue;
      seen.add(relPos);
      const cell = map.findCell(relPos);
      const node = table.nodeAt(relPos);
      if (!node) continue;
      const patch: Record<string, unknown> = {};
      const edgeTop = cell.top === top;
      const edgeBottom = cell.bottom === bottom;
      const edgeLeft = cell.left === left;
      const edgeRight = cell.right === right;
      const set = (side: BorderSide, outer: boolean) => {
        if (preset === 'all') patch[side] = width;
        else if (preset === 'none') patch[side] = 'none';
        else if (preset === 'outer') patch[side] = outer ? width : 'none';
        else patch[side] = outer ? node.attrs[side] ?? null : 'none'; // inner-none: 안쪽 선만 없앤다
      };
      set('bt', edgeTop);
      set('bb', edgeBottom);
      set('bl', edgeLeft);
      set('br', edgeRight);
      tr.setNodeMarkup(tableStart + relPos, undefined, { ...node.attrs, ...patch });
    }
  }
  view.dispatch(tr);
  return true;
}

/** 지금 커서가 든 표 노드 속성 갱신 */
export function setTableAttr(editor: Editor, patch: Record<string, unknown>): boolean {
  return editor.chain().focus().updateAttributes('table', patch).run();
}

/** 지금 선택(칸 하나 이상)에서 읽은 값 — 도구줄 표시용 */
export function currentCellAttr(editor: Editor, name: string): unknown {
  const cells = targetCells(editor);
  return cells.length ? cells[0].attrs[name] ?? null : null;
}

/** 선택이 여러 칸인가 */
export function isMultiCell(editor: Editor): boolean {
  const sel = editor.state.selection;
  return sel instanceof CellSelection && sel.ranges.length > 1;
}

/** 표 안인가 */
export function inTable(editor: Editor): boolean {
  const { $from } = editor.state.selection;
  for (let d = $from.depth; d > 0; d--) if ($from.node(d).type.name === 'table') return true;
  return false;
}

/** 줄·칸 개수 */
export function tableSize(editor: Editor): { rows: number; cols: number } | null {
  const { $from } = editor.state.selection;
  for (let d = $from.depth; d > 0; d--) {
    const n = $from.node(d);
    if (n.type.name === 'table') {
      const map = TableMap.get(n);
      return { rows: map.height, cols: map.width };
    }
  }
  return null;
}
