/** 사진 출근 준비 — EXIF(위치·촬영 시각)는 줄이기 전에 먼저 읽고(줄이면 EXIF가 사라진다), 긴 변 1280px JPEG 0.8로 줄여 base64로 만든다. */
import { base64Of, fitSize, photoMetaFromExif, PHOTO_MAX_SIDE, PHOTO_QUALITY, type PhotoMeta } from '@/lib/lab/transportPhoto';

export interface PreparedPhoto {
  dataBase64: string;
  /** 화면 미리보기용 */
  previewUrl: string;
  meta: PhotoMeta;
}

async function readMeta(file: File): Promise<PhotoMeta> {
  try {
    const exifr = (await import('exifr')).default;
    const exif = await exifr.parse(file, { gps: true, exif: true, tiff: false, pick: ['DateTimeOriginal', 'CreateDate', 'latitude', 'longitude'] });
    return photoMetaFromExif(exif);
  } catch {
    return {};
  }
}

async function decode(file: File): Promise<{ source: CanvasImageSource; width: number; height: number; close: () => void }> {
  if (typeof createImageBitmap === 'function') {
    try {
      const bmp = await createImageBitmap(file, { imageOrientation: 'from-image' });
      return { source: bmp, width: bmp.width, height: bmp.height, close: () => bmp.close() };
    } catch {
      // 아래 <img> 방식으로 다시 시도
    }
  }
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.decoding = 'async';
    img.src = url;
    await img.decode();
    return { source: img, width: img.naturalWidth, height: img.naturalHeight, close: () => undefined };
  } finally {
    URL.revokeObjectURL(url);
  }
}

export async function preparePhoto(file: File): Promise<PreparedPhoto> {
  const meta = await readMeta(file); // 먼저 읽는다
  const img = await decode(file);
  try {
    const { width, height } = fitSize(img.width, img.height, PHOTO_MAX_SIDE);
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('사진을 줄이지 못했어요');
    ctx.drawImage(img.source, 0, 0, width, height);
    const dataUrl = canvas.toDataURL('image/jpeg', PHOTO_QUALITY);
    return { dataBase64: base64Of(dataUrl), previewUrl: dataUrl, meta };
  } finally {
    img.close();
  }
}
