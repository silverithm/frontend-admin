import { Extension } from '@tiptap/core';
import { Plugin, PluginKey } from '@tiptap/pm/state';

export interface HeaderProtectOptions {
  /** 막았을 때 알림 */
  onBlocked?: () => void;
}

declare module '@tiptap/core' {
  interface Storage {
    docHeaderProtect: { enabled: boolean };
    tableExtras: { noRowDrag: boolean };
  }
}

const key = new PluginKey('docHeaderProtect');

/** 표마다 머리칸(th) 글을 차례대로 모은 것 — 이게 줄어들거나 바뀌면 머리칸이 고쳐진 것이다 */
export function headerSignature(doc: any): string[][] {
  const out: string[][] = [];
  doc.descendants((node: any) => {
    if (node.type.name === 'table') {
      const heads: string[] = [];
      node.descendants((n: any) => {
        if (n.type.name === 'tableHeader') {
          heads.push(n.textContent);
          return false;
        }
        return true;
      });
      out.push(heads);
      return false;
    }
    return true;
  });
  return out;
}

/** 옛 표 목록이 새 표 목록의 '순서 있는 부분'으로 그대로 남아 있는가(새 표를 더하는 건 허용) */
export function headersPreserved(before: string[][], after: string[][]): boolean {
  let j = 0;
  for (const b of before) {
    if (b.length === 0) continue; // 머리칸 없는 표는 보호 대상이 아니다
    let found = false;
    while (j < after.length) {
      const a = after[j++];
      if (a.length === b.length && a.every((t, i) => t === b[i])) {
        found = true;
        break;
      }
    }
    if (!found) return false;
  }
  return true;
}

/**
 * 머리칸·표 구조 보호 — 쓰기 화면에서 직원이 양식의 머리칸 글을 고치거나,
 * 머리칸이 든 줄·칸·표를 지우지 못하게 한다(실수 방지 수준, 보안 잠금은 아님).
 * 켜고 끄기: editor.storage.docHeaderProtect.enabled
 */
export const HeaderProtect = Extension.create<HeaderProtectOptions>({
  name: 'docHeaderProtect',
  addOptions() {
    return {};
  },
  addStorage() {
    return { enabled: false };
  },
  addProseMirrorPlugins() {
    const storage = this.storage;
    const options = this.options;
    return [
      new Plugin({
        key,
        filterTransaction(tr, state) {
          if (!storage.enabled || !tr.docChanged || tr.getMeta('docProtectBypass')) return true;
          const ok = headersPreserved(headerSignature(state.doc), headerSignature(tr.doc));
          if (!ok) options.onBlocked?.();
          return ok;
        },
      }),
    ];
  },
});
