/**
 * style 속성 걸러내기 — 서버 ApprovalDocSanitizer 의 속성·값 허용 목록과 같은 규칙.
 * jsoup/DOMPurify 모두 style 안의 속성을 골라 주지 못해서 직접 만든 규칙이다.
 */

const COLOR = /^(#[0-9a-fA-F]{3,8}|rgba?\(\s*\d{1,3}\s*,\s*\d{1,3}\s*,\s*\d{1,3}\s*(,\s*(0|1|0?\.\d+)\s*)?\)|[a-zA-Z]{3,20})$/;
const LENGTH = /^-?\d{1,4}(\.\d{1,2})?(px|pt|em|rem|%)?$/;
const POS_LENGTH = /^\d{1,4}(\.\d{1,2})?(px|pt|em|rem|%)?$/;

const ALLOWED: Record<string, RegExp> = {
  color: COLOR,
  'background-color': COLOR,
  'border-color': COLOR,
  'font-size': POS_LENGTH,
  'text-align': /^(left|center|right|justify)$/,
  'vertical-align': /^(top|middle|bottom)$/,
  height: POS_LENGTH,
  width: POS_LENGTH,
  'min-width': POS_LENGTH,
  'border-width': POS_LENGTH,
  'font-weight': /^(normal|bold|[1-9]00)$/,
  'text-decoration': /^(none|underline|line-through)( (underline|line-through))?$/,
  'line-height': /^\d(\.\d{1,2})?$|^\d{1,3}(\.\d{1,2})?(px|pt|em|%)$/,
  // 들여쓰기만 허용하고 음수는 막는다(레이아웃 탈취 방지)
  'margin-left': POS_LENGTH,
  'text-indent': LENGTH,
};

const FORBIDDEN = /url\s*\(|expression|javascript|@import|behavior|-moz-binding|\\/i;

/** 허용된 속성만 남긴 style 문자열. 하나도 안 남으면 빈 문자열. */
export function filterStyle(style: string): string {
  const kept: string[] = [];
  for (const raw of style.split(';')) {
    const idx = raw.indexOf(':');
    if (idx < 0) continue;
    const prop = raw.slice(0, idx).trim().toLowerCase();
    const value = raw.slice(idx + 1).trim();
    const rule = ALLOWED[prop];
    if (!rule || !value || value.length > 80) continue;
    if (FORBIDDEN.test(value)) continue;
    if (!rule.test(value)) continue;
    kept.push(`${prop}:${value}`);
  }
  return kept.join(';');
}

/** data: 그림 주소만 허용 (png/jpeg/webp, base64) */
export const IMAGE_DATA_URI = /^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/]+={0,2}$/;

export function isAllowedImageSrc(src: string): boolean {
  return IMAGE_DATA_URI.test(src);
}

/** 데이터 주소의 대략적인 바이트 수 */
export function dataUriBytes(src: string): number {
  const comma = src.indexOf(',');
  const b64 = comma >= 0 ? src.slice(comma + 1) : '';
  const pad = b64.endsWith('==') ? 2 : b64.endsWith('=') ? 1 : 0;
  return Math.max(0, Math.floor((b64.length * 3) / 4) - pad);
}
