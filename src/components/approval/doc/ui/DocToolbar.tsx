'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import type { Editor } from '@tiptap/core';
import {
  IconAlignCenter, IconAlignJustified, IconAlignLeft, IconAlignRight, IconArrowBackUp, IconArrowForwardUp,
  IconBold, IconForms, IconHighlight, 
  IconItalic, IconLineHeight, IconList, IconListNumbers, IconPalette, IconPhoto, 
  IconStrikethrough, IconTable, IconUnderline,
} from '@tabler/icons-react';
import {
  FIELD_KEYS, FIELD_TYPE_LABEL, FONT_SIZES, HIGHLIGHT_COLORS, LINE_HEIGHTS, SYMBOLS, TEXT_COLORS, type FieldType,
} from '@/lib/approvalDoc/docConfig';
import { Popover } from './Popover';
import { TableGridPicker } from './TableGridPicker';
import { BorderPanel } from './TableMenus';
import { currentCellAttr, inTable, setAllCells, setCells, setTableAttr } from '../tableOps';

export interface ToolbarProps {
  editor: Editor;
  mode: 'builder' | 'fill';
  /** 앱 웹뷰·좁은 화면 — 표 안에서는 도구줄이 '표' 모드로 바뀐다 */
  embedded: boolean;
  onFind: (replace: boolean) => void;
  onPickImage: () => void;
  onToday: () => string;
}

type Pop = null | 'more' | 'color' | 'hl' | 'table' | 'symbol' | 'field' | 'lh' | 'border' | 'cellcolor' | 'link';

const newKey = () => `f_${Math.random().toString(36).slice(2, 8)}`;

