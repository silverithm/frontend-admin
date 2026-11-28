import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const read = (p: string) => readFileSync(join(ROOT, p), 'utf8');

test('/attend 공개 페이지는 noindex이고 sitemap에 없다', () => {
  assert.match(read('src/app/attend/layout.tsx'), /index:\s*false/);
  assert.doesNotMatch(read('src/app/sitemap.ts'), /\/attend/);
});

test('/attend는 로그인 보호 경로가 아니다 (QR을 카메라로 찍은 사람이 로그인 없이 열린다)', () => {
  const guard = read('src/components/SubscriptionGuard.tsx');
  const m = /PROTECTED_PATHS\s*=\s*\[([\s\S]*?)\]/.exec(guard);
  assert.ok(m, 'PROTECTED_PATHS를 찾지 못했다');
  assert.doesNotMatch(m![1], /attend/);
});
