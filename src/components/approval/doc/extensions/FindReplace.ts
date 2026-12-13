import { Extension } from '@tiptap/core';
import { Plugin, PluginKey, type EditorState } from '@tiptap/pm/state';
import { Decoration, DecorationSet } from '@tiptap/pm/view';

export interface FindMatch {
  from: number;
  to: number;
  /** 채울 칸 값 등 바꿀 수 없는 곳 */
  readonly: boolean;
}

interface FindState {
  query: string;
  caseSensitive: boolean;
  current: number;
  matches: FindMatch[];
  deco: DecorationSet;
}

export const findKey = new PluginKey<FindState>('docFind');

declare module '@tiptap/core' {
  interface Commands<ReturnType> {
    docFind: {
      setFind: (query: string, caseSensitive?: boolean) => ReturnType;
      clearFind: () => ReturnType;
      findNext: () => ReturnType;
      findPrev: () => ReturnType;
      replaceCurrent: (text: string) => ReturnType;
      replaceAll: (text: string) => ReturnType;
    };
  }
}

/** 문단 하나의 글을 이어 붙이고(서식이 달라 쪼개져도 찾도록) 위치를 되돌릴 수 있게 구간을 적어 둔다 */
export function findMatches(doc: any, query: string, caseSensitive: boolean): FindMatch[] {
  if (!query) return [];
  const needle = caseSensitive ? query : query.toLowerCase();
  const out: FindMatch[] = [];
  doc.descendants((node: any, pos: number) => {
    if (!node.isTextblock) return true;
    let text = '';
    const segs: Array<{ s: number; e: number; doc: number; field: boolean }> = [];
    node.forEach((child: any, offset: number) => {
      const docPos = pos + 1 + offset;
      if (child.isText) {
        segs.push({ s: text.length, e: text.length + child.text.length, doc: docPos, field: false });
        text += child.text;
      } else if (child.type.name === 'carevField') {
        const v = String(child.attrs.value || '');
        segs.push({ s: text.length, e: text.length + v.length, doc: docPos, field: true });
        text += v;
        // 칸과 이어진 글이 한 덩어리로 찾아지지 않도록 구분 글자를 둔다
        text += '\u0000';
      } else {
        segs.push({ s: text.length, e: text.length + 1, doc: docPos, field: true });
        text += '\u0000';
      }
    });
    const hay = caseSensitive ? text : text.toLowerCase();
    let i = 0;
    while ((i = hay.indexOf(needle, i)) !== -1) {
      const end = i + needle.length;
      const first = segs.find((g) => i >= g.s && i < g.e);
      const last = segs.find((g) => end - 1 >= g.s && end - 1 < g.e);
      if (first && last) {
        const readonly = segs.some((g) => g.field && g.s < end && g.e > i);
        const from = first.field ? first.doc : first.doc + (i - first.s);
        const to = last.field ? last.doc + 1 : last.doc + (end - last.s);
        out.push({ from, to: Math.min(to, pos + node.nodeSize - 1), readonly });
      }
      i = end;
    }
    return false;
  });
  return out;
}

function build(state: EditorState, query: string, caseSensitive: boolean, current: number): FindState {
  const matches = findMatches(state.doc, query, caseSensitive);
  const cur = matches.length ? Math.min(current, matches.length - 1) : 0;
  const deco = DecorationSet.create(
    state.doc,
    matches.map((m, idx) =>
      Decoration.inline(m.from, m.to, { class: idx === cur ? 'carev-find carev-find-current' : 'carev-find' }),
    ),
  );
  return { query, caseSensitive, current: cur, matches, deco };
}

export function getFindState(state: EditorState): FindState | undefined {
  return findKey.getState(state);
}

export const FindReplace = Extension.create({
  name: 'docFind',

  addProseMirrorPlugins() {
    return [
      new Plugin<FindState>({
        key: findKey,
        state: {
          init: (_c, state) => build(state, '', false, 0),
          apply(tr, prev, _old, newState) {
            const meta = tr.getMeta(findKey) as { query?: string; caseSensitive?: boolean; current?: number } | undefined;
            if (meta) {
              return build(newState, meta.query ?? prev.query, meta.caseSensitive ?? prev.caseSensitive, meta.current ?? prev.current);
            }
            if (tr.docChanged && prev.query) return build(newState, prev.query, prev.caseSensitive, prev.current);
            return prev;
          },
        },
        props: { decorations: (state) => findKey.getState(state)?.deco ?? DecorationSet.empty },
      }),
    ];
  },

  addCommands() {
    const go = (delta: number) =>
      ({ state, dispatch, view }: any) => {
        const st = findKey.getState(state);
        if (!st || st.matches.length === 0) return false;
        const next = (st.current + delta + st.matches.length) % st.matches.length;
        if (dispatch) {
          const m = st.matches[next];
          const tr = state.tr.setMeta(findKey, { current: next }).setSelection((state.selection.constructor as any).near(state.doc.resolve(m.from)));
          dispatch(tr.scrollIntoView());
          view?.focus?.();
        }
        return true;
      };
    return {
      setFind:
        (query, caseSensitive = false) =>
        ({ tr, dispatch }) => {
          if (dispatch) dispatch(tr.setMeta(findKey, { query, caseSensitive, current: 0 }));
          return true;
        },
      clearFind:
        () =>
        ({ tr, dispatch }) => {
          if (dispatch) dispatch(tr.setMeta(findKey, { query: '', current: 0 }));
          return true;
        },
      findNext: () => go(1),
      findPrev: () => go(-1),
      replaceCurrent:
        (text) =>
        ({ state, dispatch }) => {
          const st = findKey.getState(state);
          const m = st?.matches[st.current];
          if (!st || !m || m.readonly) return false;
          if (dispatch) dispatch(state.tr.insertText(text, m.from, m.to));
          return true;
        },
      replaceAll:
        (text) =>
        ({ state, dispatch }) => {
          const st = findKey.getState(state);
          if (!st || st.matches.length === 0) return false;
          const targets = st.matches.filter((m) => !m.readonly);
          if (targets.length === 0) return false;
          if (dispatch) {
            const tr = state.tr;
            for (let i = targets.length - 1; i >= 0; i--) tr.insertText(text, targets[i].from, targets[i].to);
            dispatch(tr);
          }
          return true;
        },
    };
  },
});
