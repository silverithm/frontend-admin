'use client';

import { Badge } from '@astryxdesign/core/Badge';

export type ComposeMode = 'form' | 'doc';

export const COMPOSE_MODE_KEY = 'carev-approval-compose-mode';

/** 기안 작성 — 폼 양식을 '폼으로 쓰기 | 문서로 쓰기(시험용)' 중 어느 쪽으로 쓸지 고르는 분할 단추 */
export default function ComposeModeToggle({ mode, onChange, disabled = false }: { mode: ComposeMode; onChange: (m: ComposeMode) => void; disabled?: boolean }) {
  return (
    <div className="carev-mode-toggle" role="group" aria-label="쓰는 방식">
      <button type="button" aria-pressed={mode === 'form'} disabled={disabled} onClick={() => onChange('form')}>폼으로 쓰기</button>
      <button type="button" aria-pressed={mode === 'doc'} disabled={disabled} onClick={() => onChange('doc')}>
        문서로 쓰기 <Badge variant="orange" label="시험용" />
      </button>
    </div>
  );
}
