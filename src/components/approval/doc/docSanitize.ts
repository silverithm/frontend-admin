import DOMPurify from 'dompurify';
import { filterStyle, isAllowedImageSrc, dataUriBytes } from '@/lib/approvalDoc/docStyle';
import { DOC_LIMITS, GROUP_RE, KEY_RE } from '@/lib/approvalDoc/docConfig';

/** 서버 ApprovalDocSanitizer 와 같은 허용 목록 (CONTRACT.md §1.4) */
const TAGS = [
  'p', 'br', 'strong', 'b', 'em', 'i', 'u', 's', 'strike', 'span', 'ul', 'ol', 'li',
  'table', 'thead', 'tbody', 'tr', 'th', 'td', 'colgroup', 'col', 'hr', 'h1', 'h2', 'h3',
  'mark', 'blockquote', 'div', 'img',
];
const ATTRS = [
  'style', 'colspan', 'rowspan', 'colwidth', 'src', 'alt',
  'data-indent', 'data-bt', 'data-br', 'data-bb', 'data-bl', 'data-bc', 'data-va', 'data-rh',
  'data-fit', 'data-align', 'data-protect', 'data-pagebreak',
  'data-carev-field', 'data-key', 'data-label', 'data-required', 'data-options', 'data-value',
  'data-calc', 'data-sum-group', 'data-field-key', 'data-w', 'data-color',
];

const BORDER = /^(none|thin|medium|thick)$/;
const HEX = /^#[0-9a-fA-F]{3,6}$/;
const INT = /^\d{1,4}$/;

/** 속성별 값 검사 — 통과하지 못하면 속성을 지운다 */
function validAttr(name: string, value: string): boolean {
  switch (name) {
    case 'data-bt': case 'data-br': case 'data-bb': case 'data-bl': return BORDER.test(value);
    case 'data-bc': return HEX.test(value);
    case 'data-va': return /^(top|middle|bottom)$/.test(value);
    case 'data-rh': { const n = Number(value); return INT.test(value) && n >= 16 && n <= 800; }
    case 'data-fit': return /^(page|content)$/.test(value);
    case 'data-align': return /^(left|center)$/.test(value);
    case 'data-protect': case 'data-pagebreak': return value === '1';
    case 'data-indent': return /^[0-8]$/.test(value);
    case 'colspan': case 'rowspan': { const n = Number(value); return /^\d{1,2}$/.test(value) && n >= 1 && n <= 20; }
    case 'colwidth': return /^\d{1,4}(,\d{1,4})*$/.test(value);
    case 'data-carev-field': return /^(text|textarea|date|number|select|checkbox)$/.test(value);
    case 'data-key': case 'data-field-key': return KEY_RE.test(value);
    case 'data-sum-group': return GROUP_RE.test(value);
    case 'data-label': return value.length <= 40;
    case 'data-required': return value === 'true' || value === 'false';
    case 'data-options': return value.length <= 500;
    case 'data-value': return value.length <= 5000; // 긴 글 칸만 길다 — 칸 종류별 상한은 FieldNode 가 걸러 읽는다
    case 'data-calc': return /^sum:[a-z0-9_]{1,20}$/.test(value);
    case 'data-w': { const n = Number(value); return INT.test(value) && n >= 20 && n <= 1000; }
    case 'data-color': return /^(#[0-9a-fA-F]{3,8}|rgba?\([\d\s,.%]+\))$/.test(value);
    case 'alt': return value.length <= 100;
    default: return true;
  }
}

let purify: ReturnType<typeof DOMPurify> | null = null;
/** 이 앱의 다른 DOMPurify 호출(광장·리치텍스트)에 훅이 번지지 않게 전용 인스턴스를 쓴다 */
function install(): ReturnType<typeof DOMPurify> {
  if (purify) return purify;
  purify = DOMPurify(window);
  purify.addHook('uponSanitizeAttribute', (node, data) => {
    const name = data.attrName;
    if (name === 'style') {
      const next = filterStyle(data.attrValue);
      if (!next) data.keepAttr = false;
      else data.attrValue = next;
      return;
    }
    if (name === 'src') {
      if (node.nodeName !== 'IMG' || !isAllowedImageSrc(data.attrValue) || dataUriBytes(data.attrValue) > DOC_LIMITS.imageBytes) data.keepAttr = false;
      data.forceKeepAttr = !!data.keepAttr;
      return;
    }
    if (!validAttr(name, data.attrValue)) { data.keepAttr = false; return; }
    // DOMPurify 는 값이 'sum:amount'·'비고: …' 처럼 콜론이 있으면 주소(javascript: 같은)로 의심해 버린다.
    // 우리 허용 목록 속성은 위에서 값까지 검사했으므로 그 검사를 건너뛰게 한다. (목록 밖 속성은 건드리지 않는다)
    if (ATTRS.includes(name)) data.forceKeepAttr = true;
  });
  return purify;
}

/** 문서형 결재 본문 소독(보여 주기·붙여넣기·불러오기 공통) */
export function sanitizeDocHtml(html: string): string {
  if (typeof window === 'undefined') return ''; // 서버 렌더에서는 원본을 돌려주지 않는다
  return install().sanitize(html || '', {
    ALLOWED_TAGS: TAGS,
    ALLOWED_ATTR: ATTRS,
    ALLOW_DATA_ATTR: false,
    ALLOW_ARIA_ATTR: false,
    // img 의 data: 주소는 위 훅이 따로 검사한다
    ADD_DATA_URI_TAGS: ['img'],
  });
}

/** 표 안 표 풀기 — 서버 소독과 같은 규칙(안쪽 표는 글자만 남김) */
export function flattenNestedTables(root: HTMLElement) {
  root.querySelectorAll('table table').forEach((inner) => {
    const outerCell = inner.closest('td,th');
    if (!outerCell || !outerCell.parentElement?.closest('table')) {
      /* 최상위 안쪽 표만 처리 */
    }
    const p = inner.ownerDocument.createElement('p');
    p.textContent = (inner.textContent || '').replace(/\s+/g, ' ').trim();
    inner.replaceWith(p);
  });
}
