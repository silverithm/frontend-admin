'use client';

import { useState } from 'react';
import DocEditor from './DocEditor';
import { DOC_PRESETS } from '@/lib/approvalDoc/docPresets';
import type { DocOrientation } from '@/lib/approvalDoc/docConfig';

export interface DocTemplateDraft {
  docHtml: string;
  orientation: DocOrientation;
  protectHeaders: boolean;
}

interface Props {
  value: DocTemplateDraft;
  onChange: (next: DocTemplateDraft) => void;
  /** 전체 화면 작업 공간 안 — 용지 방향·머리칸 보호는 위쪽 바(DocTemplateOptions)에 둔다 */
  workspace?: boolean;
}

const isBlank = (html: string) => !html.replace(/<[^>]*>/g, '').trim() && !/<(table|img|span[^>]*data-carev-field)/.test(html);

/** 문서형 양식 만들기 — 예시에서 시작하거나 빈 문서에서 표·채울 칸을 직접 넣는다 */
/** 용지 방향·머리칸 보호 — 작업 공간의 위쪽 바에 놓는다 */
export function DocTemplateOptions({ value, onChange }: Props) {
  return (
    <>
      <span className="carev-ws-chip">
        용지
        {(['portrait', 'landscape'] as const).map((o) => (
          <button
            key={o} type="button" className={`carev-chip-btn${value.orientation === o ? ' is-on' : ''}`}
            aria-pressed={value.orientation === o}
            onClick={() => onChange({ ...value, orientation: o })}
          >
            {o === 'portrait' ? '세로' : '가로'}
          </button>
        ))}
      </span>
      <label className="carev-ws-chip">
        <input type="checkbox" checked={value.protectHeaders} onChange={(e) => onChange({ ...value, protectHeaders: e.target.checked })} />
        머리칸 고치지 못하게
      </label>
    </>
  );
}

export default function DocTemplateBuilder({ value, onChange, workspace = false }: Props) {
  // 예시를 고르면 편집기를 새로 마운트해 그 내용으로 시작한다
  const [seed, setSeed] = useState(0);
  const blank = isBlank(value.docHtml);

  return (
    <div className="carev-doc-builder" style={{ display: 'flex', flexDirection: 'column', gap: 10, ...(workspace ? { minHeight: '100%' } : {}) }}>
      {blank && (
        <div>
          <div className="carev-menu-title" style={{ marginTop: 0 }}>예시에서 시작하기</div>
          <div className="carev-chip-row">
            {DOC_PRESETS.map((p) => (
              <button
                key={p.id} type="button" className="carev-chip-btn" title={p.description}
                onClick={() => { onChange({ ...value, docHtml: p.html, orientation: p.orientation }); setSeed((n) => n + 1); }}
              >
                {p.name}
              </button>
            ))}
          </div>
          <div style={{ fontSize: 12, color: 'var(--color-text-secondary, #737373)' }}>
            예시를 골라 고치거나, 아래 빈 종이에 표와 채울 칸을 직접 넣어도 돼요.
          </div>
        </div>
      )}
      {!workspace && (
      <div style={{ display: 'flex', gap: 14, alignItems: 'center', flexWrap: 'wrap', fontSize: 13 }}>
        <span>용지 방향</span>
        <div className="carev-chip-row" style={{ margin: 0 }}>
          {(['portrait', 'landscape'] as const).map((o) => (
            <button
              key={o} type="button" className={`carev-chip-btn${value.orientation === o ? ' is-on' : ''}`}
              aria-pressed={value.orientation === o}
              onClick={() => onChange({ ...value, orientation: o })}
            >
              {o === 'portrait' ? '세로' : '가로'}
            </button>
          ))}
        </div>
        <label style={{ display: 'inline-flex', gap: 6, alignItems: 'center' }}>
          <input
            type="checkbox" checked={value.protectHeaders}
            onChange={(e) => onChange({ ...value, protectHeaders: e.target.checked })}
          />
          쓰는 사람이 머리칸(제목 칸)을 못 고치게 하기
        </label>
      </div>
      )}
      <DocEditor
        key={`builder:${seed}`}
        html={value.docHtml}
        mode="builder"
        orientation={value.orientation}
        minHeight={360}
        workspace={workspace}
        onChange={(html) => onChange({ ...value, docHtml: html })}
      />
    </div>
  );
}
