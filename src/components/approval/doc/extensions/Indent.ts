import { Extension } from '@tiptap/core';

const MAX_INDENT = 8;

declare module '@tiptap/core' {
  interface Commands<ReturnType> {
    docIndent: {
      /** 문단 들여쓰기 한 단계(목록 안이면 목록 단계) */
      indentMore: () => ReturnType;
      indentLess: () => ReturnType;
    };
  }
}

/** 문단 들여쓰기 — data-indent(0~8) 와 margin-left 로 저장 */
export const Indent = Extension.create({
  name: 'docIndent',

  addGlobalAttributes() {
    return [
      {
        types: ['paragraph', 'heading'],
        attributes: {
          indent: {
            default: 0,
            parseHTML: (el: HTMLElement) => {
              const n = parseInt(el.getAttribute('data-indent') || '0', 10);
              return Number.isFinite(n) ? Math.max(0, Math.min(MAX_INDENT, n)) : 0;
            },
            renderHTML: (a: Record<string, unknown>) => {
              const n = Number(a.indent) || 0;
              return n > 0 ? { 'data-indent': n, style: `margin-left:${n * 2}em` } : {};
            },
          },
        },
      },
    ];
  },

  addCommands() {
    const change = (delta: number) =>
      ({ state, dispatch, commands }: any) => {
        const { $from } = state.selection;
        // 목록 안: 목록 단계 이동
        for (let d = $from.depth; d > 0; d--) {
          if ($from.node(d).type.name === 'listItem') return delta > 0 ? commands.sinkListItem('listItem') : commands.liftListItem('listItem');
        }
        let changed = false;
        const tr = state.tr;
        state.doc.nodesBetween(state.selection.from, state.selection.to, (node: any, pos: number) => {
          if (node.type.name !== 'paragraph' && node.type.name !== 'heading') return;
          const next = Math.max(0, Math.min(MAX_INDENT, (node.attrs.indent || 0) + delta));
          if (next !== (node.attrs.indent || 0)) {
            tr.setNodeMarkup(pos, undefined, { ...node.attrs, indent: next });
            changed = true;
          }
        });
        if (changed && dispatch) dispatch(tr);
        return changed;
      };
    return { indentMore: () => change(1), indentLess: () => change(-1) };
  },

  addKeyboardShortcuts() {
    return {
      // 표 칸·목록 안의 Tab 은 각자의 동작이 먼저 처리한다. 여기 오는 건 일반 문단일 때뿐.
      Tab: () => {
        const { $from } = this.editor.state.selection;
        for (let d = $from.depth; d > 0; d--) {
          const n = $from.node(d).type.name;
          if (n === 'tableCell' || n === 'tableHeader' || n === 'listItem') return false;
        }
        return this.editor.commands.indentMore();
      },
      'Shift-Tab': () => {
        const { $from } = this.editor.state.selection;
        for (let d = $from.depth; d > 0; d--) {
          const n = $from.node(d).type.name;
          if (n === 'tableCell' || n === 'tableHeader' || n === 'listItem') return false;
        }
        return this.editor.commands.indentLess();
      },
    };
  },
});
