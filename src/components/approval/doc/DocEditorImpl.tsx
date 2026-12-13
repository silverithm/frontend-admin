'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Extension, type Editor } from '@tiptap/core';
import { EditorContent, useEditor } from '@tiptap/react';
import StarterKit from '@tiptap/starter-kit';
import { TextStyleKit } from '@tiptap/extension-text-style';
import Highlight from '@tiptap/extension-highlight';
import TextAlign from '@tiptap/extension-text-align';
import Placeholder from '@tiptap/extension-placeholder';
import { TableKit } from '@tiptap/extension-table';
import { A4, pageBodyHeight, type DocOrientation } from '@/lib/approvalDoc/docConfig';
import { TableExtras } from './extensions/TableExtras';
import { Indent } from './extensions/Indent';
import { PageBreak } from './extensions/PageBreak';
import { DocImage } from './extensions/DocImage';
import { FieldNode, collectFields, type FieldAttrs, type FieldMode } from './extensions/FieldNode';
import { FindReplace } from './extensions/FindReplace';
import { HeaderProtect } from './extensions/HeaderProtect';
import { cleanPastedHtml } from './cleanPaste';
import { sanitizeDocHtml } from './docSanitize';
import { canAddImage, compressImage } from './docImageUtils';
import { DocToolbar } from './ui/DocToolbar';
import { FindBar } from './ui/FindBar';
import { FieldPanel } from './ui/FieldPanel';
import { TableContextMenu, TableEdgeHandles, TableSelectionBubble } from './ui/TableMenus';
import '@/styles/approvalDoc.css';

export type DocEditMode = 'builder' | 'fill' | 'view';

export interface DocEditorProps {
  html: string;
  /** builder: 양식 만들기 · fill: 기안 쓰기 · view: 읽기만 */
  mode: DocEditMode;
  orientation?: DocOrientation;
  /** 쓰기 화면에서 머리칸·표 구조를 지키기 */
  protectHeaders?: boolean;
  /** 앱 웹뷰 — 키보드 위 고정 도구줄, 열 폭·줄 높이 끌기 끔 */
  embedded?: boolean;
  /** 전체 화면 작업 공간 안 — 도구줄을 위에 붙이고 종이를 회색 바탕 가운데 둔다 */
  workspace?: boolean;
  placeholder?: string;
  minHeight?: number;
  onChange?: (html: string) => void;
  onReady?: (editor: Editor) => void;
  /** 앱에서 날짜 칸을 눌렀을 때 앱 달력을 부르는 연결. true 를 돌려주면 웹 기본 달력은 열지 않는다. */
  onPickDate?: (key: string, value: string) => boolean;
  onNotice?: (text: string) => void;
}

const StrikeShortcut = Extension.create({
  name: 'strikeShortcut',
  // 구글 문서식 Ctrl+Shift+X 도 취소선 (기본은 Ctrl+Shift+S)
  addKeyboardShortcuts: () => ({ 'Mod-Shift-x': ({ editor }) => editor.commands.toggleStrike() }),
});

function todayText(): string {
  const d = new Date();
  return `${d.getFullYear()}. ${d.getMonth() + 1}. ${d.getDate()}.`;
}

