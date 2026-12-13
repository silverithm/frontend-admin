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
    /** 페이지가 준비되기 전에 앱이 보낸 init 들 */
    __carevDocQueue?: InitPayload[];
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
  const lastInit = useRef<string>('');
  /** 사용자가 실제로 고쳤는가 — 불러온 직후 정규화로 생기는 change 는 dirty:false */
  const dirtyRef = useRef(false);
  const loadedAt = useRef(0);

  // 페이지 안 링크가 메인 프레임을 다른 주소로 옮기지 않게 — 바깥 링크는 새 창으로
  useEffect(() => {
    const onClick = (e: MouseEvent) => {
      const a = (e.target as HTMLElement | null)?.closest?.('a[href]') as HTMLAnchorElement | null;
      if (!a) return;
      e.preventDefault();
      if (/^https?:/i.test(a.href)) window.open(a.href, '_blank', 'noopener,noreferrer');
    };
    document.addEventListener('click', onClick, true);
    return () => document.removeEventListener('click', onClick, true);
  }, []);

  const post = useCallback((msg: Record<string, unknown>) => {
    try { window.CarevDoc?.postMessage(JSON.stringify(msg)); } catch { /* 앱 밖에서 열었을 때 */ }
  }, []);

  useEffect(() => {
    const apply = (p: InitPayload) => {
      // 같은 내용이 다시 오면(앱이 ready 뒤에 다시 보낸다) 편집 중인 내용을 덮지 않는다
      const key = JSON.stringify(p);
      if (key === lastInit.current) return;
      lastInit.current = key;
      dirtyRef.current = false;
      loadedAt.current = Date.now();
      if (changeTimer.current) { window.clearTimeout(changeTimer.current); changeTimer.current = null; }
      setInit(p);
    };
    window.__carevDocInit = apply;
    // 준비 전에 쌓인 대기열의 마지막 올바른 payload 를 적용
    const queued = (window.__carevDocQueue ?? []).filter((q) => q && typeof q.html === 'string');
    if (queued.length) apply(queued[queued.length - 1]);
    window.__carevDocQueue = [];
    window.__carevDocGetHtml = () => {
      // 입력 중인 칸의 값이 아직 본문에 안 들어갔을 수 있다 — 포커스를 풀어 반영한다
      (document.activeElement as HTMLElement | null)?.blur?.();
      const ed = editorRef.current;
      if (ed) return ed.getHTML();
      try { return (JSON.parse(lastInit.current) as InitPayload).html ?? ''; } catch { return ''; }
    };
    window.__carevDocSetField = (key, value) => {
      // 앱의 달력 선택은 사용자가 고친 것이다
      dirtyRef.current = true;
      editorRef.current?.commands.setFieldValue(key, value);
    };
    window.__carevDocFind = (text) => { editorRef.current?.commands.setFind(text); editorRef.current?.commands.findNext(); };
    post({ type: 'ready' });
    return () => { delete window.__carevDocInit; delete window.__carevDocGetHtml; delete window.__carevDocSetField; delete window.__carevDocFind; };
  }, [post]);

  // 문서 높이를 앱에 알린다 (보기 모드에서 앱이 웹뷰 높이를 맞춘다)
  useEffect(() => {
    const el = wrapRef.current;
    if (!el || !init || (init.mode !== 'view' && !init.readOnly)) return;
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
        onReady={(ed) => { editorRef.current = ed; loadedAt.current = Date.now(); }}
        onChange={(html) => {
          if (changeTimer.current) window.clearTimeout(changeTimer.current);
          // 불러온 직후 0.8초 안의 change 는 편집기가 본문을 다듬어 생긴 것 — 사용자가 고친 게 아니다
          if (Date.now() - loadedAt.current > 800) dirtyRef.current = true;
          changeTimer.current = window.setTimeout(() => post({ type: 'change', html, dirty: dirtyRef.current }), 300);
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
