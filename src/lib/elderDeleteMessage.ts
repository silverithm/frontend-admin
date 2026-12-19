/**
 * 어르신 삭제가 거절됐을 때 화면에 띄울 문구.
 *
 * 서버가 한글로 이유를 보냈으면(409 등) 그대로 보여 주고, 그 밖의 오류는 일반 문구로 둔다.
 * 영어 예외 이름이나 HTTP 상태 문구가 사용자에게 새어 나가지 않게 한글이 든 메시지만 통과시킨다.
 */
export const ELDER_DELETE_FAILED = '어르신 삭제에 실패했습니다. 잠시 후 다시 시도해 주세요.';

export function elderDeleteFailureMessage(error: unknown): string {
    const message = error instanceof Error ? error.message : '';
    return /[가-힣]/.test(message) && !message.startsWith('백엔드 서버 오류')
        ? message
        : ELDER_DELETE_FAILED;
}
