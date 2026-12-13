import type { DocOrientation } from './docConfig';

/** 본문 모양 규칙의 버전 — 완료된 문서는 저장된 번호의 모양(.carev-doc.v1)대로 계속 보인다 */
export const DOC_FORMAT_VERSION = 1;

export interface DocSchema {
  kind: 'doc';
  v: number;
  docHtml: string;
  orientation: DocOrientation;
  protectHeaders: boolean;
}

export interface DocFormData {
  __v: number;
  __doc: string;
  /** 용지 방향 — 가로일 때만 'landscape'. 완료 문서를 인쇄할 때 양식을 다시 찾지 않으려고 문서에 같이 남긴다 */
  __o?: 'landscape';
  [key: string]: unknown;
}

/** 양식의 formSchema(JSON 문자열 또는 객체)가 문서형이면 풀어서 돌려준다 */
export function parseDocSchema(raw: unknown): DocSchema | null {
  if (!raw) return null;
  try {
    const parsed = typeof raw === 'string' ? JSON.parse(raw) : raw;
    if (!parsed || typeof parsed !== 'object' || (parsed as { kind?: unknown }).kind !== 'doc') return null;
    const p = parsed as Partial<DocSchema>;
    return {
      kind: 'doc',
      v: typeof p.v === 'number' ? p.v : DOC_FORMAT_VERSION,
      docHtml: typeof p.docHtml === 'string' ? p.docHtml : '',
      orientation: p.orientation === 'landscape' ? 'landscape' : 'portrait',
      protectHeaders: p.protectHeaders !== false,
    };
  } catch {
    return null;
  }
}

export function serializeDocSchema(s: Omit<DocSchema, 'kind' | 'v'> & { v?: number }): string {
  return JSON.stringify({ kind: 'doc', v: s.v ?? DOC_FORMAT_VERSION, docHtml: s.docHtml, orientation: s.orientation, protectHeaders: s.protectHeaders });
}

export function isDocFormData(data: unknown): data is DocFormData {
  return !!data && typeof data === 'object' && typeof (data as { __doc?: unknown }).__doc === 'string';
}

export function buildDocFormData(html: string, orientation?: DocOrientation): DocFormData {
  return { __v: DOC_FORMAT_VERSION, __doc: html, ...(orientation === 'landscape' ? { __o: 'landscape' as const } : {}) };
}

/** 문서 모양 번호 → 본문에 붙일 CSS 클래스 */
export function docClassFor(version: number | undefined): string {
  return `carev-doc v${version && version >= 1 ? Math.min(version, DOC_FORMAT_VERSION) : 1}`;
}

export interface DocFieldInfo { key: string; label: string; required: boolean; type: string; value: string }

/** 본문 HTML 안의 채울 칸 목록 — 상신 전 필수 칸 검사에 쓴다 (브라우저에서만 동작) */
export function extractFieldInfos(html: string): DocFieldInfo[] {
  if (typeof DOMParser === 'undefined') return [];
  const doc = new DOMParser().parseFromString(`<div>${html}</div>`, 'text/html');
  return Array.from(doc.querySelectorAll('[data-carev-field]')).map((el, i) => ({
    key: el.getAttribute('data-key') || `f${i}`,
    label: el.getAttribute('data-label') || '채울 칸',
    required: el.getAttribute('data-required') === 'true',
    type: el.getAttribute('data-carev-field') || 'text',
    value: el.getAttribute('data-value') || '',
  }));
}