export function DocToolbar({ editor, mode, embedded, onFind, onPickImage, onToday }: ToolbarProps) {
  const [pop, setPop] = useState<Pop>(null);
  const [, force] = useState(0);
  const root = useRef<HTMLDivElement>(null);
  const toggle = (p: Pop) => setPop((cur) => (cur === p ? null : p));
  const close = useCallback(() => setPop(null), []);
  const c = () => editor.chain().focus();

  useEffect(() => {
    const on = () => force((n) => n + 1);
    editor.on('transaction', on);
    return () => { editor.off('transaction', on); };
  }, [editor]);

  const A = (name: string, attrs?: Record<string, unknown>) => editor.isActive(name, attrs);
  const btn = (label: string, icon: React.ReactNode, run: () => unknown, active?: boolean, extra?: { disabled?: boolean; trigger?: boolean; text?: string; pop?: Pop }) => (
    <button
      type="button" className={`carev-tb${active ? ' is-on' : ''}`} title={label} aria-label={label} aria-pressed={extra?.trigger ? undefined : active}
      disabled={extra?.disabled} data-popover-trigger={extra?.trigger ? '' : undefined}
      aria-haspopup={extra?.trigger ? (extra.pop === 'more' ? 'menu' : 'dialog') : undefined} aria-expanded={extra?.trigger ? (pop === extra.pop || (extra.pop === 'more' && pop === 'symbol')) : undefined}
      onMouseDown={(e) => e.preventDefault()} onClick={() => run()}
    >{icon}{extra?.text && <span className="carev-tb-lbl">{extra.text}</span>}</button>
  );
  const sep = <span className="carev-tb-sep" aria-hidden />;
  const sizeNow = parseInt(String(editor.getAttributes('textStyle').fontSize || '').replace('pt', ''), 10);
  const lhNow = String(editor.getAttributes('paragraph').lineHeight || editor.getAttributes('textStyle').lineHeight || '');
  const tableOn = inTable(editor);
  useEffect(() => { if (!tableOn && (pop === 'border' || pop === 'cellcolor')) setPop(null); }, [tableOn, pop]);
  const sz = 18;

  return (
    <div className="carev-toolbar-wrap" ref={root}>
      <div className="carev-toolbar" role="toolbar" aria-label="글 서식">
        {btn('되돌리기 (Ctrl+Z)', <IconArrowBackUp size={sz} />, () => c().undo().run(), false, { disabled: !editor.can().undo() })}
        {btn('다시 하기 (Ctrl+Shift+Z)', <IconArrowForwardUp size={sz} />, () => c().redo().run(), false, { disabled: !editor.can().redo() })}
        {sep}
        <select className="carev-tb-select" aria-label="글자 크기" value={Number.isFinite(sizeNow) ? sizeNow : ''} onChange={(e) => c().setFontSize(`${e.target.value}pt`).run()}>
          <option value="" disabled>크기</option>
          {FONT_SIZES.map((s) => <option key={s} value={s}>{s}pt</option>)}
        </select>
        <span className="carev-tb-pos">
          {btn('줄 간격', <IconLineHeight size={sz} />, () => toggle('lh'), false, { trigger: true, pop: 'lh' })}
          <Popover open={pop === 'lh'} onClose={close}>
            <div className="carev-menu-title">줄 간격</div>
            {LINE_HEIGHTS.map((l) => (
              <button key={l.value} type="button" className={`carev-menu-item${lhNow === l.value ? ' is-on' : ''}`} onClick={() => { c().setLineHeight(l.value).run(); close(); }}>{l.label}</button>
            ))}
          </Popover>
        </span>
        {sep}
        {btn('굵게 (Ctrl+B)', <IconBold size={sz} />, () => c().toggleBold().run(), A('bold'))}
        {btn('기울임 (Ctrl+I)', <IconItalic size={sz} />, () => c().toggleItalic().run(), A('italic'))}
        {btn('밑줄 (Ctrl+U)', <IconUnderline size={sz} />, () => c().toggleUnderline().run(), A('underline'))}
        {btn('취소선 (Ctrl+Shift+S)', <IconStrikethrough size={sz} />, () => c().toggleStrike().run(), A('strike'))}
        {sep}
        <span className="carev-tb-pos">
          {btn('글자색', <IconPalette size={sz} />, () => toggle('color'), false, { trigger: true, pop: 'color' })}
          <Popover open={pop === 'color'} onClose={close}>
            <div className="carev-menu-title">글자색</div>
            <div className="carev-menu-swatches">
              {TEXT_COLORS.map((col) => <button key={col} type="button" className="carev-swatch" style={{ background: col }} aria-label={`글자색 ${col}`} onClick={() => { c().setColor(col).run(); close(); }} />)}
              <button type="button" className="carev-swatch is-none" aria-label="글자색 기본으로" onClick={() => { c().unsetColor().run(); close(); }}>∅</button>
            </div>
          </Popover>
        </span>
        <span className="carev-tb-pos">
          {btn('형광펜', <IconHighlight size={sz} />, () => toggle('hl'), A('highlight'), { trigger: true, pop: 'hl' })}
          <Popover open={pop === 'hl'} onClose={close}>
            <div className="carev-menu-title">형광펜</div>
            <div className="carev-menu-swatches">
              {HIGHLIGHT_COLORS.map((col) => <button key={col} type="button" className="carev-swatch" style={{ background: col }} aria-label={`형광펜 ${col}`} onClick={() => { c().setHighlight({ color: col }).run(); close(); }} />)}
              <button type="button" className="carev-swatch is-none" aria-label="형광펜 없애기" onClick={() => { c().unsetHighlight().run(); close(); }}>∅</button>
            </div>
          </Popover>
        </span>
        {sep}
        {btn('왼쪽 정렬', <IconAlignLeft size={sz} />, () => c().setTextAlign('left').run(), A('paragraph', { textAlign: 'left' }))}
        {btn('가운데 정렬', <IconAlignCenter size={sz} />, () => c().setTextAlign('center').run(), A('paragraph', { textAlign: 'center' }))}
        {btn('오른쪽 정렬', <IconAlignRight size={sz} />, () => c().setTextAlign('right').run(), A('paragraph', { textAlign: 'right' }))}
        {btn('양쪽 맞춤', <IconAlignJustified size={sz} />, () => c().setTextAlign('justify').run(), A('paragraph', { textAlign: 'justify' }))}
        {sep}
        {btn('글머리 기호', <IconList size={sz} />, () => c().toggleBulletList().run(), A('bulletList'))}
        {btn('번호 목록', <IconListNumbers size={sz} />, () => c().toggleOrderedList().run(), A('orderedList'))}
        {sep}
        <span className="carev-tb-pos">
          {btn('표 넣기', <IconTable size={sz} />, () => toggle('table'), tableOn, { trigger: true, pop: 'table', text: '표' })}
          <Popover open={pop === 'table'} onClose={close}>
            <TableGridPicker onPick={(r, cc, h) => { c().insertTable({ rows: r, cols: cc, withHeaderRow: h }).run(); close(); }} />
          </Popover>
        </span>
        {btn('사진 넣기', <IconPhoto size={sz} />, onPickImage, false, { text: '사진' })}
        {sep}
        <span className="carev-tb-pos">
          {btn('더 보기', <span className="carev-tb-text" aria-hidden>⋯</span>, () => toggle('more'), false, { trigger: true, pop: 'more', text: '더 보기' })}
          <Popover open={pop === 'more'} onClose={close} align="right" menu>
            <div className="carev-menu-title">넣기</div>
            <button type="button" role="menuitem" className="carev-menu-item" onClick={() => { c().insertContent(onToday()).run(); close(); }}>오늘 날짜</button>
            <button type="button" role="menuitem" className="carev-menu-item" onClick={() => { c().setHorizontalRule().run(); close(); }}>구분선</button>
            <button type="button" role="menuitem" className="carev-menu-item" onClick={() => { c().setPageBreak().run(); close(); }}>쪽 나누기</button>
            <button type="button" role="menuitem" className="carev-menu-item" onClick={() => setPop('symbol')}>기호 ※ …</button>
            <div className="carev-menu-title">글 모양</div>
            <button type="button" role="menuitem" className="carev-menu-item" onClick={() => { c().indentLess().run(); close(); }}>내어쓰기 (Shift+Tab)</button>
            <button type="button" role="menuitem" className="carev-menu-item" onClick={() => { c().indentMore().run(); close(); }}>들여쓰기 (Tab)</button>
            <button type="button" role="menuitem" className="carev-menu-item" onClick={() => { c().unsetAllMarks().clearNodes().run(); close(); }}>서식 지우기</button>
            <div className="carev-menu-title">찾기</div>
            <button type="button" role="menuitem" className="carev-menu-item" onClick={() => { onFind(false); close(); }}>찾기·바꾸기 (Ctrl+F)</button>
          </Popover>
          <Popover open={pop === 'symbol'} onClose={close} align="right">
            <div className="carev-menu-title">기호</div>
            <div className="carev-menu-swatches">
              {SYMBOLS.map((sy) => <button key={sy} type="button" className="carev-sym" onClick={() => { c().insertContent(sy).run(); close(); }}>{sy}</button>)}
            </div>
          </Popover>
        </span>
        {mode === 'builder' && (
          <>
            {sep}
            <span className="carev-tb-pos">
              {btn('채울 칸 넣기', <IconForms size={sz} />, () => toggle('field'), false, { trigger: true, pop: 'field', text: '채울 칸' })}
              <Popover open={pop === 'field'} onClose={close}>
                <div className="carev-menu-title">채울 칸 넣기</div>
                {(Object.keys(FIELD_TYPE_LABEL) as FieldType[]).map((t) => (
                  <button
                    key={t} type="button" className="carev-menu-item"
                    onClick={() => { c().insertField({ type: t, key: newKey(), label: FIELD_TYPE_LABEL[t] }).run(); close(); }}
                  >{FIELD_TYPE_LABEL[t]} 칸</button>
                ))}
              </Popover>
            </span>
          </>
        )}
      </div>

      {tableOn && (
        <div className="carev-toolbar carev-toolbar-table" role="toolbar" aria-label="표 도구" onMouseDown={(e) => { if (!(e.target as HTMLElement).closest('input,select,textarea')) e.preventDefault(); }}>
          <strong className="carev-tb-label">표</strong>
          {embedded ? (
            <>
              <button type="button" className="carev-tb-btn" onClick={() => c().addRowAfter().run()}>줄 ＋</button>
              <button type="button" className="carev-tb-btn" onClick={() => c().deleteRow().run()}>줄 －</button>
              <button type="button" className="carev-tb-btn" onClick={() => c().addColumnAfter().run()}>칸 ＋</button>
              <button type="button" className="carev-tb-btn" onClick={() => c().deleteColumn().run()}>칸 －</button>
              <button type="button" className="carev-tb-btn" onClick={() => c().mergeCells().run()} disabled={!editor.can().mergeCells()}>셀 합치기</button>
              <button type="button" className="carev-tb-btn" onClick={() => c().splitCell().run()} disabled={!editor.can().splitCell()}>셀 나누기</button>
              <button type="button" className="carev-tb-btn" onClick={() => setCells(editor, { bg: '#f1f1f1' })}>회색 칸</button>
              <button type="button" className="carev-tb-btn" onClick={() => setCells(editor, { bg: null })}>색 없애기</button>
              <button type="button" className="carev-tb-btn" onClick={() => setCells(editor, { va: 'middle' })}>세로 가운데</button>
              <button type="button" className="carev-tb-btn" onClick={() => rowHeight(editor, 12)}>줄 높이 ＋</button>
              <button type="button" className="carev-tb-btn" onClick={() => rowHeight(editor, -12)}>줄 높이 －</button>
              <button type="button" className="carev-tb-btn is-danger" onClick={() => c().deleteTable().run()}>표 지우기</button>
            </>
          ) : (
            <>
              <span className="carev-tb-hint">표 안에서 오른쪽 클릭하면 줄·칸·셀 메뉴가 나와요</span>
              <span className="carev-tb-pos">
                <button type="button" className="carev-tb-btn" data-popover-trigger aria-haspopup="dialog" aria-expanded={pop === 'cellcolor'} onClick={() => toggle('cellcolor')}>셀 색</button>
                <Popover open={pop === 'cellcolor'} onClose={close}>
                  <div className="carev-menu-swatches">
                    {['#fef3c7', '#dcfce7', '#dbeafe', '#fce7f3', '#e5e7eb', '#f1f1f1'].map((col) => (
                      <button key={col} type="button" className="carev-swatch" style={{ background: col }} aria-label={`셀 배경색 ${col}`} onClick={() => { setCells(editor, { bg: col }); close(); }} />
                    ))}
                    <button type="button" className="carev-swatch is-none" aria-label="배경색 없애기" onClick={() => { setCells(editor, { bg: null }); close(); }}>∅</button>
                  </div>
                </Popover>
              </span>
              <span className="carev-tb-pos">
                <button type="button" className="carev-tb-btn" data-popover-trigger aria-haspopup="dialog" aria-expanded={pop === 'border'} onClick={() => toggle('border')}>테두리</button>
                <Popover open={pop === 'border'} onClose={close}><BorderPanel editor={editor} /></Popover>
              </span>
              <button type="button" className="carev-tb-btn" onClick={() => c().mergeCells().run()} disabled={!editor.can().mergeCells()}>셀 합치기</button>
              <button type="button" className="carev-tb-btn" onClick={() => c().splitCell().run()} disabled={!editor.can().splitCell()}>셀 나누기</button>
            </>
          )}
          {mode === 'builder' && <ConnectKey editor={editor} />}
        </div>
      )}
    </div>
  );
}

