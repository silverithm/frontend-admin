/**
 * 쓰던 내용 자동 백업 (브라우저). 서버 임시저장 사이에 탭이 죽거나 로그인이 풀려도 되살리려는 안전망이다.
 * 키: carev-doc:{회사}:{사용자}:{문서 또는 양식} — 다른 사람 것과 섞이지 않는다. 7일 지나면 버린다.
 */
const PREFIX = 'carev-doc:';
const MAX_AGE_MS = 7 * 24 * 3600 * 1000;

export interface DocBackup { html: string; savedAt: number }

export function backupKey(companyId: string, userId: string, target: string): string {
  return `${PREFIX}${companyId}:${userId}:${target}`;
}

function storage(): Storage | null {
  try { return typeof window === 'undefined' ? null : window.localStorage; } catch { return null; }
}

export function saveBackup(key: string, html: string, now = Date.now()): void {
  const s = storage();
  if (!s) return;
  try { s.setItem(key, JSON.stringify({ html, savedAt: now } satisfies DocBackup)); } catch { /* 용량 초과 — 백업은 덤이라 조용히 넘어간다 */ }
}

export function loadBackup(key: string, now = Date.now()): DocBackup | null {
  const s = storage();
  if (!s) return null;
  try {
    const raw = s.getItem(key);
    if (!raw) return null;
    const b = JSON.parse(raw) as DocBackup;
    if (typeof b?.html !== 'string' || typeof b?.savedAt !== 'number') { s.removeItem(key); return null; }
    if (now - b.savedAt > MAX_AGE_MS) { s.removeItem(key); return null; }
    return b;
  } catch { return null; }
}

export function clearBackup(key: string): void {
  try { storage()?.removeItem(key); } catch { /* noop */ }
}

/** 로그아웃 때 — 공용 PC 에 남지 않게 문서 백업을 전부 지운다 */
export function clearAllBackups(): void {
  const s = storage();
  if (!s) return;
  try {
    const keys: string[] = [];
    for (let i = 0; i < s.length; i++) { const k = s.key(i); if (k && k.startsWith(PREFIX)) keys.push(k); }
    keys.forEach((k) => s.removeItem(k));
  } catch { /* noop */ }
}
