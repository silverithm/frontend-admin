/**
 * 공지 첨부 — 붙여넣기·끌어놓기·단추로 들어온 파일을 걸러 첨부함에 넣는 규칙.
 * 사진은 본문에 끼우지 않고 첨부함(썸네일 줄)에 둔다.
 */
export const MAX_NOTICE_ATTACHMENTS = 10;
export const MAX_NOTICE_ATTACHMENT_BYTES = 20 * 1024 * 1024;

export type AttachmentKind = 'IMAGE' | 'FILE';

export interface FileLike {
  name: string;
  size: number;
  type: string;
}

export function classifyAttachment(file: Pick<FileLike, 'type' | 'name'>): AttachmentKind {
  if (file.type.startsWith('image/')) return 'IMAGE';
  return /\.(png|jpe?g|gif|webp|heic|heif|bmp)$/i.test(file.name) ? 'IMAGE' : 'FILE';
}

/** 클립보드에서 이미지 파일만 뽑는다. 글자(텍스트)·HTML 항목은 건드리지 않는다. */
export function pickPastedImages(items: ArrayLike<{ kind: string; type: string; getAsFile(): File | null }> | null | undefined): File[] {
  if (!items) return [];
  const out: File[] = [];
  for (let i = 0; i < items.length; i++) {
    const it = items[i];
    if (it.kind === 'file' && it.type.startsWith('image/')) {
      const f = it.getAsFile();
      if (f) out.push(f);
    }
  }
  return out;
}

/** 끌어놓은 것 중 파일만 (폴더·글자 제외) */
export function pickDroppedFiles(files: ArrayLike<File> | null | undefined): File[] {
  if (!files) return [];
  const out: File[] = [];
  for (let i = 0; i < files.length; i++) {
    const f = files[i];
    // 폴더는 크기 0·타입 없음으로 오는 일이 있다 — 이름 없는 것만 거른다
    if (f && f.name) out.push(f);
  }
  return out;
}

/** 붙여넣은 사진은 이름이 늘 image.png라 구분이 안 된다 — 시각으로 이름을 붙인다 */
export function pastedImageName(file: Pick<FileLike, 'name' | 'type'>, now: Date, seq: number): string {
  const generic = /^image\.(png|jpe?g|gif|webp)$/i.test(file.name) || !file.name;
  if (!generic) return file.name;
  const ext = (file.type.split('/')[1] || 'png').replace('jpeg', 'jpg');
  const pad = (n: number) => String(n).padStart(2, '0');
  const stamp = `${pad(now.getHours())}${pad(now.getMinutes())}${pad(now.getSeconds())}`;
  return `붙여넣은 사진-${stamp}${seq > 0 ? `-${seq + 1}` : ''}.${ext}`;
}

/** 서버가 받는 파일 — 사진 전부 + 문서·압축 몇 가지 */
const ALLOWED_FILE_EXT = /\.(hwp|hwpx|doc|docx|pdf|xls|xlsx|ppt|pptx|txt|csv|zip)$/i;
export function isAllowedAttachment(file: Pick<FileLike, 'name' | 'type'>): boolean {
  return classifyAttachment(file) === 'IMAGE' || ALLOWED_FILE_EXT.test(file.name);
}

export interface AttachmentRejection {
  name: string;
  reason: 'TOO_MANY' | 'TOO_BIG' | 'EMPTY' | 'TYPE';
}

/** 지금 N개가 있을 때 files를 더하면 — 받을 것과 못 받을 것(이유 포함) */
export function admitAttachments<F extends FileLike>(
  existingCount: number,
  files: readonly F[],
): { accepted: F[]; rejected: AttachmentRejection[] } {
  const accepted: F[] = [];
  const rejected: AttachmentRejection[] = [];
  for (const f of files) {
    if (f.size <= 0) rejected.push({ name: f.name, reason: 'EMPTY' });
    else if (!isAllowedAttachment(f)) rejected.push({ name: f.name, reason: 'TYPE' });
    else if (f.size > MAX_NOTICE_ATTACHMENT_BYTES) rejected.push({ name: f.name, reason: 'TOO_BIG' });
    else if (existingCount + accepted.length >= MAX_NOTICE_ATTACHMENTS) rejected.push({ name: f.name, reason: 'TOO_MANY' });
    else accepted.push(f);
  }
  return { accepted, rejected };
}

export function rejectionMessage(r: AttachmentRejection): string {
  switch (r.reason) {
    case 'TOO_BIG': return `${r.name}: 파일은 20MB까지 올릴 수 있어요`;
    case 'TOO_MANY': return `${r.name}: 첨부는 최대 ${MAX_NOTICE_ATTACHMENTS}개까지예요`;
    case 'TYPE': return `${r.name}: 사진, 한글·워드·엑셀·파워포인트·PDF·텍스트·CSV·ZIP 파일만 올릴 수 있어요`;
    default: return `${r.name}: 빈 파일이에요`;
  }
}

export function formatFileSize(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes < 0) return '';
  if (bytes < 1024) return `${bytes}B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)}KB`;
  return `${Math.round((bytes / (1024 * 1024)) * 10) / 10}MB`;
}

/**
 * 이 붙여넣기를 첨부로 가로챌지 — 사진이 있고, 글자(text/plain)가 같이 오지 않았을 때만.
 * 스크린샷·'이미지 복사'는 글자 없이 오고, 엑셀 셀·워드 복사는 글자와 함께 미리보기 사진이 딸려 온다.
 * 후자를 가로채면 글을 붙여 넣었는데 사진 첨부가 생긴다.
 */
export function shouldCaptureImagePaste(clipboardTypes: readonly string[], imageCount: number): boolean {
  return imageCount > 0 && !clipboardTypes.includes('text/plain');
}
