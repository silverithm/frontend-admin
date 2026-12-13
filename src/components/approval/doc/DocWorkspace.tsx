'use client';

import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';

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
  onClose: () => void;
  /** 접근성 이름 */
  label: string;
  children: React.ReactNode;
}

/**
 * 문서형 작성 전체 화면 — 위에 얇은 바, 그 아래 붙박이 도구줄, 회색 바탕 가운데 A4 종이.
 * 작은 창 안에 문서를 가두지 않는다.
 */
export default function DocWorkspace({ left, right, panelLabel, panel, dirty, onClose, label, children }: Props) {
  const [panelOpen, setPanelOpen] = useState(false);
  const [askClose, setAskClose] = useState(false);

  // 뒤쪽 화면이 같이 스크롤되지 않게
  useEffect(() => {
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => { document.body.style.overflow = prev; };
  }, []);

  const requestClose = () => { if (dirty) setAskClose(true); else onClose(); };
  if (typeof document === 'undefined') return null;
  return createPortal(
    <div className="carev-ws" role="dialog" aria-modal="false" aria-label={label}>
      <header className="carev-ws-bar">
        <div className="carev-ws-left">{left}</div>
        <div className="carev-ws-right">
          {panel && (
            <button type="button" className="carev-ws-btn" aria-expanded={panelOpen} onClick={() => setPanelOpen((v) => !v)}>
              {panelLabel ?? '정보'}
            </button>
          )}
          {right}
          <button type="button" className="carev-ws-btn" onClick={requestClose}>닫기</button>
        </div>
      </header>
      {askClose && (
        <div className="carev-ws-ask" role="alert">
          <span>저장하지 않은 글이 있어요. 닫으면 사라져요.</span>
          <button type="button" className="carev-ws-btn" onClick={() => setAskClose(false)}>계속 쓰기</button>
          <button type="button" className="carev-ws-btn is-danger" onClick={() => { setAskClose(false); onClose(); }}>그래도 닫기</button>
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