/** 줄 높이를 12px 씩 (앱처럼 끌기가 어려운 곳) */
function rowHeight(editor: Editor, delta: number) {
  const { $from } = editor.state.selection;
  for (let d = $from.depth; d > 0; d--) {
    const n = $from.node(d);
    if (n.type.name === 'tableRow') {
      const dom = editor.view.nodeDOM($from.before(d)) as HTMLElement | null;
      const cur = Number(n.attrs.rh) || Math.round(dom?.getBoundingClientRect().height || 40);
      const next = Math.max(16, Math.min(800, cur + delta));
      editor.view.dispatch(editor.state.tr.setNodeMarkup($from.before(d), undefined, { ...n.attrs, rh: next }));
      return;
    }
  }
}

/** 양식 만들기에서 셀에 회의록 연동 키를 다는 선택 */
function ConnectKey({ editor }: { editor: Editor }) {
  const cur = (currentCellAttr(editor, 'fieldKey') as string | null) ?? '';
  return (
    <label className="carev-tb-key">
      <span>회의록 연동</span>
      <select value={cur} onChange={(e) => setCells(editor, { fieldKey: e.target.value || null })} aria-label="회의록 연동 키">
        <option value="">안 함</option>
        {FIELD_KEYS.map((k) => <option key={k.key} value={k.key}>{k.label}</option>)}
      </select>
    </label>
  );
}

export { setAllCells, setTableAttr };
