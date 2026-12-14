'use client';

import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import '@/styles/approvalDoc.css';

interface Props {
  /** 위쪽 바 왼쪽 — 제목·양식명 입력 등 */
  left: React.ReactNode;
  /** 위쪽 바 오른쪽 — 미리보기·저장·제출 단추 */
  right: React.ReactNode;
  /** 옆 패널(양식 정보·기안 정보) 이름. 없으면 패널 단추를 감춘다 */
  panelLabel?: string;
  panel?: React.ReactNode;
  /** 저장하지 않은 글이 있어 닫기 전에 확인이 필요한가 */
  dirty: boolean;
  /** 저장·제출이 오가는 중 — 이때 닫으면 응답이 닫힌 창의 상태를 건드리므로 닫기를 막는다 */
  busy?: boolean;
  onClose: () => void;
  /** 접근성 이름 */
  label: string;
  children: React.ReactNode;
}

/**
 * 문서형 작성 전체 화면 — 위에 얇은 바, 그 아래 붙박이 도구줄, 회색 바탕 가운데 A4 종이.
 * 작은 창 안에 문서를 가두지 않는다.
 */
const FOCUSABLE = 'a[href],button:not([disabled]),input:not([disabled]),select:not([disabled]),textarea:not([disabled]),[contenteditable="true"],[tabindex]:not([tabindex="-1"])';

export default function DocWorkspace({ left, right, panelLabel, panel, dirty, busy = false, onClose, label, children }: Props) {
  const [panelOpen, setPanelOpen] = useState(false);
  const [askClose, setAskClose] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);

  // 뒤쪽 화면이 같이 스크롤되지 않게. 이미 'hidden'(다른 창이 잠가 둔 값)이면 그 값을 원래 값으로 기억하지 않는다 —
  // 그러면 닫을 때 스크롤이 영영 잠긴 채로 남는다
  useEffect(() => {
    const prev = document.body.style.overflow === 'hidden' ? '' : document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => { document.body.style.overflow = document.querySelector('dialog[open]') ? 'hidden' : prev; };
  }, []);

  // 열 때 작업 공간으로 포커스를 옮기고, 닫을 때 열기 전 자리로 돌려준다. 뒤쪽 화면으로 Tab 이 빠져나가지 않게 가둔다
  useEffect(() => {
    const opener = document.activeElement as HTMLElement | null;
    rootRef.current?.focus();
    const inside = (n: EventTarget | null) => !!rootRef.current && n instanceof Node && rootRef.current.contains(n);
    const onFocusIn = (e: FocusEvent) => {
      const t = e.target as HTMLElement | null;
      // 미리보기·확인 창처럼 위에 뜬 다른 대화상자·알림은 그대로 둔다
      if (!t || inside(t) || t.closest('dialog[open],[role="dialog"],[role="alertdialog"],[role="alert"],[data-toast]')) return;
      rootRef.current?.focus();
    };
    document.addEventListener('focusin', onFocusIn);
    return () => {
      document.removeEventListener('focusin', onFocusIn);
      if (opener && opener.isConnected) opener.focus();
    };
  }, []);

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Escape' && askClose) { e.stopPropagation(); setAskClose(false); return; }
    if (e.key !== 'Tab' || !rootRef.current) return;
    const items = Array.from(rootRef.current.querySelectorAll<HTMLElement>(FOCUSABLE)).filter((el) => el.offsetParent !== null);
    if (!items.length) return;
    const first = items[0], last = items[items.length - 1];
    if (e.shiftKey && (document.activeElement === first || document.activeElement === rootRef.current)) { e.preventDefault(); last.focus(); }
    else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
  };

  const requestClose = () => { if (busy) return; if (dirty) setAskClose(true); else onClose(); };
  if (typeof document === 'undefined') return null;
  return createPortal(
    <div ref={rootRef} className="carev-ws" role="dialog" aria-modal="true" aria-label={label} tabIndex={-1} onKeyDown={onKeyDown}>
      <header className="carev-ws-bar">
        <div className="carev-ws-left">{left}</div>
        <div className="carev-ws-right">
          {panel && (
            <button type="button" className="carev-ws-btn" aria-expanded={panelOpen} onClick={() => setPanelOpen((v) => !v)}>
              {panelLabel ?? '정보'}
            </button>
          )}
          {right}
          <button type="button" className="carev-ws-btn" disabled={busy} onClick={requestClose}>닫기</button>
        </div>
      </header>
      {askClose && (
        <div className="carev-ws-ask" role="alert">
          <span>저장하지 않은 글이 있어요. 닫으면 사라져요.</span>
          <button type="button" className="carev-ws-btn" onClick={() => setAskClose(false)}>계속 쓰기</button>
          <button type="button" className="carev-ws-btn is-danger" disabled={busy} onClick={() => { setAskClose(false); onClose(); }}>그래도 닫기</button>
        </div>
      )}
      <div className="carev-ws-main">
        <div className="carev-ws-scroll">{children}</div>
        {panel && panelOpen && (
          <aside className="carev-ws-panel" aria-label={panelLabel}>
            <div className="carev-ws-panel-head">
              <strong>{panelLabel}</strong>
              <button type="button" className="carev-ws-btn" onClick={() => setPanelOpen(false)}>접기</button>
            </div>
            <div className="carev-ws-panel-body">{panel}</div>
          </aside>
        )}
      </div>
    </div>,
    document.body,
  );
}
