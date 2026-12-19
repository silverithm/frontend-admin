/**
 * 로그인 화면(/login)과 첫 화면의 로그인 카드가 함께 쓰는 로그인 처리.
 * 토큰·사용자 정보 저장은 apiService의 signin / memberSignin 이 하고,
 * 여기서는 그 앞뒤(로그인 유형 기억, 이메일 저장, 오류 문구)만 맡는다.
 */
import { signin, memberSignin } from '@/lib/apiService';
import type { LoginType } from '@/types/auth';

/** 로그인 호출 + 로그인 유형·이메일 저장. 실패하면 apiService가 던진 오류를 그대로 던진다. */
export async function submitLogin(
    loginType: LoginType,
    email: string,
    password: string,
    rememberEmail: boolean,
): Promise<void> {
    localStorage.setItem('lastLoginType', loginType);

    if (loginType === 'admin') {
        await signin(email, password);
        localStorage.setItem('userRole', 'ROLE_ADMIN');
        localStorage.setItem('loginType', 'admin');
    } else {
        await memberSignin(email, password);
        localStorage.setItem('loginType', 'employee');
    }

    try {
        if (rememberEmail) {
            localStorage.setItem('rememberedEmail', email);
            localStorage.setItem('rememberEmail', 'true');
        } else {
            localStorage.removeItem('rememberedEmail');
            localStorage.removeItem('rememberEmail');
        }
    } catch (error) {
        console.error('localStorage 저장 오류:', error);
    }
}

/** 로그인 실패 오류를 화면에 보여 줄 문장으로 바꾼다. */
export function loginErrorMessage(error: unknown): string {
    if (!(error instanceof Error)) return '알 수 없는 오류가 발생했습니다.';
    if (error.message.includes('400')) return '이메일 또는 비밀번호가 올바르지 않습니다.';
    if (error.message.includes('401')) return '인증에 실패했습니다. 이메일과 비밀번호를 확인해주세요.';
    if (error.message.includes('500')) return '서버 오류가 발생했습니다. 잠시 후 다시 시도해주세요.';
    // fetch 자체가 실패(오프라인·연결 끊김)
    if (error instanceof TypeError) return '인터넷 연결을 확인한 뒤 다시 로그인해 주세요.';
    // 502·503·504
    if (/로그인 실패: 5\d\d/.test(error.message)) return '서버가 잠시 응답하지 않아요. 잠시 후 다시 로그인해 주세요.';
    return `로그인 오류: ${error.message}`;
}

/** 저장된 이메일·로그인 유형 (이메일 저장을 켜 둔 경우에만 이메일). */
export function readRememberedLogin(): { email: string; remember: boolean; loginType: LoginType | null } {
    try {
        const remember = localStorage.getItem('rememberEmail') === 'true';
        const email = remember ? localStorage.getItem('rememberedEmail') || '' : '';
        const saved = localStorage.getItem('lastLoginType');
        return { email, remember: remember && !!email, loginType: saved === 'admin' || saved === 'employee' ? saved : null };
    } catch {
        return { email: '', remember: false, loginType: null };
    }
}