export default function DocEditorImpl({
  html, mode, orientation = 'portrait', protectHeaders = false, embedded = false, workspace = false, placeholder, minHeight = 420,
  onChange, onReady, onPickDate, onNotice,
}: DocEditorProps) {
  const readOnly = mode === 'view';
  const [notice, setNotice] = useState<string | null>(null);
  const [findOpen, setFindOpen] = useState<null | { replace: boolean }>(null);
  const [selectedField, setSelectedField] = useState<{ attrs: FieldAttrs; pos: number } | null>(null);
  const [guides, setGuides] = useState<number[]>([]);
  const [kb, setKb] = useState(0);
  const hostRef = useRef<HTMLDivElement>(null);
  const lastHtml = useRef<string>('');
  const fileInput = useRef<HTMLInputElement>(null);
  const noticeTimer = useRef<number | null>(null);

  const say = useCallback((text: string) => {
    setNotice(text);
    onNotice?.(text);
    if (noticeTimer.current) window.clearTimeout(noticeTimer.current);
    noticeTimer.current = window.setTimeout(() => setNotice(null), 4000);
  }, [onNotice]);

  // 터치 기기에서는 열 폭 끌기를 끈다(손가락 스크롤과 겹침)
  const coarse = useMemo(() => embedded || (typeof window !== 'undefined' && window.matchMedia?.('(pointer: coarse)').matches), [embedded]);
  const cbRef = useRef({ say, onChange, onPickDate });
  cbRef.current = { say, onChange, onPickDate };

  const insertImageFiles = useCallback(async (editor: Editor, files: File[]) => {
    for (const file of files) {
      const res = await compressImage(file);
      if (!res.ok) { cbRef.current.say(res.reason); continue; }
      const why = canAddImage(editor.getHTML(), res.bytes);
      if (why) { cbRef.current.say(why); break; }
      editor.chain().focus().insertDocImage({ src: res.dataUrl, alt: file.name.replace(/\.[^.]+$/, '').slice(0, 100) }).run();
    }
  }, []);

  const editor = useEditor({
    immediatelyRender: false,
    editable: !readOnly,
    content: sanitizeDocHtml(html),
    extensions: [
      StarterKit.configure({ link: false }),
      TextStyleKit,
      Highlight.configure({ multicolor: true }),
      TextAlign.configure({ types: ['paragraph', 'heading'] }),
      TableKit.configure({ table: { resizable: !coarse, lastColumnResizable: true, allowTableNodeSelection: true } }),
      TableExtras,
      Indent,
      PageBreak,
      DocImage,
      FieldNode.configure({
        mode: (mode === 'view' ? 'view' : mode) as FieldMode,
        onSelect: (attrs, pos) => setSelectedField({ attrs, pos }),
        onPickDate: (k, v) => cbRef.current.onPickDate?.(k, v) ?? false,
      }),
      FindReplace,
      HeaderProtect.configure({ onBlocked: () => cbRef.current.say('양식의 머리칸·표 모양은 고칠 수 없어요.') }),
      StrikeShortcut,
      Placeholder.configure({ placeholder: placeholder ?? (mode === 'builder' ? '여기에 양식을 만들어 주세요. 표를 넣고 칸을 채워 보세요.' : '내용을 써 주세요.') }),
    ],
    editorProps: {
      attributes: { class: 'carev-doc v1 carev-doc-body', 'aria-label': '문서 본문', spellcheck: 'false' },
      transformPastedHTML: cleanPastedHtml,
      handlePaste: (_view, event) => {
        // 엑셀·워드의 표 복사는 표 그림이 함께 오므로, 글(html)이 있으면 그림 대신 글 붙여넣기에 맡긴다
        if ((event.clipboardData?.getData('text/html') ?? '').trim()) return false;
        const files = Array.from(event.clipboardData?.files ?? []).filter((f) => f.type.startsWith('image/'));
        if (files.length === 0 || !editorRef.current || !editorRef.current.isEditable) return false;
        void insertImageFiles(editorRef.current, files);
        return true;
      },
      handleDrop: (_view, event) => {
        const files = Array.from((event as DragEvent).dataTransfer?.files ?? []).filter((f) => f.type.startsWith('image/'));
        if (files.length === 0 || !editorRef.current) return false;
        event.preventDefault();
        if (!editorRef.current.isEditable) return true;
        void insertImageFiles(editorRef.current, files);
        return true;
      },
      handleKeyDown: (_view, event) => {
        const mod = event.ctrlKey || event.metaKey;
        if (mod && !event.shiftKey && !event.altKey && (event.key === 'f' || event.key === 'F')) { event.preventDefault(); setFindOpen({ replace: false }); return true; }
        if (mod && !event.shiftKey && !event.altKey && (event.key === 'h' || event.key === 'H') && !readOnly) { event.preventDefault(); setFindOpen({ replace: true }); return true; }
        return false;
      },
    },
    onUpdate: ({ editor: ed }) => {
      const out = ed.getHTML();
      lastHtml.current = out;
      cbRef.current.onChange?.(out);
    },
  });
  const editorRef = useRef<Editor | null>(null);
  editorRef.current = editor;

  // 열어 둔 채우기 칸 설정 창이 가리키는 자리는 글을 고칠 때마다 따라 옮긴다
  useEffect(() => {
    if (!editor) return;
    const follow = ({ transaction }: { transaction: { docChanged: boolean; mapping: { map: (n: number) => number } } }) => {
      if (!transaction.docChanged) return;
      setSelectedField((cur) => {
        if (!cur) return cur;
        const pos = transaction.mapping.map(cur.pos);
        const node = editor.state.doc.nodeAt(pos);
        return node && node.type.name === 'carevField' ? { ...cur, pos } : null;
      });
    };
    editor.on('transaction', follow);
    return () => { editor.off('transaction', follow); };
  }, [editor]);

  // 준비되면 알리고 머리칸 보호를 켠다 (처음 내용을 넣은 뒤에 켜야 불러오기가 막히지 않는다)
  useEffect(() => {
    if (!editor) return;
    lastHtml.current = editor.getHTML();
    editor.storage.docHeaderProtect.enabled = mode === 'fill' && protectHeaders;
    editor.storage.tableExtras.noRowDrag = coarse;
    onReady?.(editor);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [editor]);
  useEffect(() => {
    if (editor) editor.storage.docHeaderProtect.enabled = mode === 'fill' && protectHeaders;
  }, [editor, mode, protectHeaders]);

  // 바깥에서 본문이 바뀌면(다른 문서 열기·충돌 후 불러오기 등) 편집기에 반영
  useEffect(() => {
    if (!editor) return;
    // 방금 편집기가 올려 보낸 본문이 그대로 돌아온 것 — 다시 넣으면 커서·조합이 깨진다
    if (html === lastHtml.current) return;
    const clean = sanitizeDocHtml(html);
    if (clean === lastHtml.current) return;
    const was = editor.storage.docHeaderProtect.enabled;
    editor.storage.docHeaderProtect.enabled = false;
    editor.commands.setContent(clean, { emitUpdate: false });
    editor.storage.docHeaderProtect.enabled = was;
    lastHtml.current = editor.getHTML();
  }, [editor, html]);

  useEffect(() => { editor?.setEditable(!readOnly); }, [editor, readOnly]);

  // A4 경계선 — 쪽 높이마다 한 줄
  useEffect(() => {
    if (!editor || readOnly) { setGuides([]); return; }
    const step = pageBodyHeight(orientation);
    const update = () => {
      const h = (editor.view.dom as HTMLElement).scrollHeight;
      const n = Math.max(0, Math.ceil(h / step) - 1);
      setGuides((prev) => (prev.length === n ? prev : Array.from({ length: n }, (_, i) => (i + 1) * step)));
    };
    update();
    editor.on('transaction', update);
    const ro = new ResizeObserver(update);
    ro.observe(editor.view.dom);
    return () => { editor.off('transaction', update); ro.disconnect(); };
  }, [editor, readOnly, orientation]);

  // 앱 웹뷰: 키보드가 올라오면 도구줄을 키보드 위에 붙인다
  useEffect(() => {
    if (!embedded || typeof window === 'undefined' || !window.visualViewport) return;
    const vv = window.visualViewport;
    const on = () => setKb(Math.max(0, window.innerHeight - vv.height - vv.offsetTop));
    on();
    vv.addEventListener('resize', on);
    vv.addEventListener('scroll', on);
    return () => { vv.removeEventListener('resize', on); vv.removeEventListener('scroll', on); };
  }, [embedded]);

  const groups = useMemo(() => {
    if (!editor) return [] as string[];
    return Array.from(new Set(collectFields(editor.state.doc).map((f) => f.attrs.group).filter(Boolean) as string[]));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [editor, editor?.state.doc]);

  if (!editor) return <div className="carev-doc-loading" aria-busy>편집기를 불러오는 중이에요…</div>;

  const pageWidth = orientation === 'landscape' ? A4.landscape.width : A4.portrait.width;
  return (
    <div
      className={`carev-doc-editor is-${mode}${embedded ? ' is-embedded' : ''}${workspace ? ' is-workspace' : ''}`}
      style={{ ['--carev-kb' as string]: `${kb}px`, ['--carev-page-w' as string]: `${pageWidth}px` }}
    >
      {!readOnly && (
        <div className={embedded ? 'carev-toolbar-dock' : 'carev-toolbar-sticky'}>
          <DocToolbar
            editor={editor} mode={mode === 'builder' ? 'builder' : 'fill'} embedded={embedded}
            onFind={(replace) => setFindOpen({ replace })}
            onPickImage={() => fileInput.current?.click()}
            onToday={todayText}
          />
          {findOpen && <FindBar editor={editor} withReplace={findOpen.replace} onClose={() => { setFindOpen(null); editor.commands.focus(); }} />}
        </div>
      )}
      {readOnly && findOpen && <FindBar editor={editor} withReplace={false} onClose={() => setFindOpen(null)} />}
      {notice && <div className="carev-doc-notice" role="status">{notice}</div>}
      <div className="carev-doc-main">
        <div className="carev-doc-paper" ref={hostRef} style={{ minHeight: workspace ? Math.max(minHeight, A4[orientation].height) : minHeight }}>
          <EditorContent editor={editor} />
          {guides.map((top, i) => (
            <div key={top} className="carev-a4-guide" style={{ top: top + A4.margin * 0 }} aria-hidden>
              <span>{i + 1}쪽 끝</span>
            </div>
          ))}
          {!readOnly && !embedded && <TableEdgeHandles editor={editor} host={hostRef} />}
        </div>
        {mode === 'builder' && selectedField && (
          <FieldPanel
            attrs={selectedField.attrs}
            groups={groups}
            onChange={(patch) => {
              editor.chain().updateFieldAt(selectedField.pos, patch).run();
              setSelectedField({ ...selectedField, attrs: { ...selectedField.attrs, ...patch } });
            }}
            onDelete={() => {
              editor.chain().focus().setNodeSelection(selectedField.pos).deleteSelection().run();
              setSelectedField(null);
            }}
            onClose={() => setSelectedField(null)}
          />
        )}
      </div>
      {!readOnly && <TableContextMenu editor={editor} canEditStructure />}
      {!readOnly && <TableSelectionBubble editor={editor} />}
      <input
        ref={fileInput} type="file" accept="image/*" multiple hidden
        onChange={(e) => {
          const files = Array.from(e.target.files ?? []);
          e.target.value = '';
          if (files.length) void insertImageFiles(editor, files);
        }}
      />
    </div>
  );
}
