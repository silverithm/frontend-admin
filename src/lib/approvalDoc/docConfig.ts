/**
 * 문서형 결재 — 공통 상수.
 * 서버 소독 규칙(ApprovalDocSanitizer)과 같은 숫자를 쓴다. 바꿀 때는 CONTRACT.md §1.4와 함께.
 */
export const DOC_LIMITS = {
  /** 사진 한 장(데이터 주소 기준) 최대 바이트 */
  imageBytes: 800 * 1024,
  /** 문서 하나에 넣을 수 있는 사진 수 */
  imageCount: 12,
  /** 사진 전체 합계 최대 바이트 */
  imageTotalBytes: 4 * 1024 * 1024,
  /** 사진을 줄일 때 긴 변 최대 픽셀 */
  imageMaxSide: 1280,
  imageJpegQuality: 0.8,
  /** 본문 글자 수 상한 */
  textChars: 200_000,
  /** HTML 전체 상한(사진 포함) */
  htmlBytes: 6 * 1024 * 1024,
  cells: 600,
  rows: 200,
  cols: 20,
  span: 20,
} as const;

/** 쪽 크기(96dpi, 여백 15mm 기준) — 편집 화면의 A4 경계선 계산에 쓴다 */
export const A4 = {
  portrait: { width: 794, height: 1123 },
  landscape: { width: 1123, height: 794 },
  /** 15mm ≈ 57px */
  margin: 57,
} as const;

/** 쪽 하나에 들어가는 본문 높이(px) */
export function pageBodyHeight(orientation: DocOrientation): number {
  return A4[orientation].height - A4.margin * 2;
}

export type DocOrientation = 'portrait' | 'landscape';

export type BorderWidth = 'none' | 'thin' | 'medium' | 'thick';
export type BorderSide = 'bt' | 'br' | 'bb' | 'bl';
export type VAlign = 'top' | 'middle' | 'bottom';
export type FieldType = 'text' | 'textarea' | 'date' | 'number' | 'select' | 'checkbox';
/** 채울 칸 값 글자 수 상한 — 긴 글 칸만 길다(서버 소독 규칙과 같게) */
export const FIELD_VALUE_MAX: Record<string, number> = { textarea: 5000 };
export const FIELD_VALUE_DEFAULT_MAX = 200;

export const BORDER_WIDTHS: BorderWidth[] = ['none', 'thin', 'medium', 'thick'];
export const BORDER_LABEL: Record<BorderWidth, string> = { none: '없음', thin: '가는 선', medium: '보통 선', thick: '굵은 선' };
export const VALIGN_LABEL: Record<VAlign, string> = { top: '위', middle: '가운데', bottom: '아래' };
export const FIELD_TYPE_LABEL: Record<FieldType, string> = {
  text: '글자',
  textarea: '긴 글',
  date: '날짜',
  number: '숫자',
  select: '선택',
  checkbox: '체크',
};

export const TEXT_COLORS = ['#171717', '#737373', '#a50c25', '#c2410c', '#745b00', '#007004', '#0f766e', '#00458c', '#6d28d9', '#be185d'];
export const HIGHLIGHT_COLORS = ['#fef08a', '#fed7aa', '#bbf7d0', '#bae6fd', '#e9d5ff', '#fbcfe8', '#e5e5e5'];
export const CELL_COLORS = ['#fef3c7', '#dcfce7', '#dbeafe', '#fce7f3', '#e5e7eb', '#f1f1f1'];
export const BORDER_COLORS = ['#171717', '#737373', '#b8b8b8', '#0f766e', '#00458c', '#a50c25', '#745b00', '#007004'];

export const FONT_SIZES = [10, 11, 12, 13, 14, 16, 18, 20, 24, 28];
export const LINE_HEIGHTS: Array<{ label: string; value: string }> = [
  { label: '1.0', value: '1' },
  { label: '1.15', value: '1.15' },
  { label: '1.5', value: '1.5' },
  { label: '2.0', value: '2' },
];
export const SYMBOLS = ['□', '■', '☑', '○', '●', '×', '△', '※', '✓', '→'];

/** 회의록 연동 키 — 서버 MeetingMinutesApprovalBridgeService와 같은 이름 */
export const FIELD_KEYS: Array<{ key: string; label: string }> = [
  { key: 'meeting_name', label: '회의명' },
  { key: 'meeting_datetime', label: '일시' },
  { key: 'meeting_place', label: '장소' },
  { key: 'meeting_attendees', label: '참석자' },
  { key: 'meeting_content', label: '내용' },
];

export const KEY_RE = /^[a-z0-9_]{1,40}$/;
export const GROUP_RE = /^[a-z0-9_]{1,20}$/;
