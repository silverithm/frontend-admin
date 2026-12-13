'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import type { Editor } from '@tiptap/core';
import DocEditor from '@/components/approval/doc/DocEditor';
import type { DocOrientation } from '@/lib/approvalDoc/docConfig';

/** 앱 → 웹 첫 전달 내용 (CONTRACT.md §2) */
interface InitPayload {
  mode: 'edit' | 'view';
  html: string;
  orientation?: DocOrientation;
  protectHeaders?: boolean;
  builder?: boolean;
  readOnly?: boolean;
}

declare global {
  interface Window {
    CarevDoc?: { postMessage: (msg: string) => void };
    __carevDocInit?: (p: InitPayload) => void;
    __carevDocGetHtml?: () => string;
    __carevDocSetField?: (key: string, value: string) => void;
    __carevDocFind?: (text: string) => void;
  }
}

/** 앱 웹뷰에 열리는 편집기. 로그인 정보 없이 내용만 JSON 으로 주고받는다. */
export default function DocEditorEmbed() {
  const [init, setInit] = useState<InitPayload | null>(null);
  /** 앱 웹뷰는 ?embed=1 로 연다 — 키보드 위 도구줄·터치 모드. 그 밖(웹 브라우저)은 웹 편집 화면과 같다 */
  const [embedded, setEmbedded] = useState(false);
  useEffect(() => { setEmbedded(new URLSearchParams(window.location.search).get('embed') === '1'); }, []);
  const editorRef = useRef<Editor | null>(null);
  const changeTimer = useRef<number | null>(null);
  const wrapRef = useRef<HTMLDivElement>(null);

  const post = useCallback((msg: Record<string, unknown>) => {
    try { window.CarevDoc?.postMessage(JSON.stringify(msg)); } catch { /* 앱 밖에서 열었을 때 */ }
  }, []);

  useEffect(() => {
    window.__carevDocInit = (p) => setInit(p);
    window.__carevDocGetHtml = () => editorRef.current?.getHTML() ?? '';
    window.__carevDocSetField = (key, value) => { editorRef.current?.commands.setFieldValue(key, value); };
    window.__carevDocFind = (text) => { editorRef.current?.commands.setFind(text); editorRef.current?.commands.findNext(); };
    post({ type: 'ready' });
    return () => { delete window.__carevDocInit; delete window.__carevDocGetHtml; delete window.__carevDocSetField; delete window.__carevDocFind; };
  }, [post]);

  // 문서 높이를 앱에 알린다 (보기 모드에서 앱이 웹뷰 높이를 맞춘다)
  useEffect(() => {
    const el = wrapRef.current;
    if (!el) return;
    let last = 0;
    const send = () => {
      const px = Math.ceil(el.getBoundingClientRect().height);
      if (Math.abs(px - last) >= 2) { last = px; post({ type: 'height', px }); }
    };
    const ro = new ResizeObserver(send);
    ro.observe(el);
    send();
    return () => ro.disconnect();
  }, [init, post]);

  if (!init) return <div className="carev-doc-loading" aria-busy>불러오는 중이에요…</div>;
  const readOnly = init.mode === 'view' || !!init.readOnly;
  return (
    <div ref={wrapRef} style={{ background: '#fff' }}>
      <DocEditor
        html={init.html}
        mode={readOnly ? 'view' : init.builder ? 'builder' : 'fill'}
        orientation={init.orientation ?? 'portrait'}
        protectHeaders={!!init.protectHeaders}
        embedded={embedded}
        minHeight={readOnly ? 0 : 320}
        onReady={(ed) => { editorRef.current = ed; }}
        onChange={(html) => {
          if (changeTimer.current) window.clearTimeout(changeTimer.current);
          changeTimer.current = window.setTimeout(() => post({ type: 'change', html, dirty: true }), 300);
        }}
        onPickDate={(key, value) => {
          if (!window.CarevDoc) return false;
          post({ type: 'pickDate', key, value });
          return true;
        }}
        onNotice={(text) => post({ type: 'toast', text })}
      />
    </div>
  );
}
