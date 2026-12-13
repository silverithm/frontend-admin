import type { ApprovalLink, ApprovalStatus } from '@/types/approval';

/** 한 문서에 연결할 수 있는 관련 문서 수 (서버와 같다) */
export const MAX_RELATED_DOCS = 10;

const STATUS_TEXT: Record<ApprovalStatus, string> = {
  DRAFT: '임시저장',
  PENDING: '진행중',
  APPROVED: '승인됨',
  REJECTED: '반려됨',
};

export function linkStatusText(status: ApprovalStatus | undefined): string {
  return status ? STATUS_TEXT[status] ?? '' : '';
}

/** 칩에 보일 이름 — 열람 권한이 없으면 제목을 가린다 */
export function linkTitle(link: ApprovalLink): string {
  if (!link.accessible) return '열람 권한이 없는 문서';
  return link.title?.trim() || `문서 #${link.id}`;
}

/** 이미 연결돼 있으면 빼고, 없으면 더한다. 한도를 넘으면 그대로 둔다 */
export function toggleLink(list: ApprovalLink[], link: ApprovalLink): ApprovalLink[] {
  const exists = list.some((item) => String(item.id) === String(link.id));
  if (exists) return list.filter((item) => String(item.id) !== String(link.id));
  return list.length >= MAX_RELATED_DOCS ? list : [...list, link];
}

/** 선택 목록이 서버에 있던 것과 같은지 — 같으면 저장 요청을 보내지 않는다 */
export function sameLinkSet(a: ApprovalLink[], b: ApprovalLink[]): boolean {
  if (a.length !== b.length) return false;
  const ids = new Set(a.map((item) => String(item.id)));
  return b.every((item) => ids.has(String(item.id)));
}

/** 관련 문서를 연결·변경할 수 있는 문서 상태 — 임시저장·진행 중만 (서버 규칙) */
export function canEditLinks(status: ApprovalStatus): boolean {
  return status === 'DRAFT' || status === 'PENDING';
}
