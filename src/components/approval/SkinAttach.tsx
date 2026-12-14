'use client';

import { useRef, useState } from 'react';
import { uploadFileToServer } from '@/lib/apiService';
import ApprovalImageValue from './ApprovalImageValue';

/**
 * '문서로 쓰기' 안의 첨부 칸 — 큰 점선 상자 대신 칸 안 한 줄 단추 + 붙인 목록.
 * 값의 모양은 폼 보기와 같다(파일: File, 사진: {fileUrl, fileName, fileSize}).
 */
const IMAGE_ACCEPT = 'image/jpeg,image/png';
const isImageFile = (file: File) => IMAGE_ACCEPT.split(',').includes(file.type) || /\.(jpe?g|png)$/i.test(file.name);

export function SkinFileControl({ label, value, readOnly, error, onChange }: {
  label: string; value: File | null; readOnly: boolean; error?: string; onChange: (f: File | null) => void;
}) {
  const input = useRef<HTMLInputElement>(null);
  return (
    <div className="carev-attach">
      <input ref={input} type="file" hidden aria-label={label}
        onChange={(e) => { const f = e.target.files?.[0]; if (f) onChange(f); e.target.value = ''; }} />
      {value ? (
        <>
          <span className="carev-attach-name" title={value.name}>{value.name}</span>
          {!readOnly && <button type="button" className="carev-attach-btn" onClick={() => input.current?.click()}>바꾸기</button>}
          {!readOnly && <button type="button" className="carev-attach-btn is-quiet" onClick={() => onChange(null)}>빼기</button>}
        </>
      ) : (
        !readOnly && <button type="button" className="carev-attach-btn" onClick={() => input.current?.click()}>+ 파일 첨부</button>
      )}
      {error && <span className="carev-attach-err" role="alert">{error}</span>}
    </div>
  );
}

export interface SkinImageValue { fileUrl: string; fileName: string; fileSize?: number }

export function SkinImageControl({ label, value, readOnly, error, onChange }: {
  label: string; value: SkinImageValue | null | undefined; readOnly: boolean; error?: string; onChange: (v: SkinImageValue | null) => void;
}) {
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | undefined>();
  const pick = async (file: File) => {
    if (!isImageFile(file)) { setErr('jpg 또는 png 사진만 올릴 수 있어요.'); return; }
    setErr(undefined); setBusy(true);
    try {
      const up = await uploadFileToServer(file, { category: 'approvals' });
      onChange({ fileUrl: up.filePath, fileName: up.fileName, fileSize: up.fileSize });
    } catch (e) {
      setErr(e instanceof Error ? e.message : '사진을 올리지 못했어요.');
    } finally { setBusy(false); }
  };
  const shown = error || err;
  return (
    <div className="carev-attach">
      <input ref={input} type="file" hidden accept={IMAGE_ACCEPT} aria-label={label}
        onChange={(e) => { const f = e.target.files?.[0]; if (f) void pick(f); e.target.value = ''; }} />
      {value ? (
        <>
          <ApprovalImageValue fileUrl={value.fileUrl} fileName={value.fileName} maxWidth={96} maxHeight={64} />
          <span className="carev-attach-name" title={value.fileName}>{value.fileName}</span>
          {!readOnly && <button type="button" className="carev-attach-btn" disabled={busy} onClick={() => input.current?.click()}>바꾸기</button>}
          {!readOnly && <button type="button" className="carev-attach-btn is-quiet" onClick={() => onChange(null)}>빼기</button>}
        </>
      ) : (
        !readOnly && <button type="button" className="carev-attach-btn" disabled={busy} onClick={() => input.current?.click()}>{busy ? '올리는 중…' : '+ 사진 첨부'}</button>
      )}
      {shown && <span className="carev-attach-err" role="alert">{shown}</span>}
    </div>
  );
}
