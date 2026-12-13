import { DOC_LIMITS } from '@/lib/approvalDoc/docConfig';
import { dataUriBytes } from '@/lib/approvalDoc/docStyle';

/** 긴 변이 max 를 넘으면 비율대로 줄인 크기 */
export function fitSize(w: number, h: number, max: number = DOC_LIMITS.imageMaxSide): { w: number; h: number } {
  const longest = Math.max(w, h);
  if (longest <= max) return { w, h };
  const r = max / longest;
  return { w: Math.max(1, Math.round(w * r)), h: Math.max(1, Math.round(h * r)) };
}

export type CompressResult = { ok: true; dataUrl: string; bytes: number } | { ok: false; reason: string };

/** 사진을 줄여 JPEG(투명하면 PNG) data: 주소로 만든다. 한 장 800KB 를 넘으면 더 줄여 보고, 그래도 크면 거절. */
export async function compressImage(file: File): Promise<CompressResult> {
  if (!/^image\/(png|jpeg|webp|gif|heic|heif|bmp)$/.test(file.type) && !file.type.startsWith('image/')) {
    return { ok: false, reason: '사진 파일만 넣을 수 있어요.' };
  }
  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(file);
  } catch {
    return { ok: false, reason: '이 사진은 열 수 없어요. 다른 형식(JPG·PNG)으로 바꿔서 다시 넣어 주세요.' };
  }
  let side: number = DOC_LIMITS.imageMaxSide;
  let quality: number = DOC_LIMITS.imageJpegQuality;
  for (let attempt = 0; attempt < 5; attempt++) {
    const { w, h } = fitSize(bitmap.width, bitmap.height, side);
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    if (!ctx) return { ok: false, reason: '사진을 줄일 수 없었어요.' };
    // 투명한 PNG 가 검게 변하지 않도록 흰 바탕
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, w, h);
    ctx.drawImage(bitmap, 0, 0, w, h);
    const dataUrl = canvas.toDataURL('image/jpeg', quality);
    const bytes = dataUriBytes(dataUrl);
    if (bytes <= DOC_LIMITS.imageBytes) {
      bitmap.close?.();
      return { ok: true, dataUrl, bytes };
    }
    side = Math.round(side * 0.8);
    quality = Math.max(0.5, quality - 0.1);
  }
  bitmap.close?.();
  return { ok: false, reason: '사진이 너무 커서 줄여도 800KB를 넘어요. 더 작은 사진을 넣어 주세요.' };
}

/** 문서 안 사진 수·합계 */
export function imageStats(html: string): { count: number; bytes: number } {
  let count = 0;
  let bytes = 0;
  const re = /<img[^>]+src="(data:image\/[^"]+)"/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(html)) !== null) {
    count++;
    bytes += dataUriBytes(m[1]);
  }
  return { count, bytes };
}

/** 사진을 더 넣을 수 있는가. 못 넣으면 안내 문구. */
export function canAddImage(html: string, addBytes: number): string | null {
  const { count, bytes } = imageStats(html);
  if (count >= DOC_LIMITS.imageCount) return `사진은 한 문서에 ${DOC_LIMITS.imageCount}장까지 넣을 수 있어요.`;
  if (bytes + addBytes > DOC_LIMITS.imageTotalBytes) return '문서 안 사진이 너무 많아요(합쳐서 4MB까지). 사진 몇 장을 빼 주세요.';
  return null;
}
