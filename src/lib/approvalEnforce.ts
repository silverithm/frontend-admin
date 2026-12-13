/** 시행문 수신처 — 서버 상한과 같다(500자) */
export const RECIPIENT_MAX = 500;

/** 오류 문구(해요체). 문제가 없으면 null */
export function validateRecipient(text: string): string | null {
  const trimmed = text.trim();
  if (!trimmed) return '수신처를 적어 주세요';
  if (trimmed.length > RECIPIENT_MAX) return `수신처는 ${RECIPIENT_MAX}자까지 쓸 수 있어요`;
  return null;
}
