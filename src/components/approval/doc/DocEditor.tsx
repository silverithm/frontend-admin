'use client';

import dynamic from 'next/dynamic';
import type { DocEditorProps } from './DocEditorImpl';

export type { DocEditorProps, DocEditMode } from './DocEditorImpl';

/** Tiptap 은 무거워서 문서형 화면을 열 때만 불러온다 — 다른 화면은 느려지지 않는다 */
const DocEditor = dynamic<DocEditorProps>(() => import('./DocEditorImpl'), {
  ssr: false,
  loading: () => <div className="carev-doc-loading" aria-busy>편집기를 불러오는 중이에요…</div>,
});

export default DocEditor;
