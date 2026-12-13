'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import type { Editor } from '@tiptap/core';
import {
  BORDER_COLORS, BORDER_LABEL, BORDER_WIDTHS, CELL_COLORS, VALIGN_LABEL,
  type BorderSide, type BorderWidth, type VAlign,
} from '@/lib/approvalDoc/docConfig';
import {
  applyBorderPreset, currentCellAttr, inTable, isMultiCell, setAllCells, setBorderSide, setCells, setTableAttr,
  type BorderPreset,
} from '../tableOps';

const SIDE_LABEL: Record<BorderSide, string> = { bt: '위', bb: '아래', bl: '왼쪽', br: '오른쪽' };

/** 셀 배경색 줄 */
function ColorRow({ editor, onDone }: { editor: Editor; onDone?: () => void }) {
  return (
    <div className="carev-menu-swatches" role="group" aria-label="셀 배경색">
      {CELL_COLORS.map((c) => (
        <button
          key={c}
          type="button"
          className="carev-swatch"
          style={{ background: c }}
          title="셀 배경색"
          aria-label={`셀 배경색 ${c}`}
          onClick={() => { setCells(editor, { bg: c }); onDone?.(); }}
        />
      ))}
      <button type="button" className="carev-swatch is-none" title="배경색 없애기" aria-label="배경색 없애기" onClick={() => { setCells(editor, { bg: null }); onDone?.(); }}>
        ∅
      </button>
    </div>
  );
}

/** 테두리 패널 — 프리셋 · 변별 굵기 · 색 */
export function BorderPanel({ editor, onDone }: { editor: Editor; onDone?: () => void }) {
  // 굵기를 바꾸면 곧바로 현재 값을 다시 읽는다 (안 그러면 고른 값이 되돌아가 보인다)
  const [, tick] = useState(0);
  useEffect(() => {
    const on = () => tick((n) => n + 1);
    editor.on('transaction', on);
    return () => { editor.off('transaction', on); };
  }, [editor]);
  const preset = (p: BorderPreset, label: string) => (
    <button type="button" className="carev-chip-btn" onClick={() => applyBorderPreset(editor, p)}>{label}</button>
  );
  const sides: BorderSide[] = ['bt', 'bb', 'bl', 'br'];
  return (
    <div className="carev-border-panel">
      <div className="carev-menu-title">테두리</div>
      <div className="carev-chip-row">
        {preset('all', '모두')}
        {preset('outer', '바깥만')}
        {preset('inner-none', '안쪽 선 없음')}
        {preset('none', '없음')}
      </div>
      {sides.map((s) => {
        const cur = (currentCellAttr(editor, s) as BorderWidth | null) ?? '';
        return (
          <label key={s} className="carev-side-row">
            <span>{SIDE_LABEL[s]}</span>
            <select value={cur} onChange={(e) => setBorderSide(editor, s, (e.target.value || null) as BorderWidth | null)} aria-label={`${SIDE_LABEL[s]} 테두리`}>
              <option value="">기본</option>
              {BORDER_WIDTHS.map((w) => <option key={w} value={w}>{BORDER_LABEL[w]}</option>)}
            </select>
          </label>
        );
      })}
      <div className="carev-menu-title">선 색</div>
      <div className="carev-menu-swatches">
        {BORDER_COLORS.map((c) => (
          <button key={c} type="button" className="carev-swatch" style={{ background: c }} aria-label={`선 색 ${c}`} onClick={() => setCells(editor, { bc: c })} />
        ))}
        <button type="button" className="carev-swatch is-none" aria-label="선 색 기본으로" onClick={() => setCells(editor, { bc: null })}>∅</button>
      </div>
      {onDone && <button type="button" className="carev-chip-btn is-primary" onClick={onDone}>닫기</button>}
    </div>
  );
}

