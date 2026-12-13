import type { ApprovalAuditAction } from '@/types/approval';

/** 열람·처리 기록의 행동 이름 — 화면 표와 필터 선택지가 같이 쓴다 */
export const AUDIT_ACTION_LABEL: Record<ApprovalAuditAction, string> = {
  VIEW: '열람',
  CREATE: '작성',
  EDIT: '수정',
  SUBMIT: '상신',
  APPROVE: '승인',
  REJECT: '반려',
  FORCE: '직권 처리',
  PRINT: '인쇄',
  DOWNLOAD: '내려받기',
  DELETE: '삭제',
};

export const AUDIT_ACTIONS = Object.keys(AUDIT_ACTION_LABEL) as ApprovalAuditAction[];

export function auditActionLabel(action: string): string {
  return AUDIT_ACTION_LABEL[action as ApprovalAuditAction] ?? action;
}

/** 배지 색 — 처리(승인·반려·직권·삭제)는 눈에 띄게, 열람·인쇄는 중립 */
export function auditActionVariant(action: string): 'neutral' | 'teal' | 'red' | 'yellow' {
  if (action === 'APPROVE' || action === 'SUBMIT') return 'teal';
  if (action === 'REJECT' || action === 'DELETE') return 'red';
  if (action === 'FORCE') return 'yellow';
  return 'neutral';
}

/** 시각 표기: 2026-12-14T09:05:03.123456 → 12.14 09:05:03 (해가 다르면 연도 포함) */
export function formatAuditTime(value: string, now: Date = new Date()): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})[T ](\d{2}):(\d{2}):?(\d{2})?/.exec(value);
  if (!match) return value;
  const [, y, mo, d, h, mi, s] = match;
  const base = `${mo}.${d} ${h}:${mi}:${s ?? '00'}`;
  return y === String(now.getFullYear()) ? base : `${y}.${base}`;
}
