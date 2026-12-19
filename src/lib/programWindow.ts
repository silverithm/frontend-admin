/**
 * '프로그램 시작' — 케어브이 프로그램(/admin·/employee)을 이름 붙은 별도 창으로 연다.
 * 같은 이름(carev-program)이라 다시 눌러도 새 창이 쌓이지 않고 그 창을 다시 쓴다.
 * 휴대폰이거나 팝업이 막히면 지금 탭에서 그대로 이동한다.
 */
export const PROGRAM_WINDOW_NAME = 'carev-program';

function isMobileViewport(): boolean {
    return window.matchMedia('(max-width: 767px)').matches;
}

export function openProgram(path: string): void {
    if (isMobileViewport()) {
        window.location.assign(path);
        return;
    }
    const win = window.open(path, PROGRAM_WINDOW_NAME);
    if (!win) {
        window.location.assign(path);
        return;
    }
    try {
        win.focus();
    } catch {
        /* 포커스는 브라우저가 막을 수 있다 */
    }
}
