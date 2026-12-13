'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import DocEditor from './DocEditor';
import { sanitizeDocHtml } from './docSanitize';
import { backupKey, clearBackup, loadBackup, saveBackup } from '@/lib/approvalDoc/docBackup';
import type { DocOrientation } from '@/lib/approvalDoc/docConfig';

/** 백업 키별 대기 중인 저장 타이머 — 임시저장·상신 뒤에 백업이 되살아나지 않게 바깥에서 끊는다 */
const pending = new Map<string, { timer: number | null; dirty: boolean; latest: string }>();

interface Props {
  /** 지금 편집 중인 본문 (부모가 들고 있다) */
  html: string;
  /** 양식의 원래 본문 — '양식 그대로' 확인에 쓴다 */
  templateHtml: string;
  orientation: DocOrientation;
  protectHeaders: boolean;
  /** 백업 키를 만드는 재료. 임시저장본이면 요청 id, 새 기안이면 양식 id */
  target: string;
  onChange: (html: string) => void;
  /** 전체 화면 작업 공간 안에서 쓰는가 */
  workspace?: boolean;
}

function readIds(): { company: string; user: string } {
  if (typeof window === 'undefined') return { company: '', user: '' };
  return { company: localStorage.getItem('companyId') || '', user: localStorage.getItem('userId') || '' };
}

/** 기안 쓰기 — 양식 본문 위에서 채울 칸을 쓰고, 쓰던 내용은 브라우저에 자동 백업해 둔다 */
export default function DocComposer({ html, templateHtml, orientation, protectHeaders, target, onChange, workspace = false }: Props) {
  const key = useMemo(() => { const ids = readIds(); return backupKey(ids.company, ids.user, target); }, [target]);
  const [restorable, setRestorable] = useState<{ html: string; savedAt: number } | null>(null);

  // 처음 열 때 백업이 지금 본문과 다르면 되살릴지 묻는다
  useEffect(() => {
    setRestorable(null);
    const b = loadBackup(key);
    if (b && sanitizeDocHtml(b.html) !== sanitizeDocHtml(html) && sanitizeDocHtml(b.html) !== sanitizeDocHtml(templateHtml)) setRestorable(b);
    // 열 때 한 번만 본다
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  // 바뀐 내용은 1초 뒤 백업 — 입력할 때마다 쓰지 않는다
  const handleChange = (next: string) => {
    const st = pending.get(key) ?? { timer: null, dirty: false, latest: next };
    st.dirty = true;
    st.latest = next;
    if (st.timer) window.clearTimeout(st.timer);
    st.timer = window.setTimeout(() => { saveBackup(key, next); st.timer = null; }, 1000);
    pending.set(key, st);
    onChange(next);
  };
  // 닫거나 다른 문서로 넘어갈 때 아직 안 쓴 백업은 마저 쓴다 (저장·상신 뒤에는 clearDocBackup 이 먼저 비운다)
  useEffect(() => () => { const st = pending.get(key); if (st?.timer) { window.clearTimeout(st.timer); st.timer = null; saveBackup(key, st.latest); } }, [key]);

  // 쓰던 내용이 있는데 탭을 닫으려 하면 한 번 묻는다
  useEffect(() => {
    const warn = (e: BeforeUnloadEvent) => { if (pending.get(key)?.dirty) { e.preventDefault(); e.returnValue = ''; } };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [key]);

  return (
    <div className="carev-doc-composer" style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
      {restorable && (
        <div className="carev-doc-notice" role="status" style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
          <span>
            이 문서를 쓰던 내용이 이 브라우저에 남아 있어요 ({new Date(restorable.savedAt).toLocaleString('ko-KR')}). 되살릴까요?
          </span>
          <button type="button" className="carev-tb-btn" onClick={() => { onChange(restorable.html); setRestorable(null); }}>되살리기</button>
          <button type="button" className="carev-tb-btn" onClick={() => { if (loadBackup(key)?.savedAt === restorable.savedAt) clearBackup(key); setRestorable(null); }}>버리기</button>
        </div>
      )}
      <DocEditor
        html={html}
        mode="fill"
        orientation={orientation}
        protectHeaders={protectHeaders}
        minHeight={360}
        workspace={workspace}
        onChange={handleChange}
      />
    </div>
  );
}

/** 상신·임시저장이 끝나면 부른다 — 서버에 들어간 내용의 브라우저 백업은 지운다 */
export function clearDocBackup(target: string): void {
  const ids = readIds();
  const k = backupKey(ids.company, ids.user, target);
  const st = pending.get(k);
  if (st) { if (st.timer) window.clearTimeout(st.timer); pending.delete(k); }
  clearBackup(k);
}
