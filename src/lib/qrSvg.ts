/**
 * 서버가 그려 준 QR(SVG 문자열)을 화면에 끼우기 전에 거른다.
 * 서버가 만든 값이지만 innerHTML로 들어가므로 스크립트·이벤트 속성·바깥 참조는 지운다.
 * 형태가 <svg>가 아니면 null — 그리지 않는다.
 */
export function sanitizeQrSvg(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const s = raw.trim();
  if (!/^<svg[\s>]/i.test(s) && !/^<\?xml[\s\S]*?<svg[\s>]/i.test(s)) return null;
  const svg = s.slice(s.search(/<svg[\s>]/i));
  return svg
    .replace(/<script[\s\S]*?<\/script>/gi, '')
    .replace(/<foreignObject[\s\S]*?<\/foreignObject>/gi, '')
    .replace(/\son\w+\s*=\s*("[^"]*"|'[^']*'|[^\s>]+)/gi, '')
    .replace(/(href|xlink:href)\s*=\s*("[^"]*"|'[^']*')/gi, '');
}