/** 표 안 오른쪽 클릭 메뉴 (앱은 길게 누르기). 한글 프로그램 용어: 줄=가로, 칸=세로, 셀 */
export function TableContextMenu({ editor, canEditStructure }: { editor: Editor; canEditStructure: boolean }) {
  const [at, setAt] = useState<{ x: number; y: number; kbd?: boolean } | null>(null);
  const [panel, setPanel] = useState<'main' | 'border'>('main');
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const dom = editor.view.dom as HTMLElement;
    let lastKeyOpen = 0;
    const open = (e: MouseEvent) => {
      if (!editor.isEditable) return;
      if (Date.now() - lastKeyOpen < 600) { e.preventDefault(); return; }
      const cell = (e.target as HTMLElement).closest('td,th');
      if (!cell) return;
      e.preventDefault();
      // 오른쪽 클릭한 칸으로 커서를 옮긴다 (여러 칸을 고른 상태면 그대로 둔다)
      if (!isMultiCell(editor)) {
        const pos = editor.view.posAtDOM(cell, 0);
        editor.chain().focus().setTextSelection(pos).run();
      }
      setPanel('main');
      setAt({ x: e.clientX, y: e.clientY });
    };
    // 키보드: Shift+F10 또는 메뉴 키 — 커서가 있는 칸 옆에 연다
    const keyOpen = (e: KeyboardEvent) => {
      if (!(e.key === 'ContextMenu' || (e.key === 'F10' && e.shiftKey))) return;
      if (!editor.isEditable) return;
      // 여러 칸을 고른 상태(CellSelection)는 브라우저 선택이 비어 있다 — 고른 칸(.selectedCell)을 쓴다
      const sel = window.getSelection();
      const node = sel?.anchorNode instanceof Element ? sel.anchorNode : sel?.anchorNode?.parentElement;
      const cell = node?.closest('td,th') ?? dom.querySelector('.selectedCell');
      if (!cell || !dom.contains(cell)) return;
      e.preventDefault();
      lastKeyOpen = Date.now();   // 윈도·리눅스에서는 이어서 contextmenu 가 또 오므로 그건 무시한다
      const r = cell.getBoundingClientRect();
      setPanel('main');
      setAt({ x: r.left + 12, y: r.bottom - 4, kbd: true });
    };
    dom.addEventListener('keydown', keyOpen);
    // 앱(터치)은 길게 누르기
    let timer: number | null = null;
    const start = (e: TouchEvent) => {
      const cell = (e.target as HTMLElement).closest('td,th');
      if (!cell || !editor.isEditable) return;
      const t = e.touches[0];
      if (timer) window.clearTimeout(timer);
      timer = window.setTimeout(() => {
        timer = null;
        if (editor.isDestroyed || !cell.isConnected) return;
        if (!isMultiCell(editor)) {
          const pos = editor.view.posAtDOM(cell, 0);
          editor.chain().focus().setTextSelection(pos).run();
        }
        setPanel('main');
        setAt({ x: t.clientX, y: t.clientY });
      }, 550);
    };
    const cancel = () => { if (timer) { window.clearTimeout(timer); timer = null; } };
    dom.addEventListener('contextmenu', open);
    dom.addEventListener('touchstart', start, { passive: true });
    dom.addEventListener('touchmove', cancel, { passive: true });
    dom.addEventListener('touchend', cancel);
    dom.addEventListener('touchcancel', cancel);
    return () => {
      cancel();
      dom.removeEventListener('touchcancel', cancel);
      dom.removeEventListener('contextmenu', open);
      dom.removeEventListener('keydown', keyOpen);
      dom.removeEventListener('touchstart', start);
      dom.removeEventListener('touchmove', cancel);
      dom.removeEventListener('touchend', cancel);
    };
  }, [editor]);

  useEffect(() => {
    if (!at) return;
    const down = (e: PointerEvent) => { if (ref.current && !ref.current.contains(e.target as Node)) setAt(null); };
    const key = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      setAt(null);
      editor.commands.focus();   // 열기 전 칸으로 돌아온다
    };
    document.addEventListener('pointerdown', down);
    document.addEventListener('keydown', key);
    return () => { document.removeEventListener('pointerdown', down); document.removeEventListener('keydown', key); };
  }, [at, editor]);

  // 키보드로 열었으면 첫 항목으로 들어간다
  useEffect(() => {
    if (!at) return;
    const lost = !ref.current?.contains(document.activeElement);
    // 키보드로 열었거나, 패널을 바꾸며(테두리… ↔ 뒤로) 눌렀던 단추가 사라져 포커스를 잃었으면 첫 항목으로
    if (at.kbd || (panel !== 'main' || lost) && document.activeElement && (document.activeElement === document.body)) {
      ref.current?.querySelector<HTMLElement>('button:not(:disabled)')?.focus();
    }
  }, [at, panel]);
  const onMenuKey = (e: React.KeyboardEvent) => {
    if ((e.target as HTMLElement).closest('input,select,textarea')) return;
    if (!['ArrowDown', 'ArrowUp', 'ArrowRight', 'ArrowLeft', 'Home', 'End'].includes(e.key)) return;
    const items = Array.from(ref.current?.querySelectorAll<HTMLElement>('button:not(:disabled)') ?? []);
    if (!items.length) return;
    e.preventDefault();
    const i = items.indexOf(document.activeElement as HTMLElement);
    const fwd = e.key === 'ArrowDown' || e.key === 'ArrowRight';
    const next = e.key === 'Home' ? 0 : e.key === 'End' ? items.length - 1 : fwd ? (i + 1) % items.length : (i - 1 + items.length) % items.length;
    items[next].focus();
  };

  const close = useCallback(() => setAt(null), []);
  if (!at) return null;

  const run = (fn: () => unknown) => () => { fn(); close(); };
  const c = () => editor.chain().focus();
  const item = (label: string, fn: () => unknown, opts?: { danger?: boolean; disabled?: boolean }) => (
    <button type="button" role="menuitem" disabled={opts?.disabled} className={`carev-menu-item${opts?.danger ? ' is-danger' : ''}`} onClick={run(fn)}>{label}</button>
  );
  const left = Math.max(8, Math.min(at.x, window.innerWidth - 270));
  const top = Math.max(8, Math.min(at.y, window.innerHeight - 420));
  const va = currentCellAttr(editor, 'va') as VAlign | null;

  return (
    <div ref={ref} className="carev-ctx" role="menu" aria-label="표 메뉴" style={{ left, top }} onKeyDown={onMenuKey} onMouseDown={(e) => { if (!(e.target as HTMLElement).closest('input,select,textarea')) e.preventDefault(); }}>
      {panel === 'border' ? (
        <>
          <button type="button" role="menuitem" className="carev-menu-item" onClick={() => setPanel('main')}>← 뒤로</button>
          <BorderPanel editor={editor} onDone={close} />
        </>
      ) : (
        <>
          {canEditStructure && (
            <>
              <div className="carev-menu-title">줄·칸</div>
              <div className="carev-menu-grid">
                {item('줄 위에 넣기', () => c().addRowBefore().run())}
                {item('줄 아래에 넣기', () => c().addRowAfter().run())}
                {item('칸 왼쪽에 넣기', () => c().addColumnBefore().run())}
                {item('칸 오른쪽에 넣기', () => c().addColumnAfter().run())}
              </div>
              <div className="carev-menu-grid">
                {item('줄 지우기', () => c().deleteRow().run(), { danger: true })}
                {item('칸 지우기', () => c().deleteColumn().run(), { danger: true })}
                {item('표 지우기', () => c().deleteTable().run(), { danger: true })}
              </div>
              <div className="carev-menu-grid">
                {item('셀 합치기', () => c().mergeCells().run(), { disabled: !editor.can().mergeCells() })}
                {item('셀 나누기', () => c().splitCell().run(), { disabled: !editor.can().splitCell() })}
              </div>
            </>
          )}
          <div className="carev-menu-title">셀 배경색</div>
          <ColorRow editor={editor} onDone={close} />
          <div className="carev-menu-title">세로 정렬</div>
          <div className="carev-chip-row">
            {(['top', 'middle', 'bottom'] as VAlign[]).map((v) => (
              <button key={v} type="button" className={`carev-chip-btn${va === v ? ' is-on' : ''}`} onClick={() => { setCells(editor, { va: v }); close(); }}>{VALIGN_LABEL[v]}</button>
            ))}
          </div>
          <button type="button" role="menuitem" className="carev-menu-item" onClick={() => setPanel('border')}>테두리…</button>
          {canEditStructure && (
            <>
              <div className="carev-menu-title">머리칸·표</div>
              <div className="carev-menu-grid">
                {item('머리줄로 쓰기', () => c().toggleHeaderRow().run())}
                {item('머리칸(왼쪽 칸)으로 쓰기', () => c().toggleHeaderColumn().run())}
                {item('이 셀만 머리칸으로', () => c().toggleHeaderCell().run())}
              </div>
              <div className="carev-menu-grid">
                {item('표를 쪽 폭에 맞추기', () => setTableAttr(editor, { fit: 'page' }))}
                {item('표를 내용에 맞추기', () => setTableAttr(editor, { fit: 'content' }))}
                {item('표 왼쪽 정렬', () => setTableAttr(editor, { align: 'left' }))}
                {item('표 가운데 정렬', () => setTableAttr(editor, { align: 'center' }))}
              </div>
            </>
          )}
        </>
      )}
    </div>
  );
}

