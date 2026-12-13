'use client';

import { useEffect, useRef, useState } from 'react';
import type { Editor } from '@tiptap/core';
import { getFindState } from '../extensions/FindReplace';

/** 찾기/바꾸기 바 — Ctrl+F · Ctrl+H · 도구줄 단추 */
export function FindBar({ editor, withReplace, onClose }: { editor: Editor; withReplace: boolean; onClose: () => void }) {
  const [q, setQ] = useState('');
  const [rep, setRep] = useState('');
  const [cs, setCs] = useState(false);
  const [showRep, setShowRep] = useState(withReplace);
  const [, tick] = useState(0);
  const input = useRef<HTMLInputElement>(null);

  useEffect(() => { input.current?.focus(); input.current?.select(); }, []);
  useEffect(() => { if (withReplace) setShowRep(true); }, [withReplace]);
  useEffect(() => {
    const on = () => tick((n) => n + 1);
    editor.on('transaction', on);
    return () => { editor.off('transaction', on); if (!editor.isDestroyed) editor.commands.clearFind(); };
  }, [editor]);
  useEffect(() => { editor.commands.setFind(q, cs); }, [editor, q, cs]);

  const st = getFindState(editor.state);
  const total = st?.matches.length ?? 0;
  const cur = total ? (st?.current ?? 0) + 1 : 0;
  const editable = editor.isEditable;
  const readonlyHit = !!st?.matches[st.current]?.readonly;

  return (
    <div className="carev-find-bar" role="search">
      <div className="carev-find-row">
        <input
          ref={input} value={q} onChange={(e) => setQ(e.target.value)} placeholder="찾을 글" aria-label="찾을 글"
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.nativeEvent.isComposing) { e.preventDefault(); if (e.shiftKey) editor.commands.findPrev(); else editor.commands.findNext(); }
            if (e.key === 'Escape') onClose();
          }}
        />
        <span className="carev-find-count" aria-live="polite">{q ? (total ? `${cur}/${total}` : '없어요') : ''}</span>
        <button type="button" onClick={() => editor.commands.findPrev()} aria-label="이전" disabled={!total}>↑</button>
        <button type="button" onClick={() => editor.commands.findNext()} aria-label="다음" disabled={!total}>↓</button>
        <label className="carev-find-opt"><input type="checkbox" checked={cs} onChange={(e) => setCs(e.target.checked)} /> 대소문자</label>
        {editable && !showRep && <button type="button" onClick={() => setShowRep(true)}>바꾸기</button>}
        <button type="button" onClick={onClose} aria-label="찾기 닫기">닫기</button>
      </div>
      {editable && showRep && (
        <div className="carev-find-row">
          <input value={rep} onChange={(e) => setRep(e.target.value)} placeholder="바꿀 글" aria-label="바꿀 글" onKeyDown={(e) => e.key === 'Escape' && onClose()} />
          <button type="button" disabled={!total || readonlyHit} onClick={() => editor.commands.replaceCurrent(rep)}>바꾸기</button>
          <button type="button" disabled={!total} onClick={() => editor.commands.replaceAll(rep)}>모두 바꾸기</button>
          {readonlyHit && <span className="carev-find-note">채울 칸의 값은 바꿀 수 없어요</span>}
        </div>
      )}
    </div>
  );
}
