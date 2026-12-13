import { mergeAttributes, Node } from '@tiptap/core';
import { dataUriBytes } from '@/lib/approvalDoc/docStyle';
import { DOC_LIMITS } from '@/lib/approvalDoc/docConfig';

declare module '@tiptap/core' {
  interface Commands<ReturnType> {
    docImage: {
      insertDocImage: (attrs: { src: string; alt?: string; w?: number }) => ReturnType;
    };
  }
}

const DATA_URI = /^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/;

/** 본문 사진 — 서버 파일이 아니라 줄인 사진을 data: 주소로 문서 안에 직접 넣는다(앱 웹뷰·인쇄·PDF에서도 그대로 나오도록) */
export const DocImage = Node.create({
  name: 'docImage',
  group: 'inline',
  inline: true,
  atom: true,
  draggable: true,
  selectable: true,

  addAttributes() {
    return {
      src: { default: null },
      alt: { default: '' },
      w: { default: null },
    };
  },

  parseHTML() {
    return [
      {
        tag: 'img[src]',
        getAttrs: (el) => {
          const src = (el as HTMLElement).getAttribute('src') || '';
          if (!DATA_URI.test(src) || dataUriBytes(src) > DOC_LIMITS.imageBytes) return false; // 다른 주소·너무 큰 그림은 받지 않는다
          const w = parseInt((el as HTMLElement).getAttribute('data-w') || '', 10);
          return {
            src,
            alt: ((el as HTMLElement).getAttribute('alt') || '').slice(0, 100),
            w: Number.isFinite(w) && w >= 20 && w <= 1000 ? w : null,
          };
        },
      },
    ];
  },

  renderHTML({ node, HTMLAttributes }) {
    const w = node.attrs.w as number | null;
    return [
      'img',
      mergeAttributes(HTMLAttributes, {
        src: node.attrs.src,
        alt: node.attrs.alt || '',
        ...(w ? { 'data-w': String(w), style: `width:${w}px` } : {}),
      }),
    ];
  },

  addCommands() {
    return {
      insertDocImage:
        (attrs) =>
        ({ chain }) =>
          chain().insertContent({ type: this.name, attrs }).run(),
    };
  },

  addNodeView() {
    const editor = this.editor;
    return ({ node: initial, getPos }) => {
      let node = initial;
      const dom = document.createElement('span');
      dom.className = 'carev-img';
      dom.contentEditable = 'false';
      const img = document.createElement('img');
      img.draggable = false;
      dom.appendChild(img);
      const apply = () => {
        img.src = node.attrs.src;
        img.alt = node.attrs.alt || '';
        img.style.width = node.attrs.w ? `${node.attrs.w}px` : '';
      };
      apply();

      if (editor.isEditable) {
        const handle = document.createElement('i');
        handle.className = 'carev-img-handle';
        handle.title = '끌어서 크기 바꾸기';
        dom.appendChild(handle);
        handle.onmousedown = (e) => {
          e.preventDefault();
          e.stopPropagation();
          const startX = e.clientX;
          const startW = img.getBoundingClientRect().width;
          let w = Math.round(startW);
          const move = (ev: MouseEvent) => {
            w = Math.max(40, Math.min(1000, Math.round(startW + ev.clientX - startX)));
            img.style.width = `${w}px`;
          };
          const up = () => {
            document.removeEventListener('mousemove', move);
            document.removeEventListener('mouseup', up);
            const pos = getPos();
            if (typeof pos !== 'number') return;
            editor.view.dispatch(editor.state.tr.setNodeMarkup(pos, undefined, { ...node.attrs, w }));
          };
          document.addEventListener('mousemove', move);
          document.addEventListener('mouseup', up);
        };
      }
      return {
        dom,
        update(next) {
          if (next.type !== node.type) return false;
          node = next;
          apply();
          return true;
        },
        stopEvent: (e) => (e.target as HTMLElement)?.classList?.contains('carev-img-handle'),
      };
    };
  },
});
