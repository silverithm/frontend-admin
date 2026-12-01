/** 사진 출근 — EXIF에서 위치·촬영 시각을 뽑아 서버가 받는 모양으로, 줄일 크기 계산. 순수 함수. */

export const PHOTO_MAX_SIDE = 1280;
export const PHOTO_QUALITY = 0.8;

/** 긴 변이 max를 넘으면 비율을 지켜 줄인다. 이미 작으면 그대로 */
export function fitSize(width: number, height: number, max: number = PHOTO_MAX_SIDE): { width: number; height: number } {
  const longest = Math.max(width, height);
  if (!(longest > max)) return { width, height };
  const k = max / longest;
  return { width: Math.round(width * k), height: Math.round(height * k) };
}

const pad = (n: number) => String(n).padStart(2, '0');

/** Date → 'YYYY-MM-DDTHH:mm:ss'(휴대폰 시계 기준 로컬, 시간대 표시 없음) */
export function localIso(d: Date): string {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
}

export interface ExifLike {
  latitude?: unknown;
  longitude?: unknown;
  DateTimeOriginal?: unknown;
  CreateDate?: unknown;
}

export interface PhotoMeta {
  latitude?: number;
  longitude?: number;
  takenAt?: string;
}

/** exifr가 준 값에서 쓸 수 있는 것만 뽑는다. 좌표는 둘 다 있고 0,0이 아닐 때만 */
export function photoMetaFromExif(exif: ExifLike | null | undefined): PhotoMeta {
  const out: PhotoMeta = {};
  if (!exif) return out;
  const lat = Number(exif.latitude);
  const lng = Number(exif.longitude);
  if (Number.isFinite(lat) && Number.isFinite(lng) && Math.abs(lat) <= 90 && Math.abs(lng) <= 180 && !(lat === 0 && lng === 0)) {
    out.latitude = lat;
    out.longitude = lng;
  }
  const when = exif.DateTimeOriginal ?? exif.CreateDate;
  if (when instanceof Date && !Number.isNaN(when.getTime())) out.takenAt = localIso(when);
  return out;
}

/** data URL에서 base64 부분만 */
export function base64Of(dataUrl: string): string {
  const i = dataUrl.indexOf(',');
  return i >= 0 ? dataUrl.slice(i + 1) : dataUrl;
}
