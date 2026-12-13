'use client';

import { useEffect, useMemo, useState } from 'react';
import { getApprovalRevisions, type ApprovalRevisionEntry } from '@/lib/apiService';
import { diffText, type DiffPart } from '@/lib/approvalDoc/docDiff';
import { isDocFormData } from '@/lib/approvalDoc/docModel';
import { sanitizeDocHtml } from './docSanitize';

/** 본문 HTML → 문단 단위 글 (표 칸은 한 줄로) */
export function docToBlocks(html: string): string[] {
  if (typeof document === 'undefined') return [];
  const root = document.createElement('div');
  root.innerHTML = sanitizeDocHtml(html);
  const blocks: string[] = [];
  root.querySelectorAll('p, h1, h2, h3, li, td, th').forEach((el) => {
    // 칸 안의 문단은 칸 단위로 한 번만 센다
    if (el.tagName === 'P' && el.parentElement && /^(TD|TH|LI)$/.test(el.parentElement.tagName)) return;
    const t = (el.textContent || '').replace(/\s+/g, ' ').trim();
    if (t) blocks.push(t);
  });
  return blocks;
}

function Parts({ parts }: { parts: DiffPart[] }) {
  return (
    <>
      {parts.map((p, i) =>
        p.kind === 'same' ? <span key={i}>{p.text}</span>
        : p.kind === 'add' ? <ins key={i} style={{ background: '#dcfce7', textDecoration: 'none' }}>{p.text}</ins>
        : <del key={i} style={{ background: '#fee2e2' }}>{p.text}</del>,
      )}
    </>
  );
}

function bodyOf(entry: ApprovalRevisionEntry | undefined): string {
  if (!entry) return '';
  let data = entry.formData;
  if (typeof data === 'string') { try { data = JSON.parse(data); } catch { data = null; } }
  return isDocFormData(data) ? data.__doc : '';
}

/** 반려 후 고쳐 올린 문서의 차수 사이 본문 차이 */
export default function DocRevisionCompare({ approvalId }: { approvalId: string | number }) {
  const [list, setList] = useState<ApprovalRevisionEntry[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [from, setFrom] = useState<string>('');
  const [to, setTo] = useState<string>('');

  useEffect(() => {
    let alive = true;
    getApprovalRevisions(approvalId)
      .then((r) => {
        if (!alive) return;
        const sorted = [...r].sort((a, b) => a.revision - b.revision);
        setList(sorted);
        if (sorted.length >= 2) { setFrom(String(sorted[sorted.length - 2].id)); setTo(String(sorted[sorted.length - 1].id)); }
      })
      .catch(() => { if (alive) setFailed(true); });
    return () => { alive = false; };
  }, [approvalId]);

  const diff = useMemo(() => {
    if (!list) return null;
    const a = docToBlocks(bodyOf(list.find((e) => String(e.id) === from))).join('\n');
    const b = docToBlocks(bodyOf(list.find((e) => String(e.id) === to))).join('\n');
    return diffText(a, b);
  }, [list, from, to]);

  if (failed) return <div className="carev-doc-notice">차수 목록을 불러오지 못했어요.</div>;
  if (!list || list.length < 2) return null;

  return (
    <details className="carev-doc-compare" style={{ border: '1px solid var(--color-border, #d4d4d4)', borderRadius: 10, padding: 10 }}>
      <summary style={{ cursor: 'pointer', fontWeight: 600 }}>고쳐 올린 내용 비교</summary>
      <div style={{ display: 'flex', gap: 8, alignItems: 'center', margin: '8px 0', fontSize: 13, flexWrap: 'wrap' }}>
        <select className="carev-tb-select" value={from} onChange={(e) => setFrom(e.target.value)} aria-label="이전 차수">
          {list.map((e) => <option key={e.id} value={String(e.id)}>{e.revision}차</option>)}
        </select>
        <span>→</span>
        <select className="carev-tb-select" value={to} onChange={(e) => setTo(e.target.value)} aria-label="이후 차수">
          {list.map((e) => <option key={e.id} value={String(e.id)}>{e.revision}차</option>)}
        </select>
        <span style={{ color: 'var(--color-text-secondary, #737373)' }}>
          <ins style={{ background: '#dcfce7', textDecoration: 'none' }}>추가</ins> · <del style={{ background: '#fee2e2' }}>삭제</del>
        </span>
      </div>
      <div style={{ whiteSpace: 'pre-wrap', fontSize: 13, lineHeight: 1.7 }}>
        {diff && diff.length ? <Parts parts={diff} /> : '비교할 본문이 없어요.'}
      </div>
    </details>
  );
}
