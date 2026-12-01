import test from 'node:test';
import assert from 'node:assert/strict';
import { fitSize, localIso, photoMetaFromExif, base64Of } from './transportPhoto.ts';

test('긴 변을 1280으로 줄인다', () => {
  assert.deepEqual(fitSize(4000, 3000), { width: 1280, height: 960 });
  assert.deepEqual(fitSize(3000, 4000), { width: 960, height: 1280 });
  assert.deepEqual(fitSize(800, 600), { width: 800, height: 600 });
  assert.deepEqual(fitSize(1280, 720), { width: 1280, height: 720 });
});

test('로컬 시각 글자', () => {
  assert.equal(localIso(new Date(2026, 11, 1, 8, 5, 9)), '2026-12-01T08:05:09');
});

test('EXIF에서 위치와 촬영 시각을 뽑는다', () => {
  const m = photoMetaFromExif({ latitude: 35.17, longitude: 128.08, DateTimeOriginal: new Date(2026, 11, 1, 8, 5, 0) });
  assert.deepEqual(m, { latitude: 35.17, longitude: 128.08, takenAt: '2026-12-01T08:05:00' });
});

test('위치가 없거나 0,0이면 좌표를 안 보내고, CreateDate를 대신 쓴다', () => {
  assert.deepEqual(photoMetaFromExif({ latitude: 0, longitude: 0 }), {});
  assert.deepEqual(photoMetaFromExif({ latitude: 35.1 }), {});
  assert.deepEqual(photoMetaFromExif(null), {});
  assert.equal(photoMetaFromExif({ CreateDate: new Date(2026, 0, 2, 3, 4, 5) }).takenAt, '2026-01-02T03:04:05');
  assert.deepEqual(photoMetaFromExif({ DateTimeOriginal: new Date('nope') }), {});
});

test('data URL에서 base64만', () => {
  assert.equal(base64Of('data:image/jpeg;base64,AAAA'), 'AAAA');
  assert.equal(base64Of('AAAA'), 'AAAA');
});
