/**
 * 결재 흐름(병렬·합의·대결·공람·시행문·관련 문서) 표시 — 웹은 모든 결재 요청에 이 헤더를 보낸다.
 * 서버는 헤더가 없는 옛 클라이언트에는 새 개념(합의→검토 하향, 새 필드 제거)을 내려 준다.
 * 중간 프록시는 이 헤더를 백엔드까지 그대로 넘겨야 한다.
 */
export const CAREV_FLOW_HEADER = 'X-Carev-Flow';

/** 요청에 들어온 X-Carev-Flow를 백엔드로 보낼 헤더 묶음에 옮긴다 */
export function forwardFlowHeader(request: { headers: { get(name: string): string | null } }, target: Record<string, string>) {
  const value = request.headers.get(CAREV_FLOW_HEADER.toLowerCase());
  if (value) target[CAREV_FLOW_HEADER] = value;
}
