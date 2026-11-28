import test from 'node:test';
import assert from 'node:assert/strict';
import { sanitizeQrSvg } from './qrSvg.ts';

test('정상 SVG는 그대로', () => {
  const svg = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 2 2"><rect width="1" height="1"/></svg>';
  assert.equal(sanitizeQrSvg(svg), svg);
});
test('XML 머리말은 떼고 SVG만', () => {
  assert.ok(sanitizeQrSvg('<?xml version="1.0"?><svg viewBox="0 0 1 1"></svg>')!.startsWith('<svg'));
});
test('스크립트·이벤트·링크는 지운다', () => {
  const out = sanitizeQrSvg('<svg onload="x()"><script>alert(1)</script><a href="javascript:1"><rect/></a></svg>')!;
  assert.doesNotMatch(out, /script|onload|href/i);
});
test('SVG가 아니면 null', () => {
  assert.equal(sanitizeQrSvg('<div>hi</div>'), null);
  assert.equal(sanitizeQrSvg(''), null);
  assert.equal(sanitizeQrSvg(null), null);
});
