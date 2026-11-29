/**
 * 실패 알림에 '다음에 할 일'을 붙인다 (2026-11-30 웹 전수 조사, better-writing "Errors say how to fix").
 *
 * '공지사항 삭제에 실패했습니다.'처럼 무엇이 안 됐는지만 말하고 끝나는 알림이 80곳 넘게 있었다.
 * PRODUCT.md 규칙대로 기존 문구는 그대로 두고 뒤에 한 문장만 더한다:
 *   - 불러오기 실패 → '새로고침해 주세요.'
 *   - 그 밖의 실패 → '잠시 후 다시 시도해 주세요.'
 * 이미 할 일을 말하는 문구('다시', '새로고침', '확인해', '문의' …)나 실패로 끝나지 않는 안내·검증 문구
 * ('이미 있는 팀 이름이에요')는 손대지 않는다.
 */
const FAILURE_ENDING = /(실패했습니다|실패했어요|실패하였습니다|못했습니다|못했어요|오류가 발생했습니다|오류가 났어요)[.!]?$/;
const HAS_NEXT_STEP = /(다시|새로고침|확인해|확인하|문의|해 ?주세요|하세요|해보세요|해 보세요)/;

export function withNextStep(message: string): string {
  const text = (message ?? '').trim();
  if (!text || !FAILURE_ENDING.test(text) || HAS_NEXT_STEP.test(text)) return message;
  const sentence = /[.!]$/.test(text) ? text : `${text}.`;
  const next = text.includes('불러오') ? '새로고침해 주세요.' : '잠시 후 다시 시도해 주세요.';
  return `${sentence} ${next}`;
}
