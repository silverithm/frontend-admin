import { mergeAttributes, Node } from '@tiptap/core';

declare module '@tiptap/core' {
  interface Commands<ReturnType> {
    pageBreak: { setPageBreak: () => ReturnType };
  }
}

/** 수동 쪽 나누기 — <div data-pagebreak="1">. 인쇄에서 이 줄부터 새 쪽. */
export const PageBreak = Node.create({
  name: 'pageBreak',
  group: 'block',
  atom: true,
  selectable: true,
  draggable: true,
  parseHTML: () => [{ tag: 'div[data-pagebreak]' }],
  renderHTML: ({ HTMLAttributes }) => ['div', mergeAttributes(HTMLAttributes, { 'data-pagebreak': '1' })],
  addCommands() {
    return { setPageBreak: () => ({ chain }) => chain().insertContent({ type: this.name }).run() };
  },
  addNodeView() {
    return () => {
      const dom = document.createElement('div');
      dom.setAttribute('data-pagebreak', '1');
      dom.className = 'carev-pagebreak';
      dom.contentEditable = 'false';
      dom.innerHTML = '<span>쪽 나누기</span>';
      return { dom };
    };
  },
});