/** 셀을 여러 개 골랐을 때 선택 위에 뜨는 작은 도구 */
export function TableSelectionBubble({ editor }: { editor: Editor }) {
  const [pos, setPos] = useState<{ x: number; y: number } | null>(null);
  useEffect(() => {
    const update = () => {
      if (!editor.isEditable || !isMultiCell(editor)) { setPos(null); return; }
      const { from } = editor.state.selection;
      try {
        const c = editor.view.coordsAtPos(from);
        if (c.bottom < 0 || c.top > window.innerHeight) { setPos(null); return; }
        setPos({ x: c.left, y: c.top });
      } catch { setPos(null); }
    };
    editor.on('selectionUpdate', update);
    editor.on('transaction', update);
    window.addEventListener('scroll', update, true);
    window.addEventListener('resize', update);
    update();
    return () => {
      editor.off('selectionUpdate', update); editor.off('transaction', update);
      window.removeEventListener('scroll', update, true); window.removeEventListener('resize', update);
    };
  }, [editor]);
  if (!pos) return null;
  return (
    <div className="carev-bubble" style={{ left: Math.max(8, Math.min(pos.x, window.innerWidth - 300)), top: Math.max(8, pos.y - 46) }} onMouseDown={(e) => e.preventDefault()} role="toolbar" aria-label="선택한 셀 도구">
      <button type="button" disabled={!editor.can().mergeCells()} onClick={() => editor.chain().focus().mergeCells().run()}>셀 합치기</button>
      <button type="button" onClick={() => editor.chain().focus().setTextAlign('center').run()}>가운데</button>
      <span className="sep" />
      {CELL_COLORS.slice(0, 5).map((c) => (
        <button key={c} type="button" className="carev-swatch" style={{ background: c }} aria-label={`셀 배경색 ${c}`} onClick={() => setCells(editor, { bg: c })} />
      ))}
      <button type="button" className="carev-swatch is-none" aria-label="배경색 없애기" onClick={() => setCells(editor, { bg: null })}>∅</button>
    </div>
  );
}

