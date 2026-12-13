import test from 'node:test';
import assert from 'node:assert/strict';
import { buildZip, crc32, uniqueName } from './zipStore.ts';

test('CRC32 — 알려진 값(“123456789” = cbf43926)', () => {
  assert.equal(crc32(new TextEncoder().encode('123456789')), 0xcbf43926);
  assert.equal(crc32(new Uint8Array()), 0);
});

test('같은 이름은 (2), (3)을 붙여 겹치지 않는다', () => {
  const used = new Set<string>();
  assert.equal(uniqueName('공문.pdf', used), '공문.pdf');
  assert.equal(uniqueName('공문.pdf', used), '공문 (2).pdf');
  assert.equal(uniqueName('공문.pdf', used), '공문 (3).pdf');
  assert.equal(uniqueName('이름만', used), '이름만');
  assert.equal(uniqueName('이름만', used), '이름만 (2)');
});

test('ZIP 구조 — 중앙 목록·끝 기록·위치·CRC가 맞고 한글 이름이 UTF-8로 들어간다', () => {
  const a = new TextEncoder().encode('첫 번째 파일 내용');
  const b = new Uint8Array([1, 2, 3, 4, 5]);
  const zip = buildZip([
    { name: '공문_휴가 신청.pdf', data: a, modified: new Date(2026, 11, 14, 9, 30, 10) },
    { name: 'b.bin', data: b },
  ]);
  const v = new DataView(zip.buffer, zip.byteOffset, zip.byteLength);
  const endAt = zip.length - 22;
  assert.equal(v.getUint32(endAt, true), 0x06054b50);
  assert.equal(v.getUint16(endAt + 10, true), 2);
  const centralSize = v.getUint32(endAt + 12, true);
  const centralAt = v.getUint32(endAt + 16, true);
  assert.equal(centralAt + centralSize, endAt);

  let at = centralAt;
  const found: { name: string; crc: number; offset: number; size: number }[] = [];
  for (let i = 0; i < 2; i += 1) {
    assert.equal(v.getUint32(at, true), 0x02014b50);
    assert.equal(v.getUint16(at + 8, true) & 0x0800, 0x0800);
    const nameLen = v.getUint16(at + 28, true);
    found.push({
      name: new TextDecoder().decode(zip.subarray(at + 46, at + 46 + nameLen)),
      crc: v.getUint32(at + 16, true),
      size: v.getUint32(at + 24, true),
      offset: v.getUint32(at + 42, true),
    });
    at += 46 + nameLen;
  }
  assert.deepEqual(found.map((f) => f.name), ['공문_휴가 신청.pdf', 'b.bin']);

  for (const [index, entry] of [a, b].entries()) {
    const f = found[index];
    assert.equal(v.getUint32(f.offset, true), 0x04034b50);
    const nameLen = v.getUint16(f.offset + 26, true);
    const dataAt = f.offset + 30 + nameLen;
    const stored = zip.subarray(dataAt, dataAt + f.size);
    assert.deepEqual([...stored], [...entry]);
    assert.equal(crc32(stored), f.crc);
  }
});

test('빈 묶음도 올바른 ZIP(끝 기록만)', () => {
  const zip = buildZip([]);
  assert.equal(zip.length, 22);
});
