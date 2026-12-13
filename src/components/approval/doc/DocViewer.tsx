'use client';

import { useMemo } from 'react';
import { sanitizeDocHtml } from './docSanitize';
import { docClassFor } from '@/lib/approvalDoc/docModel';
import '@/styles/approvalDoc.css';

interface Props {
  html: string;
  /** 저장된 모양 번호(__v). 없으면 v1 */
  formatVersion?: number;
  orientation?: 'portrait' | 'landscape';
}

/** 결재 상세·인쇄·PDF 에서 쓰는 읽기 전용 본문. 저장된 HTML 을 한 번 더 걸러서 그린다. */
export default function DocViewer({ html, formatVersion, orientation }: Props) {
  const clean = useMemo(() => sanitizeDocHtml(html), [html]);
  return (
    <div className="carev-doc-view" data-orientation={orientation}>
      <div className="carev-doc-scroll">
        {/* 위에서 DOMPurify 로 걸렀다 — 허용 목록은 서버와 같다 */}
        <div className={docClassFor(formatVersion)} dangerouslySetInnerHTML={{ __html: clean }} />
      </div>
    </div>
  );
}