/** 표 가장자리 '+' 손잡이 — 마우스를 올린 칸의 줄·칸 경계에서 바로 더한다 */
export function TableEdgeHandles({ editor, host }: { editor: Editor; host: React.RefObject<HTMLDivElement | null> }) {
  const [h, setH] = useState<{ row: { x: number; y: number }; col: { x: number; y: number }; cell: Element } | null>(null);
  const hideT = useRef<number | null>(null);
  const keep = () => { if (hideT.current) { window.clearTimeout(hideT.current); hideT.current = null; } };
  useEffect(() => {
    const dom = editor.view.dom as HTMLElement;
    const move = (e: MouseEvent) => {
      if (!editor.isEditable) return;
      keep();
      const cell = (e.target as HTMLElement).closest?.('td,th');
      const hostEl = host.current;
      if (!cell || !hostEl) return; // 손잡이로 가는 길(표 밖 여백)에서 사라지지 않게 — 나가면 leave 가 처리
      const hr = hostEl.getBoundingClientRect();
      const cr = cell.getBoundingClientRect();
      const table = cell.closest('table')!.getBoundingClientRect();
      setH({
        // 줄: 표 왼쪽 바깥, 이 칸 줄의 아래 경계 / 칸: 표 위쪽 바깥, 이 칸의 오른쪽 경계
        row: { x: table.left - hr.left - 22, y: cr.bottom - hr.top - 9 },
        col: { x: cr.right - hr.left - 9, y: table.top - hr.top - 22 },
        cell,
      });
    };
    const leave = (e: MouseEvent) => {
      const to = e.relatedTarget as HTMLElement | null;
      if (to?.closest?.('.carev-edge')) return;
      // 표 밖 여백에 있는 + 손잡이까지 마우스가 닿을 시간을 준다
      keep();
      hideT.current = window.setTimeout(() => setH(null), 350);
    };
    const drop = () => setH(null);
    dom.addEventListener('mousemove', move);
    dom.addEventListener('mouseleave', leave);
    editor.on('transaction', drop);
    return () => { dom.removeEventListener('mousemove', move); dom.removeEventListener('mouseleave', leave); editor.off('transaction', drop); };
  }, [editor, host]);
  if (!h || !editor.isEditable) return null;
  const go = (kind: 'row' | 'col') => {
    if (!h.cell.isConnected) { setH(null); return; }
    const pos = editor.view.posAtDOM(h.cell, 0);
    const chain = editor.chain().focus().setTextSelection(pos);
    (kind === 'row' ? chain.addRowAfter() : chain.addColumnAfter()).run();
    setH(null);
  };
  return (
    <>
      <button type="button" className="carev-edge" style={{ left: h.row.x, top: h.row.y }} title="이 줄 아래에 줄 넣기" aria-label="이 줄 아래에 줄 넣기" onMouseEnter={keep} onMouseDown={(e) => e.preventDefault()} onClick={() => go('row')}>＋</button>
      <button type="button" className="carev-edge" style={{ left: h.col.x, top: h.col.y }} title="이 칸 오른쪽에 칸 넣기" aria-label="이 칸 오른쪽에 칸 넣기" onMouseEnter={keep} onMouseDown={(e) => e.preventDefault()} onClick={() => go('col')}>＋</button>
    </>
  );
}

export { inTable, setAllCells };
