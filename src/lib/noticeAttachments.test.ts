import test from 'node:test';
import assert from 'node:assert/strict';
import {
  classifyAttachment, shouldCaptureImagePaste, pickPastedImages, pickDroppedFiles, pastedImageName, admitAttachments, rejectionMessage, formatFileSize,
  MAX_NOTICE_ATTACHMENTS, MAX_NOTICE_ATTACHMENT_BYTES,
} from './noticeAttachments.ts';

const file = (name: string, type: string, size = 100) => ({ name, type, size }) as unknown as File;

test('종류 분류 — 타입이 비어도 확장자로 사진을 알아본다', () => {
  assert.equal(classifyAttachment({ name: 'a.png', type: 'image/png' }), 'IMAGE');
  assert.equal(classifyAttachment({ name: 'a.HEIC', type: '' }), 'IMAGE');
  assert.equal(classifyAttachment({ name: '계획서.pdf', type: 'application/pdf' }), 'FILE');
});

test('붙여넣기 — 이미지 파일만 뽑고 글자·HTML 항목은 건드리지 않는다', () => {
  const png = file('image.png', 'image/png');
  const items = [
    { kind: 'string', type: 'text/plain', getAsFile: () => null },
    { kind: 'string', type: 'text/html', getAsFile: () => null },
    { kind: 'file', type: 'image/png', getAsFile: () => png },
    { kind: 'file', type: 'application/pdf', getAsFile: () => file('a.pdf', 'application/pdf') },
  ];
  assert.deepEqual(pickPastedImages(items), [png]);
  assert.deepEqual(pickPastedImages(null), []);
  assert.deepEqual(pickPastedImages([{ kind: 'string', type: 'text/plain', getAsFile: () => null }]), []);
});

test('끌어놓기 — 이름 없는 항목은 거른다', () => {
  const a = file('a.pdf', 'application/pdf');
  assert.deepEqual(pickDroppedFiles([a, file('', '')]), [a]);
});

test('붙여넣은 사진 이름 — 흔한 image.png는 시각으로, 제 이름은 그대로', () => {
  const now = new Date(2026, 10, 28, 9, 5, 7);
  assert.equal(pastedImageName({ name: 'image.png', type: 'image/png' }, now, 0), '붙여넣은 사진-090507.png');
  assert.equal(pastedImageName({ name: 'image.png', type: 'image/png' }, now, 1), '붙여넣은 사진-090507-2.png');
  assert.equal(pastedImageName({ name: '현관.jpg', type: 'image/jpeg' }, now, 0), '현관.jpg');
  assert.equal(pastedImageName({ name: '', type: 'image/jpeg' }, now, 0), '붙여넣은 사진-090507.jpg');
});

test('개수·크기 한도', () => {
  const ok = { name: 'a', size: 10, type: 'image/png' };
  const r1 = admitAttachments(8, [ok, ok, ok]);
  assert.equal(r1.accepted.length, 2);
  assert.deepEqual(r1.rejected.map((x) => x.reason), ['TOO_MANY']);

  const big = { name: 'big.zip', size: MAX_NOTICE_ATTACHMENT_BYTES + 1, type: 'application/zip' };
  const r2 = admitAttachments(0, [big, { name: 'empty', size: 0, type: '' }]);
  assert.deepEqual(r2.rejected.map((x) => x.reason), ['TOO_BIG', 'EMPTY']);
  assert.equal(admitAttachments(0, [{ ...ok, size: MAX_NOTICE_ATTACHMENT_BYTES }]).accepted.length, 1);
  assert.equal(MAX_NOTICE_ATTACHMENTS, 10);
});

test('거절 문구와 크기 표기', () => {
  assert.match(rejectionMessage({ name: 'x.zip', reason: 'TOO_BIG' }), /20MB/);
  assert.match(rejectionMessage({ name: 'x', reason: 'TOO_MANY' }), /최대 10개/);
  assert.equal(formatFileSize(512), '512B');
  assert.equal(formatFileSize(2048), '2KB');
  assert.equal(formatFileSize(5.5 * 1024 * 1024), '5.5MB');
});

test('붙여넣기를 가로채는 때 — 사진만 올 때, 글이 같이 오면 글을 살린다', () => {
  assert.equal(shouldCaptureImagePaste(['Files'], 1), true);
  assert.equal(shouldCaptureImagePaste(['text/html', 'Files'], 1), true); // 웹에서 '이미지 복사'
  assert.equal(shouldCaptureImagePaste(['text/plain', 'text/html', 'Files'], 1), false); // 엑셀·워드
  assert.equal(shouldCaptureImagePaste(['text/plain'], 0), false);
  assert.equal(shouldCaptureImagePaste([], 0), false);
});

test('서버가 받는 형식만 — 사진과 문서·압축', async () => {
  const { isAllowedAttachment, admitAttachments: admit } = await import('./noticeAttachments.ts');
  assert.equal(isAllowedAttachment({ name: 'a.hwpx', type: '' }), true);
  assert.equal(isAllowedAttachment({ name: 'a.ZIP', type: 'application/zip' }), true);
  assert.equal(isAllowedAttachment({ name: 'a.heic', type: '' }), true);
  assert.equal(isAllowedAttachment({ name: 'a.exe', type: 'application/x-msdownload' }), false);
  assert.deepEqual(admit(0, [{ name: 'a.exe', size: 5, type: '' }]).rejected.map((r) => r.reason), ['TYPE']);
});
