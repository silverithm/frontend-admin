// apiService.ts - Spring Boot 백엔드 API 호출을 위한 서비스

import {VacationRequest, VacationLimit} from '@/types/vacation';
import type { ElderCareProfileInput } from '@/types/elderly';
import { ALL_ROLE_FILTER, getStoredUserRole } from '@/lib/roleUtils';
import { getMyChatUserId } from '@/lib/chatIdentity';
import { createChatReadQueue } from '@/lib/chatReadQueue';
import { clearAllBackups as clearDocBackups } from '@/lib/approvalDoc/docBackup';
import {
    SigninResponseDTO,
    MemberSigninResponseDTO,
    TokenInfo,
    UserDataDTO,
    FindPasswordResponse,
    PasswordChangeRequest,
    UserRole
} from '@/types/auth';
import { buildApproveBody } from '@/lib/approvalComment';
import type { WorkTask, WorkTaskInput } from '@/lib/workTasks';
import type { ApprovalTemplateVersion } from '@/types/approvalTemplate';
import { requestNotificationsRefresh } from '@/lib/alertBus';
import { postChatFileDirect } from '@/lib/chatUploadDirect';
import { ApprovalAuditFilter, ApprovalAuditLog, ApprovalCirculation, ApprovalDelegation, ApprovalFlowSettings, ApprovalImportPreview, ApprovalImportRow, ApprovalViewerEntry, ApproverCandidate, CreateApprovalDelegation, ViewerPositionCandidate } from '@/types/approval';

// API 기본 URL (환경에 따라 변경될 수 있음)
const API_BASE_URL = process.env.NEXT_PUBLIC_API_URL || 'https://silverithm.site';


// 화면 하나가 API를 여러 개 동시에 부르는데(캘린더/제한/직원/직책),
// 토큰이 만료돼 있으면 그 요청들이 한꺼번에 401을 받는다.
// 각자 갱신을 시도하면 같은 refreshToken을 여러 번 쓰게 되고,
// 백엔드가 재사용된 토큰을 거부하면 멀쩡한 세션이 로그아웃되거나 오류 토스트가 뜬다.
// 그래서 갱신은 항상 하나의 프라미스로 묶어 한 번만 돌린다.
let refreshPromise: Promise<string> | null = null;

function refreshAccessTokenOnce(): Promise<string> {
    if (!refreshPromise) {
        refreshPromise = refreshAccessToken().then(
            (token) => {
                refreshPromise = null;
                return token;
            },
            (error) => {
                refreshPromise = null;
                throw error;
            }
        );
    }
    return refreshPromise;
}

// 잠깐 흔들린 것뿐인 실패(네트워크 끊김, 백엔드 일시 오류)는 다시 물어보면 대개 성공한다.
const TRANSIENT_STATUSES = new Set([408, 425, 429, 500, 502, 503, 504]);

interface ApiError extends Error {
    status?: number;
    isTransient?: boolean;
    /** 서버가 준 오류 코드(예: DOC_CONFLICT, DOC_REQUIRED) */
    code?: string;
    serverRev?: number;
    updatedAt?: string;
}

function isTransientError(error: unknown): boolean {
    if (!error) return false;
    if ((error as ApiError).isTransient) return true;
    // fetch 자체가 실패하면 TypeError로 온다 (오프라인, 연결 끊김 등)
    return error instanceof TypeError;
}

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

// CompanyId 가져오기 헬퍼 함수
function getCompanyId(): string {
    if (typeof window !== 'undefined') {
        return localStorage.getItem('companyId') || '';
    }
    return '';
}

// Refresh Token API 호출
// 갱신이 잠깐 실패했다고 로그아웃시키면 안 된다. 네트워크가 끊겼거나 서버가 잠시 흔들린 것뿐이면
// 몇 번 더 시도하고, 그래도 안 되면 "일시적 실패"로 표시해 세션을 유지한 채 올려보낸다.
// 진짜로 리프레시 토큰이 무효한 경우(4xx)에만 로그아웃 대상이다.
async function refreshAccessToken(): Promise<string> {
    const refreshToken = localStorage.getItem('refreshToken');

    if (!refreshToken) {
        throw new Error('Refresh token이 없습니다.');
    }

    const maxAttempts = 3;

    for (let attempt = 1; ; attempt++) {
        let response: Response;

        try {
            response = await fetch(`${API_BASE_URL}/api/v1/refresh-token`, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                },
                body: JSON.stringify({refreshToken}),
            });
        } catch (networkError) {
            console.error('[Token Refresh] 네트워크 오류:', networkError);
            const error: ApiError = new Error('토큰 갱신 중 네트워크 오류가 발생했습니다.');
            error.isTransient = true;
            if (attempt < maxAttempts) {
                await wait(attempt * 400);
                continue;
            }
            throw error;
        }

        if (!response.ok) {
            const error: ApiError = new Error(`Refresh token 갱신 실패: ${response.status}`);
            error.status = response.status;
            error.isTransient = TRANSIENT_STATUSES.has(response.status);

            if (error.isTransient && attempt < maxAttempts) {
                console.warn(`[Token Refresh] ${response.status} 응답, 재시도합니다.`);
                await wait(attempt * 400);
                continue;
            }

            console.error('[Token Refresh] 실패:', error);
            throw error;
        }

        const data = await response.json().catch(() => null);

        // 백엔드에서 TokenInfo 객체를 직접 반환
        if (data && data.accessToken) {
            // 새로운 토큰들 저장
            localStorage.setItem('authToken', data.accessToken);
            localStorage.setItem('refreshToken', data.refreshToken);
            localStorage.setItem('tokenExpirationTime', data.accessTokenExpirationTime?.toString() || '');

            return data.accessToken;
        }

        console.error('[Token Refresh] 응답 구조 오류:', data);
        throw new Error('응답에 새로운 토큰이 없습니다.');
    }
}

// 로그아웃 및 리다이렉트 처리
const handleLogout = () => {

    // 모든 토큰 및 사용자 정보 삭제
    localStorage.removeItem('authToken');
    localStorage.removeItem('refreshToken');
    localStorage.removeItem('tokenExpirationTime');
    localStorage.removeItem('userName');
    localStorage.removeItem('userEmail');
    localStorage.removeItem('userRole');
    localStorage.removeItem('userId');
    localStorage.removeItem('companyId');
    localStorage.removeItem('companyName');
    localStorage.removeItem('companyAddressName');
    localStorage.removeItem('companyCode');
    localStorage.removeItem('customerKey');
    localStorage.removeItem('organizationName');
    localStorage.removeItem('loginType');
    localStorage.removeItem('lastLoginType');
    localStorage.removeItem('userPosition');
    localStorage.removeItem('isDemoMode');
    localStorage.removeItem('demoStartedAt');

    // 로그인 페이지로 리다이렉트
    if (typeof window !== 'undefined') {
        window.location.href = '/login';
    }
};

// JWT 토큰이 필요하지 않은 공통 fetch 함수 (로그인용)
async function fetchWithoutAuth(url: string, options: RequestInit = {}) {
    // 기본 헤더 설정
    const headers: Record<string, string> = {
        'Content-Type': 'application/json',
        'ngrok-skip-browser-warning': 'true', // ngrok 브라우저 경고 우회
        ...options.headers as Record<string, string>,
    };

    // fetch 요청 실행
    const response = await fetch(`${API_BASE_URL}${url}`, {
        ...options,
        headers,
    });

    // 응답이 OK가 아닌 경우 에러 처리 — 문구는 그대로, 상태 코드(status)도 함께 실어 보낸다
    if (!response.ok) {
        throw await toApiError(response);
    }

    // JSON 응답인지 확인
    const contentType = response.headers.get('content-type');
    if (contentType && contentType.includes('text/html')) {
        const htmlText = await response.text();
        console.error(`[API Error] 성공 응답이지만 HTML 받음:`, htmlText.substring(0, 200));
        throw new Error(SERVER_UNREADABLE_MESSAGE);
    }

    return response.json();
}

// 사용자에게 보이는 서버·연결 오류 문구 — 원인(HTML 응답, 상태 코드, fetch 오류)은 console.error에만 남긴다.
// 예전 문구는 'ngrok 설정을 확인해주세요'·'API 라우트 설정을 확인해주세요'·'네트워크 오류: Failed to fetch'처럼
// 개발자용 말이 토스트·로그인 화면에 그대로 떴다(2026-11-30 웹 전수 조사, better-writing "Errors say how to fix").
export const SERVER_UNREADABLE_MESSAGE = '서버 응답을 읽지 못했어요. 잠시 후 다시 시도해 주세요.';
export const SERVER_UNAVAILABLE_MESSAGE = '서버가 잠시 응답하지 않아요. 잠시 후 다시 시도해 주세요.';
export const REQUEST_FAILED_MESSAGE = '요청을 처리하지 못했어요. 잠시 후 다시 시도해 주세요.';
export const NETWORK_FAILED_MESSAGE = '인터넷 연결을 확인한 뒤 다시 시도해 주세요.';

// 응답 본문을 JSON으로 읽는다. HTML이 오면 프록시/엔드포인트 설정 문제다.
async function readJsonResponse(response: Response): Promise<any> {
    const contentType = response.headers.get('content-type');
    if (contentType && contentType.includes('text/html')) {
        const htmlText = await response.text();
        console.error(`[API Error] 성공 응답이지만 HTML 받음:`, htmlText.substring(0, 200));
        throw new Error(SERVER_UNREADABLE_MESSAGE);
    }

    // 삭제 API 등은 본문 없이 204로 답한다. 이때 json()을 부르면 파싱 오류가 나므로 먼저 걸러낸다.
    if (response.status === 204) {
        return null;
    }

    const text = await response.text();
    if (!text) {
        return null;
    }

    return JSON.parse(text);
}

// 실패 응답을 Error로 바꾼다. 일시적인 상태 코드면 재시도 대상으로 표시한다.
async function toApiError(response: Response): Promise<ApiError> {
    const contentType = response.headers.get('content-type');
    if (contentType && contentType.includes('text/html')) {
        const htmlText = await response.text();
        console.error(`[API Error] HTML 응답 받음:`, htmlText.substring(0, 200));
        const htmlError: ApiError = new Error(SERVER_UNAVAILABLE_MESSAGE);
        htmlError.status = response.status;
        htmlError.isTransient = TRANSIENT_STATUSES.has(response.status);
        return htmlError;
    }

    const errorData = await response.json().catch(() => null);
    const error: ApiError = new Error(
        errorData?.error || errorData?.message || REQUEST_FAILED_MESSAGE
    );
    error.status = response.status;
    error.isTransient = TRANSIENT_STATUSES.has(response.status);
    // 문서형 결재의 임시저장 충돌(409 DOC_CONFLICT) 등 화면이 따로 다뤄야 하는 경우를 위해
    if (typeof errorData?.code === 'string') {
        error.code = errorData.code;
        error.serverRev = errorData.serverRev;
        error.updatedAt = errorData.updatedAt;
    }
    return error;
}

/** 채팅 소켓이 인증 거절(401)을 받은 뒤 다시 붙기 전에 부른다 — REST와 같은 한 번 갱신 규칙을 탄다. */
export function refreshAuthTokenForSocket(): Promise<string> {
    return refreshAccessTokenOnce();
}

// 요청 한 번 보내기 (401이면 토큰을 갱신해 한 번만 재시도)
async function sendAuthedRequest(fullUrl: string, options: RequestInit): Promise<any> {
    const usedToken = localStorage.getItem('authToken');

    const buildHeaders = (token: string | null): Record<string, string> => {
        const headers: Record<string, string> = {
            'Content-Type': 'application/json',
            ...options.headers as Record<string, string>,
        };
        if (token) {
            headers['Authorization'] = `Bearer ${token}`;
        }
        // 결재 흐름(병렬·합의·대결·공람…)과 문서형 결재를 그릴 수 있는 클라이언트라는 표시 — 서버가 옛 앱에는 새 개념을 내리지 않는다
        if (fullUrl.startsWith('/api/v1/approval')) {
            headers['X-Carev-Flow'] = '1';
            headers['X-Carev-Doc'] = '1';
        }
        return headers;
    };

    const response = await fetch(fullUrl, { ...options, headers: buildHeaders(usedToken) });

    // 401 Unauthorized - JWT 토큰 만료 또는 무효
    if (response.status === 401) {
        let newToken: string;

        const currentToken = localStorage.getItem('authToken');
        if (currentToken && currentToken !== usedToken) {
            // 이 요청이 나가 있는 사이 다른 요청이 이미 갱신을 끝냈다. 갱신 없이 새 토큰으로 재시도한다.
            newToken = currentToken;
        } else {
            try {
                newToken = await refreshAccessTokenOnce();
            } catch (refreshError) {
                console.error('[API Auth] 토큰 갱신 실패:', refreshError);

                // 서버/네트워크가 잠시 흔들린 것이라면 세션은 멀쩡하다.
                // 여기서 로그아웃시키면 멀쩡한 사용자가 까닭 없이 튕긴다.
                if (isTransientError(refreshError)) {
                    throw refreshError;
                }

                handleLogout();
                throw new Error('인증이 만료되었습니다. 다시 로그인해주세요.');
            }
        }

        const retryResponse = await fetch(fullUrl, { ...options, headers: buildHeaders(newToken) });

        if (retryResponse.status === 401) {
            console.error('[API Auth] 갱신된 토큰으로도 인증에 실패했습니다.');
            handleLogout();
            throw new Error('인증이 만료되었습니다. 다시 로그인해주세요.');
        }

        if (!retryResponse.ok) {
            throw await toApiError(retryResponse);
        }

        return readJsonResponse(retryResponse);
    }

    if (!response.ok) {
        throw await toApiError(response);
    }

    return readJsonResponse(response);
}

// JWT 토큰이 포함된 공통 fetch 함수 (토큰 갱신 + 일시적 실패 재시도 포함)
async function fetchWithAuth(url: string, options: RequestInit = {}): Promise<any> {
    // Next.js API 라우트를 통한 프록시 방식
    const fullUrl = url.startsWith('/api') ? url : `/api${url}`;

    // 조회(GET)만 재시도한다. 쓰기 요청을 다시 보내면 같은 작업이 두 번 처리될 수 있다.
    const method = (options.method || 'GET').toUpperCase();
    const maxAttempts = method === 'GET' ? 3 : 1;

    for (let attempt = 1; ; attempt++) {
        try {
            return await sendAuthedRequest(fullUrl, options);
        } catch (error) {
            if (attempt < maxAttempts && isTransientError(error)) {
                console.warn(`[API Retry] ${method} ${fullUrl} ${attempt}번째 실패, 재시도합니다:`, error);
                await wait(attempt * 400);
                continue;
            }

            console.error(`[API Error] ${method} ${fullUrl}:`, error);

            // JSON 파싱 오류 처리
            if (error instanceof SyntaxError && error.message.includes('Unexpected token')) {
                console.error('[JSON Parse Error] 서버에서 HTML 응답을 받았습니다. API 라우트 설정 확인이 필요합니다.');
                throw new Error(SERVER_UNREADABLE_MESSAGE);
            }

            // 네트워크 오류 등 fetch 자체가 실패한 경우
            if (error instanceof TypeError) {
                console.error('[Network Error] Details:', {
                    message: error.message,
                    name: error.name,
                    url: fullUrl
                });

                if (error.message.includes('fetch') || error.message.includes('CORS')) {
                    throw new Error(NETWORK_FAILED_MESSAGE);
                }

                throw new Error(NETWORK_FAILED_MESSAGE);
            }

            // 다른 오류는 그대로 전파
            throw error;
        }
    }
}

// 토큰 갱신/재시도가 붙은 요청을 다른 모듈에서도 쓸 수 있게 공개한다.
// 각자 fetch를 직접 부르면 토큰이 만료됐을 때 갱신 없이 그냥 실패한다.
export const authorizedFetch = fetchWithAuth;

// ================== 휴가 관련 API ==================

// 휴가 캘린더 데이터 조회 (companyId 추가)
export async function getVacationCalendar(startDate: string, endDate: string, roleFilter = ALL_ROLE_FILTER, nameFilter?: string) {
    const companyId = getCompanyId();
    if (!companyId) {
        throw new Error('Company ID가 필요합니다. 다시 로그인해주세요.');
    }

    let url = `/api/vacation/calendar?startDate=${startDate}&endDate=${endDate}&roleFilter=${encodeURIComponent(roleFilter)}&companyId=${companyId}`;
    if (nameFilter) {
        url += `&nameFilter=${encodeURIComponent(nameFilter)}`;
    }
    return fetchWithAuth(url);
}

// 특정 날짜 휴가 데이터 조회 (companyId 추가)
export async function getVacationForDate(date: string, role = ALL_ROLE_FILTER, nameFilter?: string) {
    const companyId = getCompanyId();
    if (!companyId) {
        throw new Error('Company ID가 필요합니다. 다시 로그인해주세요.');
    }

    let url = `/api/vacation/date/${date}?role=${encodeURIComponent(role)}&companyId=${companyId}`;
    if (nameFilter) {
        url += `&nameFilter=${encodeURIComponent(nameFilter)}`;
    }
    return fetchWithAuth(url);
}

// 휴가 신청 생성 (companyId 추가)
export async function createVacationRequest(vacationData: {
    userName: string;
    date: string;
    role: string;
    reason: string;
    userId: string;
    type: string;
    duration: string;
}) {
    const companyId = getCompanyId();
    if (!companyId) {
        throw new Error('Company ID가 필요합니다. 다시 로그인해주세요.');
    }

    return fetchWithAuth(`/api/vacation/submit?companyId=${companyId}`, {
        method: 'POST',
        body: JSON.stringify(vacationData),
    });
}

// 휴가 승인
export async function approveVacation(id: string) {
    return fetchWithAuth(`/api/vacation/approve/${id}`, {
        method: 'PUT',
    });
}

// 휴가 거부
export async function rejectVacation(id: string) {
    return fetchWithAuth(`/api/vacation/reject/${id}`, {
        method: 'PUT',
    });
}

// 휴가 삭제
export async function deleteVacation(id: string, deleteData: { isAdmin: boolean; password?: string }) {
    return fetchWithAuth(`/api/vacation/delete/${id}`, {
        method: 'DELETE',
        body: JSON.stringify(deleteData),
    });
}

// 휴가 일괄 승인
export async function bulkApproveVacations(vacationIds: string[]) {
    return fetchWithAuth(`/api/vacation/bulk-approve`, {
        method: 'PUT',
        body: JSON.stringify({ vacationIds }),
    });
}

// 휴가 일괄 거부
export async function bulkRejectVacations(vacationIds: string[]) {
    return fetchWithAuth(`/api/vacation/bulk-reject`, {
        method: 'PUT',
        body: JSON.stringify({ vacationIds }),
    });
}

// 휴가 일괄 삭제 — 되돌릴 수 없으므로 호출 전 확인을 받는다
export async function bulkDeleteVacations(vacationIds: string[]) {
    return fetchWithAuth(`/api/vacation/bulk-delete`, {
        method: 'PUT',
        body: JSON.stringify({ vacationIds }),
    });
}

// 직원이 직접 휴무 신청
export async function requestVacation(data: {
    date: string;
    duration: string;
    reason?: string;
    type?: string;
}) {
    const companyId = getCompanyId();
    if (!companyId) {
        throw new Error('Company ID가 필요합니다. 다시 로그인해주세요.');
    }

    const userName = typeof window !== 'undefined' ? localStorage.getItem('userName') || '' : '';
    const userId = typeof window !== 'undefined' ? localStorage.getItem('userId') || '' : '';
    const role = getStoredUserRole()
        || (typeof window !== 'undefined' ? localStorage.getItem('userRole') || 'employee' : 'employee');

    return fetchWithAuth(`/api/vacation/submit?companyId=${companyId}`, {
        method: 'POST',
        body: JSON.stringify({
            userName,
            userId,
            role,
            date: data.date,
            duration: data.duration,
            reason: data.reason || '',
            type: data.type || '휴가',
        }),
    });
}

// 관리자가 직원 대신 휴무 신청
export async function adminCreateVacationForMember(data: {
    memberId: string;
    date: string;
    reason?: string;
    duration: string;
    type: 'regular' | 'mandatory' | 'substitute';
    useAnnualLeave: boolean;
    vacationType?: string;
    reasonRequired: boolean;
    companyId: string;
}) {
    return fetchWithAuth(`/api/vacation/admin/submit-for-member`, {
        method: 'POST',
        body: JSON.stringify(data),
    });
}

// 모든 휴가 요청 조회 (companyId 추가)
export async function getAllVacationRequests() {
    const companyId = getCompanyId();
    if (!companyId) {
        throw new Error('Company ID가 필요합니다. 다시 로그인해주세요.');
    }

    return fetchWithAuth(`/api/vacation/requests?companyId=${companyId}`);
}

// 휴가 제한 조회 (companyId 추가)
export async function getVacationLimits(startDate: string, endDate: string) {
    const companyId = getCompanyId();
    if (!companyId) {
        throw new Error('Company ID가 필요합니다. 다시 로그인해주세요.');
    }

    return fetchWithAuth(`/api/vacation/limits?start=${startDate}&end=${endDate}&companyId=${companyId}`);
}

// 휴무 입력 마감일 설정 조회
export async function getVacationDeadlineSetting() {
    const companyId = getCompanyId();
    if (!companyId) {
        throw new Error('Company ID가 필요합니다. 다시 로그인해주세요.');
    }
    return fetchWithAuth(`/api/vacation/deadline-setting?companyId=${companyId}`);
}

// 휴무 입력 마감일 설정 저장
export async function saveVacationDeadlineSetting(deadlineDay: number, enabled: boolean, nextMonthOnly?: boolean) {
    const companyId = getCompanyId();
    if (!companyId) {
        throw new Error('Company ID가 필요합니다. 다시 로그인해주세요.');
    }
    return fetchWithAuth(`/api/vacation/deadline-setting?companyId=${companyId}`, {
        method: 'POST',
        // nextMonthOnly를 안 보내면 서버가 기존 값을 유지한다
        body: JSON.stringify(nextMonthOnly === undefined
            ? { deadlineDay, enabled }
            : { deadlineDay, enabled, nextMonthOnly }),
    });
}

// 월별 마감일 지정 조회 — { "2026-08": "2026-08-16", ... }
export async function getVacationDeadlineDates(): Promise<Record<string, string>> {
    const companyId = getCompanyId();
    if (!companyId) {
        throw new Error('Company ID가 필요합니다. 다시 로그인해주세요.');
    }
    const data = await fetchWithAuth(`/api/vacation/deadline-dates?companyId=${companyId}`);
    return (data?.dates && typeof data.dates === 'object') ? data.dates : {};
}

/** 특정 달의 마감일 지정. deadlineDate가 null이면 지정을 해제해 매월 고정일로 되돌린다 */
export async function saveVacationDeadlineDate(targetMonth: string, deadlineDate: string | null) {
    const companyId = getCompanyId();
    if (!companyId) {
        throw new Error('Company ID가 필요합니다. 다시 로그인해주세요.');
    }
    return fetchWithAuth(`/api/vacation/deadline-dates?companyId=${companyId}`, {
        method: 'POST',
        body: JSON.stringify({ targetMonth, deadlineDate }),
    });
}

// ================== 근무조정 중요 행사 ==================

export interface VacationEvent {
    id: number;
    title: string;
    description: string | null;
    startDate: string;
    endDate: string;
    warnOnRequest: boolean;
}

export async function getVacationEvents(startDate: string, endDate: string): Promise<VacationEvent[]> {
    const companyId = getCompanyId();
    if (!companyId) {
        throw new Error('Company ID가 필요합니다. 다시 로그인해주세요.');
    }
    const data = await fetchWithAuth(
        `/api/vacation/events?companyId=${companyId}&startDate=${startDate}&endDate=${endDate}`,
    );
    return Array.isArray(data?.events) ? data.events : [];
}

export async function createVacationEvent(input: {
    title: string;
    description?: string;
    startDate: string;
    endDate: string;
    warnOnRequest?: boolean;
}) {
    const companyId = getCompanyId();
    if (!companyId) {
        throw new Error('Company ID가 필요합니다. 다시 로그인해주세요.');
    }
    return fetchWithAuth(`/api/vacation/events?companyId=${companyId}`, {
        method: 'POST',
        body: JSON.stringify(input),
    });
}

export async function updateVacationEvent(eventId: number, input: {
    title: string;
    description?: string;
    startDate: string;
    endDate: string;
    warnOnRequest?: boolean;
}) {
    const companyId = getCompanyId();
    if (!companyId) {
        throw new Error('Company ID가 필요합니다. 다시 로그인해주세요.');
    }
    return fetchWithAuth(`/api/vacation/events/${eventId}?companyId=${companyId}`, {
        method: 'PUT',
        body: JSON.stringify(input),
    });
}

export async function deleteVacationEvent(eventId: number) {
    const companyId = getCompanyId();
    if (!companyId) {
        throw new Error('Company ID가 필요합니다. 다시 로그인해주세요.');
    }
    return fetchWithAuth(`/api/vacation/events/${eventId}?companyId=${companyId}`, { method: 'DELETE' });
}

// 휴가 제한 저장 (companyId 추가)
// maxPeople가 null인 항목은 "이 한도를 삭제해 달라"는 표식이다 ('전체' 탭에서 지운 날짜)
export async function saveVacationLimits(limits: Array<{
    date: string;
    maxPeople: number | null;
    role: string;
}>) {
    const companyId = getCompanyId();
    if (!companyId) {
        throw new Error('Company ID가 필요합니다. 다시 로그인해주세요.');
    }


    const result = await fetchWithAuth(`/api/vacation/limits?companyId=${companyId}`, {
        method: 'POST',
        body: JSON.stringify({limits}),
    });

    return result;
}


// ================== 일정 구분(커스텀 카테고리) API ==================
// 기관이 직접 만드는 일정 구분(이름+색). 서버·구버전 앱과의 호환을 위해 라벨이라는 이름을 유지한다.

// 라벨 목록 조회
export async function getScheduleLabels() {
    const companyId = getCompanyId();
    if (!companyId) {
        throw new Error('Company ID가 필요합니다. 다시 로그인해주세요.');
    }
    return fetchWithAuth(`/api/v1/schedule-labels?companyId=${companyId}`);
}

// 라벨 생성
export async function createScheduleLabel(data: { name: string; color: string }) {
    const companyId = getCompanyId();
    if (!companyId) {
        throw new Error('Company ID가 필요합니다. 다시 로그인해주세요.');
    }

    return fetchWithAuth(`/api/v1/schedule-labels?companyId=${companyId}`, {
        method: 'POST',
        body: JSON.stringify(data),
    });
}

// 라벨 수정
export async function updateScheduleLabel(id: string, data: { name?: string; color?: string }) {
    const companyId = getCompanyId();
    if (!companyId) {
        throw new Error('Company ID가 필요합니다. 다시 로그인해주세요.');
    }
    return fetchWithAuth(`/api/v1/schedule-labels/${id}?companyId=${companyId}`, {
        method: 'PUT',
        body: JSON.stringify(data),
    });
}

// 라벨 삭제
export async function deleteScheduleLabel(id: string) {
    const companyId = getCompanyId();
    if (!companyId) {
        throw new Error('Company ID가 필요합니다. 다시 로그인해주세요.');
    }
    return fetchWithAuth(`/api/v1/schedule-labels/${id}?companyId=${companyId}`, {
        method: 'DELETE',
    });
}

// ================== 기본 일정 구분 설정 API ==================
// 기본 구분(회의·행사·교육·기타)의 기관별 이름·색·숨김. 삭제는 없다(기존 일정이 물고 있음).

// 기본 구분 설정 조회 — 응답: { categories: [{category,name,color,hidden,...}] }
export async function getScheduleCategorySettings() {
    const companyId = getCompanyId();
    if (!companyId) {
        throw new Error('Company ID가 필요합니다. 다시 로그인해주세요.');
    }
    return fetchWithAuth(`/api/v1/schedule-categories?companyId=${companyId}`);
}

// 기본 구분 이름·색·숨김 변경 (null/undefined 필드는 유지)
export async function updateScheduleCategorySetting(
    category: string,
    data: { name?: string; color?: string; hidden?: boolean },
) {
    const companyId = getCompanyId();
    if (!companyId) {
        throw new Error('Company ID가 필요합니다. 다시 로그인해주세요.');
    }
    return fetchWithAuth(`/api/v1/schedule-categories/${category}?companyId=${companyId}`, {
        method: 'PUT',
        body: JSON.stringify(data),
    });
}

// 기본 구분 설정을 기본값으로 되돌리기
export async function resetScheduleCategorySetting(category: string) {
    const companyId = getCompanyId();
    if (!companyId) {
        throw new Error('Company ID가 필요합니다. 다시 로그인해주세요.');
    }
    return fetchWithAuth(`/api/v1/schedule-categories/${category}?companyId=${companyId}`, {
        method: 'DELETE',
    });
}
// ================== 멤버 관련 API ==================

// 멤버 로그인 (기존 - 호환성을 위해 유지)
export async function login(email: string, password: string) {
    const response = await fetch(`${API_BASE_URL}/api/v1/signin`, {
        method: 'POST',
        headers: {
            'Content-Type': 'application/json',
            'ngrok-skip-browser-warning': 'true', // ngrok 브라우저 경고 우회
        },
        body: JSON.stringify({email, password}),
    });

    if (!response.ok) {
        const errorData = await response.json().catch(() => null);
        throw new Error(errorData?.error || `로그인 실패: ${response.status} ${response.statusText}`);
    }

    const responseData = await response.json();

    // 로그인 성공 시 JWT 토큰과 사용자 정보 저장
    if (responseData.success && responseData.data) {
        // JWT 토큰 저장 (백엔드에서 token 필드로 반환한다고 가정)
        if (responseData.token || responseData.data.token) {
            localStorage.setItem('authToken', responseData.token || responseData.data.token);
        }

        // 사용자 정보 저장
        localStorage.setItem('userName', responseData.data.name || '');
        localStorage.setItem('userRole', responseData.data.role || '');
        localStorage.setItem('userId', responseData.data.id?.toString() || '');
    }

    return responseData;
}

// ================== 새로운 사용자 인증 API ==================

// signin()/startDemo() 공통 응답 형태 (데모 응답은 role 필드가 없을 수 있음)
type AuthSessionResponse = SigninResponseDTO & { role?: string; userEmail?: string };

// 로그인/체험 시작 성공 시 인증 세션 정보를 로컬 스토리지에 저장하는 공통 헬퍼
// (signin()의 기존 저장 로직을 그대로 옮긴 것 — 키/값 동작은 동일하게 유지)
function storeAuthSession(data: AuthSessionResponse, options: { email?: string; isDemo?: boolean } = {}): void {
    // JWT 토큰 저장
    localStorage.setItem('authToken', data.tokenInfo.accessToken);
    localStorage.setItem('refreshToken', data.tokenInfo.refreshToken);
    localStorage.setItem('tokenExpirationTime', data.tokenInfo.accessTokenExpirationTime?.toString() || '');

    // 사용자 정보 저장
    localStorage.setItem('userName', data.userName || '');
    localStorage.setItem('userEmail', data.userEmail || options.email || ''); // 백엔드에서 userEmail을 반환하거나 입력한 email 사용
    localStorage.setItem('userId', data.userId?.toString() || '');
    localStorage.setItem('companyName', data.companyName || '');
    localStorage.setItem('companyAddressName', data.companyAddressName || '');
    localStorage.setItem('companyCode', data.companyCode || '');
    localStorage.setItem('customerKey', data.customerKey || '');

    // companyId 저장 (필수값)
    localStorage.setItem('companyId', data.companyId!.toString());

    // 역할 정보 (데모 응답에는 role이 없을 수 있어 기본값 처리)
    localStorage.setItem('userRole', data.role || 'ROLE_ADMIN');
    localStorage.setItem('loginType', 'admin');

    if (options.isDemo) {
        localStorage.setItem('isDemoMode', 'true');
        localStorage.setItem('demoStartedAt', Date.now().toString());
    } else {
        // 정식 로그인은 이전 세션의 데모 플래그를 지운다
        localStorage.removeItem('isDemoMode');
        localStorage.removeItem('demoStartedAt');
    }
}

// 사용자 로그인 (새로운 API)
export async function signin(email: string, password: string): Promise<SigninResponseDTO> {
    try {

        // 직접 백엔드 ngrok URL로 요청
        const response = await fetch(`${API_BASE_URL}/api/v1/signin`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'Accept': 'application/json',
                'ngrok-skip-browser-warning': 'true', // ngrok 브라우저 경고 우회
            },
            body: JSON.stringify({email, password}),
        });


        if (!response.ok) {
            const errorData = await response.json().catch(() => null);
            console.error('백엔드 오류 응답:', errorData);
            throw new Error(errorData?.error || `로그인 실패: ${response.status} ${response.statusText}`);
        }

        const data = await response.json();

        // 로그인 성공 시 JWT 토큰과 사용자 정보 저장
        if (data && data.tokenInfo) {
            // companyId 필수 검증
            if (!data.companyId) {
                console.error('백엔드 응답에 companyId가 없습니다:', data);
                throw new Error('로그인 응답에 회사 ID가 포함되어 있지 않습니다. 관리자에게 문의하세요.');
            }

            storeAuthSession(data, { email });
        } else {
            console.error('로그인 응답에 토큰 정보가 없습니다:', data);
            throw new Error('로그인 응답에 토큰 정보가 없습니다.');
        }

        return data;
    } catch (error) {
        console.error('signin 함수 오류:', error);
        throw error;
    }
}

// 체험(데모) 시작 - 인증 불필요, signin과 동일한 응답 형태(SigninResponseDTO)를 받는다
export async function startDemo(): Promise<SigninResponseDTO> {
    try {
        const response = await fetch(`${API_BASE_URL}/api/v1/demo/start`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'Accept': 'application/json',
                'ngrok-skip-browser-warning': 'true', // ngrok 브라우저 경고 우회
            },
        });

        if (!response.ok) {
            const errorData = await response.json().catch(() => null);
            console.error('체험 시작 오류 응답:', errorData);
            const error = new Error(errorData?.error || `체험 시작 실패: ${response.status} ${response.statusText}`) as Error & { status?: number };
            error.status = response.status;
            throw error;
        }

        const data = await response.json();

        if (!data || !data.tokenInfo) {
            console.error('체험 시작 응답에 토큰 정보가 없습니다:', data);
            throw new Error('체험 시작 응답에 토큰 정보가 없습니다.');
        }

        storeAuthSession(data, { isDemo: true });

        return data;
    } catch (error) {
        console.error('startDemo 함수 오류:', error);
        throw error;
    }
}

// ==================== 직원 웹 가입 (관리자 승인 대기) ====================
// 아래 세 API는 모두 permitAll — 인증 API와 같은 직접 fetch 패턴을 쓴다.

export interface PublicPosition {
    id: number;
    name: string;
    memberRole?: string;
}

export async function getPublicPositions(companyId: number): Promise<PublicPosition[]> {
    const response = await fetch(`${API_BASE_URL}/api/v1/positions?companyId=${companyId}`, {
        headers: { 'Accept': 'application/json', 'ngrok-skip-browser-warning': 'true' },
    });
    if (!response.ok) {
        throw new Error(`직책 목록 조회 실패: ${response.status}`);
    }
    const data = await response.json();
    return Array.isArray(data) ? data : (data.positions || []);
}

/**
 * 기관 코드 검증 겸 직책 목록 조회 — 코드가 유효하지 않으면 throw.
 * 백엔드 직접 호출 시 PositionController의 수동 CORS 헤더와 Spring CORS 필터가
 * 중복되어 브라우저가 거부하므로, 같은 도메인의 Next 프록시를 경유한다.
 */
export async function getPublicPositionsByCompanyCode(companyCode: string): Promise<PublicPosition[]> {
    const response = await fetch(
        `/api/v1/positions?companyCode=${encodeURIComponent(companyCode)}`,
        { headers: { 'Accept': 'application/json' } },
    );
    if (!response.ok) {
        const error = new Error('기관 코드를 확인해주세요.') as Error & { status?: number };
        error.status = response.status;
        throw error;
    }
    const data = await response.json();
    return Array.isArray(data) ? data : (data.positions || []);
}

export interface MemberJoinRequestPayload {
    username: string;
    password: string;
    name: string;
    email: string;
    phoneNumber?: string;
    role: string;          // CAREGIVER | OFFICE
    position?: string;     // 직책 표시명
    positionId?: number;
    companyId?: number;
    companyCode?: string;  // 기관 프로필에서 발급된 코드
}

export async function submitMemberJoinRequest(payload: MemberJoinRequestPayload): Promise<{ id: number; status?: string }> {
    const response = await fetch(`${API_BASE_URL}/api/v1/members/join-request`, {
        method: 'POST',
        headers: {
            'Content-Type': 'application/json',
            'Accept': 'application/json',
            'ngrok-skip-browser-warning': 'true',
        },
        body: JSON.stringify(payload),
    });
    const data = await response.json().catch(() => null);
    if (!response.ok) {
        const error = new Error(data?.error || `가입 요청 실패: ${response.status}`) as Error & { status?: number };
        error.status = response.status;
        throw error;
    }
    return data;
}

// 직원 로그인 (Member Sign In)
export async function memberSignin(email: string, password: string): Promise<MemberSigninResponseDTO> {
    try {
        const response = await fetch(`${API_BASE_URL}/api/v1/members/signin`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'Accept': 'application/json',
                'ngrok-skip-browser-warning': 'true',
            },
            body: JSON.stringify({ username: email, password }),
        });

        if (!response.ok) {
            const errorData = await response.json().catch(() => null);
            console.error('직원 로그인 오류 응답:', errorData);
            throw new Error(errorData?.error || `로그인 실패: ${response.status} ${response.statusText}`);
        }

        const data = await response.json();

        // 로그인 성공 시 JWT 토큰과 사용자 정보 저장
        if (data && data.tokenInfo) {
            // JWT 토큰 저장
            localStorage.setItem('authToken', data.tokenInfo.accessToken);
            localStorage.setItem('refreshToken', data.tokenInfo.refreshToken);
            localStorage.setItem('tokenExpirationTime', data.tokenInfo.accessTokenExpirationTime?.toString() || '');

            // 직원 정보 저장 (백엔드 응답 구조에 맞게 수정)
            localStorage.setItem('userName', data.name || '');
            localStorage.setItem('userEmail', data.email || email);
            localStorage.setItem('userId', data.memberId?.toString() || '');
            // company 객체에서 id와 name 추출
            localStorage.setItem('companyId', data.company?.id?.toString() || '');
            localStorage.setItem('companyName', data.company?.name || '');
            localStorage.setItem('userRole', 'ROLE_EMPLOYEE');
            localStorage.setItem('loginType', 'employee');
            localStorage.setItem('userPosition', data.position || '');
            // 권한 정보 저장
            localStorage.setItem('permissions', JSON.stringify(data.permissions || []));
        } else {
            console.error('직원 로그인 응답에 토큰 정보가 없습니다:', data);
            throw new Error('로그인 응답에 토큰 정보가 없습니다.');
        }

        return data;
    } catch (error) {
        console.error('memberSignin 함수 오류:', error);
        throw error;
    }
}

// 사용자 회원가입
export async function signup(userData: {
    name: string;
    email: string;
    password: string;
    role: string;
    companyName: string;
    companyAddress: string;
}): Promise<TokenInfo> {
    const response = await fetchWithoutAuth('/api/v1/signup', {
        method: 'POST',
        body: JSON.stringify(userData),
    });

    // 회원가입 성공 시 JWT 토큰 저장 (자동 로그인)
    if (response && response.accessToken) {
        localStorage.setItem('authToken', response.accessToken);
        localStorage.setItem('refreshToken', response.refreshToken);
        localStorage.setItem('tokenExpirationTime', response.accessTokenExpirationTime?.toString() || '');
    }

    return response;
}

// 비밀번호 찾기 (관리자 계정)
export async function findPassword(email: string): Promise<FindPasswordResponse> {
    const params = new URLSearchParams();
    params.append('email', email);

    return fetchWithoutAuth('/api/v1/find/password', {
        method: 'POST',
        headers: {
            'Content-Type': 'application/x-www-form-urlencoded',
        },
        body: params,
    });
}

// 비밀번호 찾기 (직원 계정) — 직원은 관리자와 다른 표에 있어 위 주소로는 찾지 못한다
export async function findMemberPassword(email: string): Promise<{ message: string }> {
    const params = new URLSearchParams();
    params.append('email', email);

    return fetchWithoutAuth('/api/v1/members/find/password', {
        method: 'POST',
        headers: {
            'Content-Type': 'application/x-www-form-urlencoded',
        },
        body: params,
    });
}

// 비밀번호 변경
export async function changePassword(passwordData: PasswordChangeRequest): Promise<string> {
    return fetchWithAuth('/api/v1/change/password', {
        method: 'POST',
        body: JSON.stringify(passwordData),
    });
}

// 호환성을 위한 register 함수 (기존 페이지용)
export async function register(userData: {
    name: string;
    email: string;
    password: string;
    role: string;
    phone?: string;
    organization?: string;
}): Promise<TokenInfo> {
    return signup({
        name: userData.name,
        email: userData.email,
        password: userData.password,
        role: userData.role,
        companyName: userData.organization || '',
        companyAddress: ''
    });
}

// 관리자 회원탈퇴
export async function deleteAdminUser(): Promise<string> {
    try {
        const response = await fetchWithAuth('/api/v1/users', {
            method: 'DELETE',
        });

        // 탈퇴 성공 시 로컬 스토리지 정리
        clearDocBackups();   // 쓰던 문서 백업도 이 브라우저에 남기지 않는다
        localStorage.removeItem('authToken');
        localStorage.removeItem('accessToken');
        localStorage.removeItem('refreshToken');
        localStorage.removeItem('companyId');
        localStorage.removeItem('userId');
        localStorage.removeItem('role');
        localStorage.removeItem('userEmail');
        localStorage.removeItem('userName');
        localStorage.removeItem('companyName');
        localStorage.removeItem('companyAddressName');
        localStorage.removeItem('companyCode');
        localStorage.removeItem('isDemoMode');
        localStorage.removeItem('demoStartedAt');

        return 'success';
    } catch (error) {
        console.error('회원탈퇴 오류:', error);
        throw new Error('회원탈퇴에 실패했습니다.');
    }
}

// 로그아웃 (업데이트)
export async function logout() {
    try {
        // 서버에 로그아웃 요청 (토큰을 Redis 블랙리스트에 추가)
        const token = localStorage.getItem('authToken');
        if (token) {
            await fetch(`${API_BASE_URL}/api/v1/logout`, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'Authorization': `Bearer ${token}`,
                },
            }).catch(() => {
                // 로그아웃 API 실패해도 클라이언트 정리는 계속 진행
                console.warn('서버 로그아웃 요청 실패 - 클라이언트 정리 계속 진행');
            });
        }
    } catch (error) {
        console.warn('로그아웃 API 호출 중 오류:', error);
    } finally {
        // 로컬 스토리지 정리 — 직접 로그아웃이면 쓰던 문서 백업도 지운다(공용 PC). 세션 만료로 풀린 경우(handleLogout)는 되살리려고 남긴다
        clearDocBackups();
        localStorage.removeItem('authToken');
        localStorage.removeItem('refreshToken');
        localStorage.removeItem('tokenExpirationTime');
        localStorage.removeItem('userName');
        localStorage.removeItem('userEmail');
        localStorage.removeItem('userRole');
        localStorage.removeItem('userId');
        localStorage.removeItem('companyId');
        localStorage.removeItem('companyName');
        localStorage.removeItem('companyAddressName');
        localStorage.removeItem('companyCode');
        localStorage.removeItem('customerKey');
        localStorage.removeItem('organizationName');
        localStorage.removeItem('loginType');
        localStorage.removeItem('lastLoginType');
        localStorage.removeItem('userPosition');
        localStorage.removeItem('isDemoMode');
        localStorage.removeItem('demoStartedAt');
    }
}

// FCM 토큰 업데이트
export async function updateFcmToken(memberId: string, fcmToken: string) {
    return fetchWithAuth(`/admin/users/${memberId}/fcm-token`, {
        method: 'PUT',
        body: JSON.stringify({fcmToken}),
    });
}

// 회사 목록 조회
export async function getAllCompanies() {
    return fetchWithAuth('/admin/companies');
}

// 회원가입 요청 (JWT 토큰 없이 요청) - companyId 필요
export async function submitJoinRequest(requestData: {
    username: string;
    password: string;
    name: string;
    email: string;
    phoneNumber: string;
    role: string;
    department?: string;
    position?: string;
    companyId: number;
}) {
    return fetchWithoutAuth('/admin/join-request', {
        method: 'POST',
        body: JSON.stringify(requestData),
    });
}

// 모든 가입 요청 조회 (companyId 추가)
export async function getAllJoinRequests() {
    const companyId = getCompanyId();
    if (!companyId) {
        throw new Error('Company ID가 필요합니다. 다시 로그인해주세요.');
    }

    return fetchWithAuth(`/admin/join-requests?companyId=${companyId}`);
}

// 대기중인 가입 요청 조회 (companyId 추가)
export async function getPendingJoinRequests() {
    const companyId = getCompanyId();
    if (!companyId) {
        throw new Error('Company ID가 필요합니다. 다시 로그인해주세요.');
    }

    return fetchWithAuth(`/admin/users/pending?companyId=${companyId}`);
}

// 가입 요청 승인
export async function approveJoinRequest(requestId: string, adminId: string) {
    return fetchWithAuth(`/admin/users/${requestId}?action=approve&adminId=${adminId}`, {
        method: 'PUT',
    });
}

// 가입 요청 거부
export async function rejectJoinRequest(requestId: string, adminId: string, rejectReason: string) {
    return fetchWithAuth(`/admin/users/${requestId}?action=reject&adminId=${adminId}`, {
        method: 'PUT',
        body: JSON.stringify({rejectReason}),
    });
}

// 회원 목록 조회 (companyId 추가)
export async function getAllMembers() {
    const companyId = getCompanyId();
    if (!companyId) {
        throw new Error('Company ID가 필요합니다. 다시 로그인해주세요.');
    }

    return fetchWithAuth(`/admin/users/members?companyId=${companyId}`);
}

// 일정 담당자 후보 조회 — 직원(members) + 관리자(시설장) 계정을 함께 내려준다.
// getAllMembers()와 같은 응답 모양이지만 관리자가 role: 'facility_admin'으로 섞여 온다.
// 다른 화면(AdminDashboard, ScheduleCalendar 등)은 여전히 getAllMembers()를 써서
// 관리자가 안 섞인 기존 동작을 유지한다 — 일정 등록 화면에서만 옵트인.
export async function getScheduleManagerCandidates() {
    return getMembersIncludingAdmins();
}

// 직원(members) + 관리자(app_user)를 함께 받는다.
// 관리자는 role: 'facility_admin'으로 오고 id는 app_user PK라 members.id와 겹칠 수 있다.
// 이 목록으로 무언가를 쓰려는 화면은 반드시 role을 함께 키로 써야 한다 — id만 믿으면
// 시설장을 고치려다 같은 번호의 직원을 고치게 된다(V1.88 사고).
export async function getMembersIncludingAdmins() {
    const companyId = getCompanyId();
    if (!companyId) {
        throw new Error('Company ID가 필요합니다. 다시 로그인해주세요.');
    }

    return fetchWithAuth(`/admin/users/members?companyId=${companyId}&includeAdmins=true`);
}

// 역할별 회원 조회 (companyId 추가)
export async function getMembersByRole(role: string) {
    const companyId = getCompanyId();
    if (!companyId) {
        throw new Error('Company ID가 필요합니다. 다시 로그인해주세요.');
    }

    return fetchWithAuth(`/admin/users/members?companyId=${companyId}&role=${role}`);
}

// 상태별 회원 조회 (companyId 추가)
export async function getMembersByStatus(status: string) {
    const companyId = getCompanyId();
    if (!companyId) {
        throw new Error('Company ID가 필요합니다. 다시 로그인해주세요.');
    }

    return fetchWithAuth(`/admin/users/members?companyId=${companyId}&status=${status}`);
}

// 특정 회원 조회
export async function getMemberById(id: string) {
    return fetchWithAuth(`/admin/users/${id}/profile`);
}

// 회원 정보 수정
export async function updateMember(id: string, updateData: {
    name?: string;
    email?: string;
    phoneNumber?: string;
    role?: string;
    department?: string;
    position?: string;
    status?: string;
}) {
    return fetchWithAuth(`/admin/users/${id}/update`, {
        method: 'PUT',
        body: JSON.stringify(updateData),
    });
}

// 회원 삭제
export async function deleteMember(id: string) {
    return fetchWithAuth(`/admin/users/${id}`, {
        method: 'DELETE',
    });
}

// ================== 멤버 권한 관리 API ==================

// 멤버 권한 조회
export async function getMemberPermissions(memberId: string) {
    return fetchWithAuth(`/api/v1/members/${memberId}/permissions`);
}

// 멤버 권한 수정
export async function updateMemberPermissions(memberId: string, permissions: string[]) {
    return fetchWithAuth(`/api/v1/members/${memberId}/permissions`, {
        method: 'PUT',
        body: JSON.stringify({ permissions }),
    });
}

// ================== 직책 관리 API ==================

// 직책 목록 조회
export async function getPositions() {
    const companyId = getCompanyId();
    if (!companyId) {
        throw new Error('Company ID가 필요합니다. 다시 로그인해주세요.');
    }
    return fetchWithAuth(`/api/v1/positions?companyId=${companyId}`);
}

// 직책 생성
export async function createPosition(data: { name: string; description?: string; memberRole?: 'caregiver' | 'office' | null; sortOrder?: number }) {
    const companyId = getCompanyId();
    if (!companyId) {
        throw new Error('Company ID가 필요합니다. 다시 로그인해주세요.');
    }
    return fetchWithAuth(`/api/v1/positions?companyId=${companyId}`, {
        method: 'POST',
        body: JSON.stringify(data),
    });
}

// 직책 수정
export async function updatePosition(id: number, data: { name?: string; description?: string; memberRole?: 'caregiver' | 'office' | null; sortOrder?: number }) {
    return fetchWithAuth(`/api/v1/positions/${id}`, {
        method: 'PUT',
        body: JSON.stringify(data),
    });
}

// 직책 삭제
export async function deletePosition(id: number) {
    return fetchWithAuth(`/api/v1/positions/${id}`, {
        method: 'DELETE',
    });
}

// 회원에게 직책 배정
export async function assignPositionToMember(memberId: string, positionId: number | null) {
    const url = positionId !== null
        ? `/api/v1/positions/assign?memberId=${memberId}&positionId=${positionId}`
        : `/api/v1/positions/assign?memberId=${memberId}`;
    return fetchWithAuth(url, {
        method: 'PUT',
    });
}

// ================== 호환성을 위한 기존 함수들 ==================

// 기존 코드와의 호환성을 위해 유지
export async function getVacationsForMonth(year: number, month: number) {
    const startDate = `${year}-${String(month).padStart(2, '0')}-01`;
    const endDate = new Date(year, month, 0).toISOString().split('T')[0]; // 해당 월의 마지막 날
    return getVacationCalendar(startDate, endDate);
}

export async function getVacationLimitsForMonth(year: number, month: number) {
    const startDate = `${year}-${String(month).padStart(2, '0')}-01`;
    const endDate = new Date(year, month, 0).toISOString().split('T')[0]; // 해당 월의 마지막 날
    return getVacationLimits(startDate, endDate);
}

export async function getVacationsForDate(date: string) {
    return getVacationForDate(date);
}

export async function getVacationLimitForDate(date: string, role: string) {
    return getVacationForDate(date, role);
}

export async function updateVacationStatus(id: string, status: 'pending' | 'approved' | 'rejected') {
    if (status === 'approved') {
        return approveVacation(id);
    } else if (status === 'rejected') {
        return rejectVacation(id);
    }
    throw new Error('지원하지 않는 상태입니다.');
}

export async function setVacationLimit(date: Date, maxPeople: number, role: string) {
    const dateString = date.toISOString().split('T')[0];
    return saveVacationLimits([{
        date: dateString,
        maxPeople,
        role
    }]);
}

// ================== 사용자 관리 인터페이스 ==================

export interface PendingUser {
    id: string;
    name: string;
    email: string;
    role: string;
    requestedAt: string;
}

// 대기중인 사용자 조회 (기존 코드 호환용)
export async function getPendingUsers(): Promise<PendingUser[]> {
    try {
        const companyId = getCompanyId();
        if (!companyId) {
            throw new Error('Company ID가 필요합니다. 다시 로그인해주세요.');
        }

        return await fetchWithAuth(`/admin/users/pending?companyId=${companyId}`);
    } catch (error) {
        console.error('대기중인 사용자 조회 오류:', error);
        throw error;
    }
}

// 사용자 승인 (기존 코드 호환용)
export async function approveUser(userId: string) {
    // 현재 로그인한 사용자의 ID 가져오기
    const adminId = localStorage.getItem('userId') || 'admin';

    return await fetchWithAuth(`/admin/users/${userId}?action=approve&adminId=${adminId}`, {
        method: 'PUT',
    });
}

// 사용자 거부 (기존 코드 호환용)
export async function rejectUser(userId: string, reason = '승인 기준에 부합하지 않음') {
    // 현재 로그인한 사용자의 ID 가져오기
    const adminId = localStorage.getItem('userId') || 'admin';

    return await fetchWithAuth(`/admin/users/${userId}?action=reject&adminId=${adminId}`, {
        method: 'PUT',
        body: JSON.stringify({rejectReason: reason}),
    });
}

// 모든 사용자 조회 (기존 코드 호환용)
export async function getAllUsers() {
    return getMemberUsers();
}

// 멤버 사용자 조회 (기존 코드 호환용)
export async function getMemberUsers() {
    try {
        const companyId = getCompanyId();
        if (!companyId) {
            throw new Error('Company ID가 필요합니다. 다시 로그인해주세요.');
        }

        return await fetchWithAuth(`/admin/users/members?companyId=${companyId}`);
    } catch (error) {
        console.error('회원 목록 조회 오류:', error);
        throw error;
    }
}

// 사용자 삭제 (기존 코드 호환용)
export async function deleteUser(userId: string) {
    return await fetchWithAuth(`/admin/users/${userId}`, {
        method: 'DELETE',
    });
}

// 사용자 상태 업데이트 (기존 코드 호환용)
export async function updateUserStatus(userId: string, status: 'active' | 'inactive') {
    return await fetchWithAuth(`/admin/users/${userId}/status`, {
        method: 'PUT',
        body: JSON.stringify({status}),
    });
}

// ================== 조직 관리 API ==================

// 조직 프로필 조회
export async function getOrganizationProfile() {
    return fetchWithAuth('/api/v1/organization/profile');
}

// 조직 프로필 업데이트
export async function updateOrganizationProfile(profileData: {
    name: string;
    address?: string;
    contactEmail?: string;
    contactPhone?: string;
}) {
    return fetchWithAuth('/api/v1/organization/profile', {
        method: 'PUT',
        body: JSON.stringify(profileData),
    });
}

// ================== 공지사항 API ==================

// 공지사항 목록 조회 (관리자)
export async function getNotices(filter?: {
    status?: string;
    priority?: string;
    searchQuery?: string;
    startDate?: string;
    endDate?: string;
}) {
    const companyId = getCompanyId();
    if (!companyId) {
        throw new Error('Company ID가 필요합니다. 다시 로그인해주세요.');
    }

    let url = `/api/v1/notices?companyId=${companyId}`;
    if (filter?.status && filter.status !== 'ALL') url += `&status=${filter.status}`;
    if (filter?.priority && filter.priority !== 'ALL') url += `&priority=${filter.priority}`;
    if (filter?.searchQuery) url += `&searchQuery=${encodeURIComponent(filter.searchQuery)}`;
    if (filter?.startDate) url += `&startDate=${filter.startDate}`;
    if (filter?.endDate) url += `&endDate=${filter.endDate}`;

    return fetchWithAuth(url);
}

// 요양 소식(뉴스) 목록 조회 — 케어브이 커뮤니티
export async function getNews(params?: { category?: string; page?: number; size?: number }) {
    const query = new URLSearchParams();
    if (params?.category && params.category !== 'all') query.set('category', params.category);
    query.set('page', String(params?.page ?? 0));
    query.set('size', String(params?.size ?? 20));
    return fetchWithAuth(`/api/v1/news?${query.toString()}`);
}

// 공지사항 목록 조회 (직원 - 게시된 것만)
export async function getPublishedNotices() {
    const companyId = getCompanyId();
    if (!companyId) {
        throw new Error('Company ID가 필요합니다. 다시 로그인해주세요.');
    }

    return fetchWithAuth(`/api/v1/notices/published?companyId=${companyId}`);
}

// 공지사항 상세 조회
export async function getNoticeById(id: string) {
    return fetchWithAuth(`/api/v1/notices/${id}`);
}

// 공지사항 등록 (관리자)
export async function createNotice(data: {
    title: string;
    content: string;
    priority: string;
    isPinned: boolean;
    sendPushNotification: boolean;
    attachments?: NoticeAttachmentUpload[];
}) {
    const companyId = getCompanyId();
    if (!companyId) {
        throw new Error('Company ID가 필요합니다. 다시 로그인해주세요.');
    }

    return fetchWithAuth(`/api/v1/notices?companyId=${companyId}`, {
        method: 'POST',
        body: JSON.stringify(data),
    });
}

// 공지사항 수정 (관리자)
export async function updateNotice(id: string, data: {
    title?: string;
    content?: string;
    priority?: string;
    isPinned?: boolean;
    status?: string;
    attachments?: NoticeAttachmentUpload[];
}) {
    return fetchWithAuth(`/api/v1/notices/${id}`, {
        method: 'PUT',
        body: JSON.stringify(data),
    });
}

// 공지사항 삭제 (관리자)
export async function deleteNotice(id: string) {
    return fetchWithAuth(`/api/v1/notices/${id}`, {
        method: 'DELETE',
    });
}

// 공지사항 조회수 증가
export async function incrementNoticeViewCount(id: string) {
    return fetchWithAuth(`/api/v1/notices/${id}/view`, {
        method: 'POST',
    });
}

// 공지사항 상세 조회 (댓글, 읽은 사람 포함)
export async function getNoticeDetail(id: string) {
    return fetchWithAuth(`/api/v1/notices/${id}`);
}

// 공지사항 댓글 목록 조회
export async function getNoticeComments(noticeId: string) {
    return fetchWithAuth(`/api/v1/notices/${noticeId}/comments`);
}

// 공지사항 댓글 등록
export async function createNoticeComment(noticeId: string, content: string) {
    return fetchWithAuth(`/api/v1/notices/${noticeId}/comments`, {
        method: 'POST',
        body: JSON.stringify({ content }),
    });
}

// 공지사항 댓글 삭제
export async function deleteNoticeComment(noticeId: string, commentId: string) {
    return fetchWithAuth(`/api/v1/notices/${noticeId}/comments/${commentId}`, {
        method: 'DELETE',
    });
}

// 공지사항 읽은 사람 목록 조회
export async function getNoticeReaders(noticeId: string) {
    return fetchWithAuth(`/api/v1/notices/${noticeId}/readers`);
}

// 공지사항 읽음 기록
export async function markNoticeAsRead(noticeId: string) {
    const userId = typeof window !== 'undefined' ? localStorage.getItem('userId') || '' : '';
    const userName = typeof window !== 'undefined' ? localStorage.getItem('userName') || '' : '';
    return fetchWithAuth(`/api/v1/notices/${noticeId}/readers`, {
        method: 'POST',
        body: JSON.stringify({ userId, userName }),
    });
}

// ================== 전자결재 양식 API ==================

// 양식 목록 조회 (관리자)
export async function getApprovalTemplates() {
    const companyId = getCompanyId();
    if (!companyId) {
        throw new Error('Company ID가 필요합니다. 다시 로그인해주세요.');
    }
    return fetchWithAuth(`/api/v1/approval-templates?companyId=${companyId}`);
}

// 활성화된 양식 목록 조회 (직원용)
export async function getActiveApprovalTemplates() {
    const companyId = getCompanyId();
    if (!companyId) {
        throw new Error('Company ID가 필요합니다. 다시 로그인해주세요.');
    }
    return fetchWithAuth(`/api/v1/approval-templates/active?companyId=${companyId}`);
}

// 양식 상세 조회
export async function getApprovalTemplateById(id: string) {
    return fetchWithAuth(`/api/v1/approval-templates/${id}`);
}

// 양식 등록 (관리자)
export async function createApprovalTemplate(data: {
    name: string;
    description: string;
    category?: string;
    fileUrl?: string;
    fileName?: string;
    fileSize?: number;
    formSchema?: string;
    templateType?: string;
    defaultApprovalLine?: string;
    defaultViewers?: ApprovalViewerEntry[];
}) {
    const companyId = getCompanyId();
    if (!companyId) {
        throw new Error('Company ID가 필요합니다. 다시 로그인해주세요.');
    }
    return fetchWithAuth(`/api/v1/approval-templates?companyId=${companyId}`, {
        method: 'POST',
        body: JSON.stringify(data),
    });
}

// 양식 수정 (관리자)
export async function updateApprovalTemplate(id: string, data: {
    name?: string;
    description?: string;
    category?: string;
    fileUrl?: string;
    fileName?: string;
    fileSize?: number;
    formSchema?: string;
    templateType?: string;
    defaultApprovalLine?: string;
    defaultViewers?: ApprovalViewerEntry[];
}) {
    return fetchWithAuth(`/api/v1/approval-templates/${id}`, {
        method: 'PUT',
        body: JSON.stringify(data),
    });
}

// 양식 활성화/비활성화 토글 (관리자)
export async function toggleApprovalTemplateActive(id: string) {
    return fetchWithAuth(`/api/v1/approval-templates/${id}?toggleActive=true`, {
        method: 'PUT',
    });
}

// 양식 버전 기록 — 저장할 때마다 남은 그때 모습, 최근 것부터 (2026-11-16)
export async function getApprovalTemplateVersions(id: string | number): Promise<ApprovalTemplateVersion[]> {
    const data = await fetchWithAuth(`/api/v1/approval-templates/${id}/versions`);
    return Array.isArray(data?.versions) ? data.versions : [];
}

// 예전 버전으로 되돌리기 (관리자) — 되돌린 모습도 새 버전으로 남는다
export async function restoreApprovalTemplateVersion(id: string | number, versionId: number) {
    return fetchWithAuth(`/api/v1/approval-templates/${id}/versions/${versionId}/restore`, {
        method: 'POST',
    });
}

// 양식 삭제 (관리자)
export async function deleteApprovalTemplate(id: string) {
    return fetchWithAuth(`/api/v1/approval-templates/${id}`, {
        method: 'DELETE',
    });
}

// ================== 전자결재 요청 API ==================

// 결재 요청 목록 조회 (관리자)
// 백엔드는 formData를 JSON 문자열로 저장하므로 조회 시 객체로 파싱한다
function normalizeApprovalFormData<T extends { formData?: unknown; approvals?: unknown; approval?: unknown }>(res: T): T {
    const parse = (a: any) => {
        if (a && typeof a.formData === 'string' && a.formData.trim()) {
            try { a.formData = JSON.parse(a.formData); } catch { /* 파싱 불가 시 원본 유지 */ }
        }
        return a;
    };
    const r = res as any;
    if (Array.isArray(r?.approvals)) r.approvals.forEach(parse);
    if (r?.approval) parse(r.approval);
    parse(r);
    return res;
}

export async function getApprovalRequests(filter?: {
    status?: string;
    startDate?: string;
    endDate?: string;
    searchQuery?: string;
    /** 양식별 필터 */
    templateId?: string | number;
    /** 기안 대분류 필터 */
    category?: string;
}) {
    const companyId = getCompanyId();
    if (!companyId) {
        throw new Error('Company ID가 필요합니다. 다시 로그인해주세요.');
    }

    let url = `/api/v1/approvals?companyId=${companyId}`;
    if (filter?.status && filter.status !== 'ALL') url += `&status=${filter.status}`;
    if (filter?.startDate) url += `&startDate=${filter.startDate}`;
    if (filter?.endDate) url += `&endDate=${filter.endDate}`;
    if (filter?.searchQuery) url += `&searchQuery=${encodeURIComponent(filter.searchQuery)}`;
    if (filter?.templateId) url += `&templateId=${filter.templateId}`;
    if (filter?.category) url += `&category=${encodeURIComponent(filter.category)}`;

    return normalizeApprovalFormData(await fetchWithAuth(url));
}

// 내 결재 요청 조회 (직원용)
export async function getMyApprovalRequests(requesterId: string) {
    return normalizeApprovalFormData(await fetchWithAuth(`/api/v1/approvals?requesterId=${requesterId}`));
}

// 결재 요청 상세 조회
export async function getApprovalRequestById(id: string) {
    return normalizeApprovalFormData(await fetchWithAuth(`/api/v1/approvals/${id}`));
}

// 결재용 requesterId 반환 (admin은 prefix로 구분하여 memberId 충돌 방지)
export function getApprovalRequesterId(): string {
    if (typeof window === 'undefined') return '';
    const userId = localStorage.getItem('userId') || '';
    const loginType = localStorage.getItem('loginType') || '';
    return loginType === 'admin' ? `admin_${userId}` : userId;
}

/** 결재 작성 내용 — 상신할 때도 임시저장할 때도 같은 모양으로 보낸다 */
export interface ApprovalRequestPayload {
    templateId: number;
    title: string;
    formData?: Record<string, any>;
    attachmentUrl?: string;
    attachmentFileName?: string;
    attachmentFileSize?: number;
    approvalLine?: Array<{ approverType: 'ADMIN' | 'MEMBER'; approverId: number }>;
    /** true면 상신하지 않고 임시저장만 한다 (결재함에 뜨지 않고 알림도 안 나간다) */
    draft?: boolean;
    /**
     * 반려된 기안을 고쳐 올리는 경우 그 원본 id.
     * 주면 서버가 새 기안을 그 문서의 다음 차수로 잇는다 — 원본은 반려 그대로 남는다.
     */
    revisedFromId?: number;
    /** 문서형 — 내가 마지막으로 본 문서 버전. 다른 곳에서 고쳤으면 서버가 409(DOC_CONFLICT)로 막는다 */
    expectedDocRev?: number;
    /** 폼·혼합 양식을 '문서로 쓰기'로 쓴 기안 — true 면 문서 본문으로 저장, false 면 문서로 저장돼 있던 임시저장을 폼으로 되돌린다(웹만 보냄) */
    docMode?: boolean;
}

// 백엔드 DTO의 formData는 String(JSON) — 객체를 그대로 보내면 역직렬화에 실패한다
function toApprovalBody(data: ApprovalRequestPayload) {
    return JSON.stringify({
        ...data,
        ...(data.formData ? { formData: JSON.stringify(data.formData) } : {}),
    });
}

// ── 결재 흐름 묶음: 대결·위임전결 / 열람·처리 기록 / 공람 / 시행문 / 관련 문서 / 설정 ──

/** 대결·위임전결 목록. mine=true면 내가 준 것·받은 것, 관리자가 mine=false면 기관 전체 */
export async function getApprovalDelegations(mine: boolean): Promise<ApprovalDelegation[]> {
    const data = await fetchWithAuth(`/api/v1/approval-delegations?mine=${mine ? 'true' : 'false'}`);
    return Array.isArray(data?.delegations) ? data.delegations : Array.isArray(data) ? data : [];
}

export async function createApprovalDelegation(data: CreateApprovalDelegation) {
    return fetchWithAuth('/api/v1/approval-delegations', { method: 'POST', body: JSON.stringify(data) });
}

/** 철회 — 기록은 남고 효력만 끝난다 */
export async function revokeApprovalDelegation(id: number | string) {
    return fetchWithAuth(`/api/v1/approval-delegations/${id}`, { method: 'DELETE' });
}

function auditQuery(filter: ApprovalAuditFilter): string {
    const params = new URLSearchParams();
    (['requestId', 'actorId', 'action', 'from', 'to'] as const).forEach((key) => {
        const value = filter[key];
        if (value) params.set(key, String(value));
    });
    if (filter.page != null) params.set('page', String(filter.page));
    if (filter.size != null) params.set('size', String(filter.size));
    const text = params.toString();
    return text ? `?${text}` : '';
}

/** 열람·처리 기록 (관리자) */
export async function getApprovalAuditLogs(filter: ApprovalAuditFilter): Promise<{ logs: ApprovalAuditLog[]; total: number; page: number; size: number }> {
    const data = await fetchWithAuth(`/api/v1/approval-audit-logs${auditQuery(filter)}`);
    return {
        logs: Array.isArray(data?.logs) ? data.logs : [],
        total: typeof data?.total === 'number' ? data.total : 0,
        page: typeof data?.page === 'number' ? data.page : filter.page ?? 0,
        size: typeof data?.size === 'number' ? data.size : filter.size ?? 50,
    };
}

/** 열람·처리 기록 CSV — 파일로 내려준다 (다른 내려받기와 같은 방식) */
export async function downloadApprovalAuditCsv(filter: ApprovalAuditFilter): Promise<void> {
    const token = typeof window !== 'undefined' ? localStorage.getItem('authToken') : null;
    const query = auditQuery({ ...filter, page: undefined, size: undefined });
    const response = await fetch(`/api/v1/approval-audit-logs/export${query}`, {
        headers: { ...(token ? { Authorization: `Bearer ${token}` } : {}), 'X-Carev-Flow': '1' },
    });
    if (!response.ok) {
        const error = await response.json().catch(() => ({}));
        throw new Error(error.error || '기록을 내려받지 못했어요.');
    }
    const blob = await response.blob();
    const url = window.URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = '케어브이_결재_열람처리기록.csv';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    window.setTimeout(() => window.URL.revokeObjectURL(url), 1000);
}

/** 인쇄·내려받기는 서버가 볼 수 없으므로 웹이 알린다 — 기록이 꺼져 있으면 서버가 아무것도 남기지 않는다 */
export async function logApprovalAudit(id: string | number, action: 'PRINT' | 'DOWNLOAD', note?: string): Promise<void> {
    try {
        await fetchWithAuth(`/api/v1/approvals/${id}/audit`, {
            method: 'POST',
            body: JSON.stringify({ action, ...(note ? { note } : {}) }),
        });
    } catch (error) {
        // 기록 실패가 인쇄·다운로드를 막으면 안 된다
        console.warn('[결재 기록] 알림 실패:', error);
    }
}

/** 결재 설정 중 흐름 묶음 항목 — 기록 켜기·미결재 알림 시간 */
export async function getApprovalFlowSettings(): Promise<ApprovalFlowSettings> {
    try {
        const data = await fetchWithAuth('/api/v1/approval-settings');
        return {
            auditEnabled: data?.auditEnabled === true,
            remindHours: typeof data?.remindHours === 'number' ? data.remindHours : null,
        };
    } catch {
        return { auditEnabled: false, remindHours: null };
    }
}

export async function updateApprovalFlowSettings(data: Partial<ApprovalFlowSettings>) {
    return fetchWithAuth('/api/v1/approval-settings', { method: 'PUT', body: JSON.stringify(data) });
}

/** 완료 문서를 공람으로 보낸다 (기안자·관리자) */
export async function circulateApproval(id: string | number, viewers: ApprovalViewerEntry[]) {
    return fetchWithAuth(`/api/v1/approvals/${id}/circulate`, { method: 'POST', body: JSON.stringify({ viewers }) });
}

export async function getApprovalCirculation(id: string | number): Promise<ApprovalCirculation> {
    const data = await fetchWithAuth(`/api/v1/approvals/${id}/circulation`);
    return {
        items: Array.isArray(data?.items) ? data.items : [],
        total: typeof data?.total === 'number' ? data.total : 0,
        read: typeof data?.read === 'number' ? data.read : 0,
    };
}

/** 시행문 만들기(관리자·승인 완료 문서) / 해제 */
export async function enforceApproval(id: string | number, recipientText: string) {
    return fetchWithAuth(`/api/v1/approvals/${id}/enforce`, { method: 'POST', body: JSON.stringify({ recipientText }) });
}

export async function unenforceApproval(id: string | number) {
    return fetchWithAuth(`/api/v1/approvals/${id}/enforce`, { method: 'DELETE' });
}

/** 관련 문서 연결 (기안자·관리자) — 보낸 목록이 통째로 새 목록이 된다 */
export async function updateApprovalLinks(id: string | number, linkedIds: (string | number)[]) {
    return fetchWithAuth(`/api/v1/approvals/${id}/links`, { method: 'PUT', body: JSON.stringify({ linkedIds: linkedIds.map(Number) }) });
}

/** 일괄 내려받기 전 확인 — 열람 가능한 문서만 allowed로 돌아온다 */
export async function checkApprovalBulkDownload(ids: (string | number)[]): Promise<{ allowed: string[]; denied: { id: string; reason: string }[] }> {
    const data = await fetchWithAuth('/api/v1/approvals/bulk-download-check', { method: 'POST', body: JSON.stringify({ ids: ids.map(Number) }) });
    return {
        allowed: Array.isArray(data?.allowed) ? data.allowed.map(String) : [],
        denied: Array.isArray(data?.denied) ? data.denied.map((d: { id: number | string; reason?: string }) => ({ id: String(d.id), reason: d.reason || '' })) : [],
    };
}

/** 결재 회사 설정 — 문서형 양식 사용 여부(운영자가 켠다)·삭제 잠금·보존 기간 */
export interface ApprovalSettings {
    docEnabled: boolean;
    deleteLock: boolean;
    retentionYears: number | null;
}

export async function getApprovalSettings(): Promise<ApprovalSettings> {
    try {
        const data = await fetchWithAuth('/api/v1/approval-settings');
        return {
            docEnabled: data?.docEnabled === true,
            deleteLock: data?.deleteLock === true,
            retentionYears: typeof data?.retentionYears === 'number' ? data.retentionYears : null,
        };
    } catch {
        // 서버가 아직 모르는 경로이거나 권한이 없으면 문서형은 꺼진 것으로 본다 — 기존 화면은 그대로
        return { docEnabled: false, deleteLock: false, retentionYears: null };
    }
}

export async function updateApprovalSettings(data: Partial<Pick<ApprovalSettings, 'deleteLock' | 'retentionYears'>>) {
    return fetchWithAuth('/api/v1/approval-settings', { method: 'PUT', body: JSON.stringify(data) });
}

/** 같은 문서의 차수별 기안(본문 비교용) */
export interface ApprovalRevisionEntry {
    id: number | string;
    revision: number;
    status: string;
    createdAt?: string;
    formData?: Record<string, unknown> | string | null;
}

export async function getApprovalRevisions(id: string | number): Promise<ApprovalRevisionEntry[]> {
    const data = await fetchWithAuth(`/api/v1/approvals/${id}/revisions`);
    return Array.isArray(data?.revisions) ? data.revisions : Array.isArray(data) ? data : [];
}

/** 임시저장 문서 이어쓰기 (기안자 본인) */
export async function updateApprovalDraft(id: string | number, data: ApprovalRequestPayload) {
    return fetchWithAuth(`/api/v1/approvals/${id}/draft`, {
        method: 'PUT',
        body: toApprovalBody({ ...data, draft: true }),
    });
}

/** 임시저장 문서 상신 — 이 시점에 결재선이 검증되고 결재자에게 알림이 간다 */
export async function submitApprovalDraft(id: string | number, data: ApprovalRequestPayload) {
    return fetchWithAuth(`/api/v1/approvals/${id}/submit`, {
        method: 'POST',
        body: toApprovalBody({ ...data, draft: false }),
    });
}

// 결재 요청 생성
export async function createApprovalRequest(data: ApprovalRequestPayload) {
    const companyId = getCompanyId();
    const requesterId = getApprovalRequesterId();
    const userName = typeof window !== 'undefined' ? localStorage.getItem('userName') || '' : '';

    if (!companyId) {
        throw new Error('Company ID가 필요합니다. 다시 로그인해주세요.');
    }

    return fetchWithAuth(`/api/v1/approvals?companyId=${companyId}&requesterId=${requesterId}&requesterName=${encodeURIComponent(userName)}`, {
        method: 'POST',
        body: toApprovalBody(data),
    });
}

// 결재 승인 — options.signatureBase64가 있으면 즉석 서명, 없으면 등록 서명 자동 사용
export async function approveApprovalRequest(id: string, options?: { signatureBase64?: string; comment?: string; force?: boolean }) {
    const userId = typeof window !== 'undefined' ? localStorage.getItem('userId') || '' : '';
    const userName = typeof window !== 'undefined' ? localStorage.getItem('userName') || '' : '';

    const approveBody = buildApproveBody(options);

    // force: 관리자 직권 승인 — 남은 검토 단계를 건너뛰고 즉시 최종 승인
    return fetchWithAuth(`/api/v1/approvals/${id}?action=approve&processedBy=${userId}&processedByName=${encodeURIComponent(userName)}${options?.force ? '&force=true' : ''}`, {
        method: 'PUT',
        // 서명·의견(선택)을 JSON 본문으로 — 둘 다 없으면 본문 없이
        ...(approveBody ? { body: JSON.stringify(approveBody) } : {}),
    });
}

// ── 고충·신고 + 건의함 (VoiceBox) ─────────────────────────
export type VoiceMessageItem = {
    id: number;
    type: 'GRIEVANCE' | 'SUGGESTION';
    title: string;
    content: string;
    isAnonymous: boolean;
    authorName: string;
    status: 'RECEIVED' | 'IN_REVIEW' | 'RESOLVED' | 'ON_HOLD';
    adminReply: string | null;
    repliedAt: string | null;
    createdAt: string | null;
};

export async function createVoiceMessage(input: {
    type: 'GRIEVANCE' | 'SUGGESTION';
    title: string;
    content: string;
    isAnonymous: boolean;
}) {
    return fetchWithAuth('/api/v1/voice-box', {
        method: 'POST',
        body: JSON.stringify(input),
    });
}

// scope=admin은 기관 관리자만 (직원은 403), mine은 본인 제출 내역
export async function getVoiceMessages(scope: 'admin' | 'mine', type?: 'GRIEVANCE' | 'SUGGESTION') {
    const query = new URLSearchParams({ scope });
    if (type) query.set('type', type);
    return fetchWithAuth(`/api/v1/voice-box?${query.toString()}`);
}

export async function updateVoiceMessage(id: number, input: { status?: string; adminReply?: string }) {
    return fetchWithAuth(`/api/v1/voice-box/${id}`, {
        method: 'PATCH',
        body: JSON.stringify(input),
    });
}

// 결재선 지정 가능 결재자 후보 목록 (회사 관리자 + 결재 권한 보유 직원)
export async function getApproverCandidates() {
    const companyId = getCompanyId();
    if (!companyId) {
        throw new Error('Company ID가 필요합니다. 다시 로그인해주세요.');
    }
    return fetchWithAuth(`/api/v1/approvals/approver-candidates?companyId=${companyId}`);
}

// 열람 대상 지정 후보 (직책 + 사람)
export async function getViewerCandidates(): Promise<{
    positions: ViewerPositionCandidate[];
    people: ApproverCandidate[];
}> {
    const companyId = getCompanyId();
    if (!companyId) {
        throw new Error('Company ID가 필요합니다. 다시 로그인해주세요.');
    }
    const response = await fetchWithAuth(`/api/v1/approvals/viewer-candidates?companyId=${companyId}`);
    return {
        positions: Array.isArray(response?.positions) ? response.positions : [],
        people: Array.isArray(response?.people) ? response.people : [],
    };
}

// ================== 과거 문서 이관 (관리자) ==================

/** 기관에 나눠줄 이관 색인 양식(엑셀)을 내려받는다 */
export async function downloadApprovalImportTemplate(): Promise<void> {
    const companyId = getCompanyId();
    if (!companyId) {
        throw new Error('Company ID가 필요합니다. 다시 로그인해주세요.');
    }

    const token = typeof window !== 'undefined' ? localStorage.getItem('authToken') : null;
    const response = await fetch(`/api/v1/approvals/import/template?companyId=${companyId}`, {
        headers: token ? { Authorization: `Bearer ${token}` } : {},
    });

    if (!response.ok) {
        const error = await response.json().catch(() => ({}));
        throw new Error(error.error || '양식을 내려받지 못했습니다.');
    }

    const blob = await response.blob();
    const url = window.URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = '케어브이_결재문서_이관양식.xlsx';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    window.URL.revokeObjectURL(url);
}

/** 이관 색인(엑셀)을 읽어본다 — 저장하지 않는다 */
export async function previewApprovalImport(
    file: File,
    uploadedFileNames: string[] = [],
): Promise<ApprovalImportPreview> {
    const companyId = getCompanyId();
    if (!companyId) {
        throw new Error('Company ID가 필요합니다. 다시 로그인해주세요.');
    }

    const formData = new FormData();
    formData.append('file', file);
    // 이미 올려둔 파일 이름을 함께 보내면, 색인에 적혔는데 빠진 파일을 미리 짚어준다
    uploadedFileNames.forEach((name) => formData.append('uploadedFileNames', name));

    const token = typeof window !== 'undefined' ? localStorage.getItem('authToken') : null;
    const response = await fetch(`/api/v1/approvals/import/preview?companyId=${companyId}`, {
        method: 'POST',
        headers: token ? { Authorization: `Bearer ${token}` } : {},
        body: formData,
    });

    const data = await response.json().catch(() => ({}));
    if (!response.ok) {
        throw new Error(data.error || '색인 파일을 읽지 못했습니다.');
    }
    return data.preview;
}

/** 확정 등록 — 문제가 있는 줄은 건너뛰고 나머지가 들어간다 */
export async function importApprovals(payload: {
    templateId?: number;
    source?: string;
    rows: ApprovalImportRow[];
    files: Record<string, { filePath: string; fileSize?: number }>;
    viewers?: ApprovalViewerEntry[];
}): Promise<{ result: ApprovalImportPreview; message: string }> {
    const companyId = getCompanyId();
    if (!companyId) {
        throw new Error('Company ID가 필요합니다. 다시 로그인해주세요.');
    }

    return fetchWithAuth(`/api/v1/approvals/import?companyId=${companyId}`, {
        method: 'POST',
        body: JSON.stringify(payload),
    });
}

// 로그인 관리자 + 회사 정보 조회 (직인 URL 포함)
export async function getUserInfo() {
    return fetchWithAuth('/api/v1/users/info');
}

// 첨부·자료실 업로드 용량 한도. 채팅(20MB)과는 별도 — 서버도 같은 값으로 검증한다.
export const MAX_UPLOAD_SIZE = 50 * 1024 * 1024;
export const MAX_UPLOAD_SIZE_MESSAGE = '파일은 최대 50MB까지 올릴 수 있습니다';

// Vercel 서버리스 프록시(Next API route)는 요청 본문이 ~4.5MB로 제한된다.
// 자료실 첨부처럼 큰 파일은 브라우저에서 백엔드로 직접 올려 프록시를 우회한다.
// 인증은 fetchWithAuth와 같은 401 갱신 규칙을 따르고, 413(용량 초과)은 공용 안내 문구로 통일한다.
export async function uploadFormDataDirect(path: string, formData: FormData): Promise<any> {
    const backendUrl = process.env.NEXT_PUBLIC_API_URL || 'https://silverithm.site';
    const url = `${backendUrl}${path}`;

    const send = async (token: string | null) => {
        const headers: Record<string, string> = {};
        if (token) headers['Authorization'] = `Bearer ${token}`;
        return fetch(url, { method: 'POST', headers, body: formData });
    };

    let token = typeof window !== 'undefined' ? localStorage.getItem('authToken') : null;
    let response = await send(token);

    if (response.status === 401) {
        try {
            token = await refreshAccessTokenOnce();
        } catch (refreshError) {
            if (!isTransientError(refreshError)) {
                handleLogout();
            }
            throw new Error('인증이 만료되었습니다. 다시 로그인해주세요.');
        }
        response = await send(token);
    }

    if (response.status === 413) {
        throw new Error(MAX_UPLOAD_SIZE_MESSAGE);
    }

    if (!response.ok) {
        const error = await response.json().catch(() => ({}));
        throw new Error(error.error || '파일 업로드 실패');
    }

    return response.json();
}

// 공용 파일 업로드 헬퍼 (컴포넌트별 중복 제거용)
export async function uploadFileToServer(
    file: File | Blob,
    options: { category?: string; fileName?: string } = {}
): Promise<{ filePath: string; fileName: string; fileSize: number }> {
    if (file.size > MAX_UPLOAD_SIZE) {
        throw new Error(MAX_UPLOAD_SIZE_MESSAGE);
    }

    const formData = new FormData();
    if (options.fileName) {
        formData.append('file', file, options.fileName);
    } else {
        formData.append('file', file);
    }

    const category = options.category ?? 'attachments';
    const result = await uploadFormDataDirect(`/api/v1/files/upload?category=${category}`, formData);
    return {
        filePath: result.filePath,
        fileName: result.fileName,
        fileSize: result.fileSize,
    };
}

// ================== 결재 서명/기관 직인 API ==================

// 내 결재 서명 조회 ({ signatureUrl: string | null })
export async function getMySignature() {
    return fetchWithAuth('/api/v1/signatures/me');
}

// 내 결재 서명 등록 (base64 PNG — data URL 허용)
export async function registerMySignature(imageBase64: string) {
    return fetchWithAuth('/api/v1/signatures', {
        method: 'POST',
        body: JSON.stringify({ imageBase64 }),
    });
}

// 내 결재 서명 삭제
export async function deleteMySignature() {
    return fetchWithAuth('/api/v1/signatures', { method: 'DELETE' });
}

/**
 * 내 직책 변경 (관리자 전용).
 * 기관 직책 목록에서 고른 id를 보낸다. null이면 직책 없음 — 결재선·채팅에 '관리자'로 보인다.
 */
export async function updateMyPosition(positionId: number | null) {
    return fetchWithAuth('/api/v1/users/position', {
        method: 'PUT',
        body: JSON.stringify({ positionId }),
    });
}

/**
 * 그날 하루치 배차 수정본.
 *
 * 배차표는 노선 설정에서 매일 다시 계산된다. 그날만의 조정("오늘은 저 어르신을 저 차에")은
 * 설정을 건드리지 않고 여기에 따로 쌓아 그날 화면에만 얹는다.
 */
export async function getDispatchOverrides(date: string) {
    const companyId = getCompanyId();
    if (!companyId) {
        throw new Error('Company ID가 필요합니다. 다시 로그인해주세요.');
    }
    return fetchWithAuth(`/api/v1/dispatch-overrides?companyId=${companyId}&date=${date}`);
}

/** 그날 수정본 저장. 빈 배열을 보내면 그 날은 설정대로 돌아간다 */
export async function saveDispatchOverrides(date: string, assignments: unknown[]) {
    const companyId = getCompanyId();
    if (!companyId) {
        throw new Error('Company ID가 필요합니다. 다시 로그인해주세요.');
    }
    return fetchWithAuth(`/api/v1/dispatch-overrides?companyId=${companyId}&date=${date}`, {
        method: 'PUT',
        body: JSON.stringify({ assignments }),
    });
}

/** 그날 수정본을 지운다 — 설정대로 되돌린다 */
export async function clearDispatchOverrides(date: string) {
    const companyId = getCompanyId();
    if (!companyId) {
        throw new Error('Company ID가 필요합니다. 다시 로그인해주세요.');
    }
    return fetchWithAuth(`/api/v1/dispatch-overrides?companyId=${companyId}&date=${date}`, {
        method: 'DELETE',
    });
}

/** 내 프로필 사진 등록/교체 (관리자 전용). 직원과 같은 규격 — jpg/png/webp, 5MB 이하 */
export async function uploadMyProfileImage(file: File) {
    const formData = new FormData();
    formData.append('file', file);

    const token = typeof window !== 'undefined' ? localStorage.getItem('authToken') : null;
    const response = await fetch('/api/v1/users/profile-image', {
        method: 'POST',
        headers: token ? { Authorization: `Bearer ${token}` } : {},
        body: formData,
    });

    const data = await response.json().catch(() => ({}));
    if (!response.ok) {
        throw new Error(data?.error || '프로필 사진 업로드에 실패했습니다.');
    }
    return data as { profileImageUrl?: string };
}

/** 내 프로필 사진 삭제 (관리자 전용) */
export async function deleteMyProfileImage() {
    return fetchWithAuth('/api/v1/users/profile-image', { method: 'DELETE' });
}

/** 우리 기관 관리자 계정 목록 — 회원관리에서 직원과 한 표에 놓는다 */
export async function getCompanyAdmins() {
    const companyId = getCompanyId();
    if (!companyId) {
        throw new Error('Company ID가 필요합니다. 다시 로그인해주세요.');
    }
    return fetchWithAuth(`/api/v1/users/admins?companyId=${companyId}`);
}

// 기관명 변경 (관리자 전용)
export async function updateCompanyName(companyName: string) {
    return fetchWithAuth('/api/v1/users/company-name', {
        method: 'PUT',
        body: JSON.stringify({ companyName }),
    });
}

// 기관 주소 변경 (관리자 전용, 백엔드에서 지오코딩)
export async function updateCompanyAddress(companyAddress: string) {
    return fetchWithAuth('/api/v1/users/company-address', {
        method: 'PUT',
        body: JSON.stringify({ companyAddress }),
    });
}

// 기관 직인 등록 (관리자 전용, base64 PNG)
export async function uploadCompanySeal(imageBase64: string) {
    return fetchWithAuth('/api/v1/users/company-seal', {
        method: 'PUT',
        body: JSON.stringify({ imageBase64 }),
    });
}

// 기관 직인 삭제 (관리자 전용)
export async function deleteCompanySeal() {
    return fetchWithAuth('/api/v1/users/company-seal', { method: 'DELETE' });
}

// 내 기관 홈페이지 주소 조회 (관리자·직원 모두)
export async function getCompanyHomepage() {
    return fetchWithAuth('/api/v1/users/company-homepage');
}

// 기관 홈페이지 주소 등록/변경 (관리자 전용, 빈 문자열이면 해제)
/** 기관 홈페이지 목록 저장 (블로그·밴드 등 여러 개, 첫 항목이 대표) */
export async function updateCompanyHomepageLinks(links: { name: string; url: string }[]) {
    return fetchWithAuth('/api/v1/users/company-homepage-links', {
        method: 'PUT',
        body: JSON.stringify({ links }),
    });
}

export async function updateCompanyHomepage(homepageUrl: string) {
    return fetchWithAuth('/api/v1/users/company-homepage', {
        method: 'PUT',
        body: JSON.stringify({ homepageUrl }),
    });
}

// 결재 반려 (관리자)
export async function rejectApprovalRequest(id: string, reason: string, options?: { force?: boolean }) {
    const userId = typeof window !== 'undefined' ? localStorage.getItem('userId') || '' : '';
    const userName = typeof window !== 'undefined' ? localStorage.getItem('userName') || '' : '';

    // force: 관리자 직권 반려 — 현재 결재 차례와 무관하게 반려
    return fetchWithAuth(`/api/v1/approvals/${id}?action=reject&processedBy=${userId}&processedByName=${encodeURIComponent(userName)}${options?.force ? '&force=true' : ''}`, {
        method: 'PUT',
        body: JSON.stringify({ reason }),
    });
}

// 일괄 승인 (관리자)
export async function bulkApproveApprovalRequests(ids: string[]) {
    const userId = typeof window !== 'undefined' ? localStorage.getItem('userId') || '' : '';
    const userName = typeof window !== 'undefined' ? localStorage.getItem('userName') || '' : '';

    return fetchWithAuth(`/api/v1/approvals?action=bulk-approve&processedBy=${userId}&processedByName=${encodeURIComponent(userName)}`, {
        method: 'PUT',
        body: JSON.stringify({ ids: ids.map(id => parseInt(id)) }),
    });
}

// 일괄 반려 (관리자)
export async function bulkRejectApprovalRequests(ids: string[], reason: string) {
    const userId = typeof window !== 'undefined' ? localStorage.getItem('userId') || '' : '';
    const userName = typeof window !== 'undefined' ? localStorage.getItem('userName') || '' : '';

    return fetchWithAuth(`/api/v1/approvals?action=bulk-reject&processedBy=${userId}&processedByName=${encodeURIComponent(userName)}`, {
        method: 'PUT',
        body: JSON.stringify({ ids: ids.map(id => parseInt(id)), reason }),
    });
}

// 결재 요청 취소 (직원)
export async function cancelApprovalRequest(id: string) {
    return fetchWithAuth(`/api/v1/approvals/${id}`, {
        method: 'DELETE',
    });
}

// 진행중 결재의 첨부파일 교체 (기안자 본인)
export async function updateApprovalAttachment(
    id: string,
    requesterId: string,
    attachment: { attachmentUrl: string; attachmentFileName?: string; attachmentFileSize?: number }
) {
    return fetchWithAuth(`/api/v1/approvals/${id}/attachment?requesterId=${encodeURIComponent(requesterId)}`, {
        method: 'PUT',
        body: JSON.stringify(attachment),
    });
}

// ================== 일정 API ==================

// 일정 목록 조회
export async function getSchedules(startDate: string, endDate: string) {
    const companyId = getCompanyId();
    if (!companyId) {
        throw new Error('Company ID가 필요합니다. 다시 로그인해주세요.');
    }
    return fetchWithAuth(`/api/v1/schedules?companyId=${companyId}&startDate=${startDate}&endDate=${endDate}`);
}

// 일정 검색 — 제목·내용에 검색어가 든 일정을 넓은 날짜 범위에서 찾는다.
// 서버는 날짜 범위(startDate·endDate)가 있어야 검색 분기를 탄다.
export async function searchSchedules(startDate: string, endDate: string, searchQuery: string) {
    const companyId = getCompanyId();
    if (!companyId) {
        throw new Error('Company ID가 필요합니다. 다시 로그인해주세요.');
    }
    return fetchWithAuth(
        `/api/v1/schedules?companyId=${companyId}&startDate=${startDate}&endDate=${endDate}&searchQuery=${encodeURIComponent(searchQuery)}`
    );
}

// 일정 상세 조회
export async function getScheduleById(id: string) {
    return fetchWithAuth(`/api/v1/schedules/${id}`);
}

// 일정 등록
export async function createSchedule(data: {
    title: string;
    content?: string;
    category: string;
    labelId?: string | number | null;
    color?: string;
    location?: string;
    startDate: string;
    startTime?: string;
    endDate: string;
    endTime?: string;
    isAllDay: boolean;
    sendNotification: boolean;
    participantIds?: string[];
    managerId?: string | number | null;
    /** 담당자 종류. "MEMBER"(직원) | "ADMIN"(관리자). 비어 있으면 서버가 MEMBER로 본다. */
    managerType?: string | null;
    attachments?: {
        fileName: string;
        fileUrl: string;
        fileSize: number;
        mimeType: string;
    }[];
}) {
    const companyId = getCompanyId();
    if (!companyId) {
        throw new Error('Company ID가 필요합니다. 다시 로그인해주세요.');
    }

    return fetchWithAuth(`/api/v1/schedules?companyId=${companyId}`, {
        method: 'POST',
        body: JSON.stringify(data),
    });
}

// 일정 수정
export async function updateSchedule(id: string, data: {
    title?: string;
    content?: string;
    category?: string;
    labelId?: string | number | null;
    color?: string;
    location?: string;
    startDate?: string;
    startTime?: string;
    endDate?: string;
    endTime?: string;
    isAllDay?: boolean;
    sendNotification?: boolean;
    participantIds?: string[];
    managerId?: string | number | null;
    /** 담당자 종류. "MEMBER"(직원) | "ADMIN"(관리자). 비어 있으면 서버가 MEMBER로 본다. */
    managerType?: string | null;
    attachments?: {
        fileName: string;
        fileUrl: string;
        fileSize: number;
        mimeType: string;
    }[];
}) {
    const companyId = getCompanyId();
    if (!companyId) {
        throw new Error('Company ID가 필요합니다. 다시 로그인해주세요.');
    }
    return fetchWithAuth(`/api/v1/schedules/${id}?companyId=${companyId}`, {
        method: 'PUT',
        body: JSON.stringify(data),
    });
}

// 일정 수행완료 상태 변경 (진행도 체크)
export async function updateScheduleCompletion(id: string, completed: boolean) {
    const companyId = getCompanyId();
    if (!companyId) {
        throw new Error('Company ID가 필요합니다. 다시 로그인해주세요.');
    }
    return fetchWithAuth(`/api/v1/schedules/${id}/completion?companyId=${companyId}`, {
        method: 'PUT',
        body: JSON.stringify({ completed }),
    });
}

// ---------- 일정 할 일(담당자 업무) ----------

// 할 일 목록 조회
export async function getScheduleTasks(scheduleId: string) {
    const companyId = getCompanyId();
    if (!companyId) {
        throw new Error('Company ID가 필요합니다. 다시 로그인해주세요.');
    }
    return fetchWithAuth(`/api/v1/schedules/${scheduleId}/tasks?companyId=${companyId}`);
}

// 할 일 추가 (기관 구성원 누구나)
export async function createScheduleTask(
    scheduleId: string,
    data: { content: string; assigneeMemberId?: number | null }
) {
    const companyId = getCompanyId();
    if (!companyId) {
        throw new Error('Company ID가 필요합니다. 다시 로그인해주세요.');
    }
    return fetchWithAuth(`/api/v1/schedules/${scheduleId}/tasks?companyId=${companyId}`, {
        method: 'POST',
        body: JSON.stringify(data),
    });
}

// 할 일 내용·담당자 수정
export async function updateScheduleTask(
    scheduleId: string,
    taskId: string,
    data: { content?: string; assigneeMemberId?: number | null }
) {
    const companyId = getCompanyId();
    if (!companyId) {
        throw new Error('Company ID가 필요합니다. 다시 로그인해주세요.');
    }
    return fetchWithAuth(`/api/v1/schedules/${scheduleId}/tasks/${taskId}?companyId=${companyId}`, {
        method: 'PUT',
        body: JSON.stringify(data),
    });
}

// 할 일 수행완료 토글 (담당자 본인 또는 관리자)
export async function updateScheduleTaskCompletion(
    scheduleId: string,
    taskId: string,
    completed: boolean
) {
    const companyId = getCompanyId();
    if (!companyId) {
        throw new Error('Company ID가 필요합니다. 다시 로그인해주세요.');
    }
    return fetchWithAuth(
        `/api/v1/schedules/${scheduleId}/tasks/${taskId}/completion?companyId=${companyId}`,
        { method: 'PUT', body: JSON.stringify({ completed }) }
    );
}

// 할 일 삭제
export async function deleteScheduleTask(scheduleId: string, taskId: string) {
    const companyId = getCompanyId();
    if (!companyId) {
        throw new Error('Company ID가 필요합니다. 다시 로그인해주세요.');
    }
    return fetchWithAuth(`/api/v1/schedules/${scheduleId}/tasks/${taskId}?companyId=${companyId}`, {
        method: 'DELETE',
    });
}

// 내 할 일 목록 (대시보드 위젯 / 내 업무 필터)
export async function getMyScheduleTasks(startDate?: string, endDate?: string) {
    const companyId = getCompanyId();
    if (!companyId) {
        throw new Error('Company ID가 필요합니다. 다시 로그인해주세요.');
    }
    let url = `/api/v1/schedules/my-tasks?companyId=${companyId}`;
    if (startDate) url += `&startDate=${startDate}`;
    if (endDate) url += `&endDate=${endDate}`;
    return fetchWithAuth(url);
}

// 일정 삭제
export async function deleteSchedule(id: string) {
    const companyId = getCompanyId();
    if (!companyId) {
        throw new Error('Company ID가 필요합니다. 다시 로그인해주세요.');
    }
    return fetchWithAuth(`/api/v1/schedules/${id}?companyId=${companyId}`, {
        method: 'DELETE',
    });
}

// ================== 어르신 관리 API ==================
// 케어 정보 요청 모양 — 타입만 쓰므로 런타임 의존은 생기지 않는다

// 어르신 목록 조회
export async function getCompanyElders() {
    const companyId = getCompanyId();
    if (!companyId) {
        throw new Error('Company ID가 필요합니다. 다시 로그인해주세요.');
    }
    return fetchWithAuth(`/v1/elders/company?companyId=${companyId}`);
}

// 어르신 수 조회 (대시보드용)
export async function getCompanyElderCount() {
    const companyId = getCompanyId();
    if (!companyId) {
        throw new Error('Company ID가 필요합니다. 다시 로그인해주세요.');
    }
    return fetchWithAuth(`/v1/elders/company/count?companyId=${companyId}`);
}

// 어르신 추가
export async function addCompanyElder(data: {
    name: string;
    homeAddress?: string;
    requiredFrontSeat?: boolean;
    careProfile?: ElderCareProfileInput;
}) {
    const companyId = getCompanyId();
    if (!companyId) {
        throw new Error('Company ID가 필요합니다. 다시 로그인해주세요.');
    }
    return fetchWithAuth(`/v1/elders/company?companyId=${companyId}`, {
        method: 'POST',
        body: JSON.stringify({
            name: data.name,
            homeAddress: data.homeAddress || '',
            requiredFrontSeat: data.requiredFrontSeat || false,
            // careProfile은 '안 보냄'과 '빈 객체'가 서버에서 다른 뜻이라 없을 때는 키 자체를 뺀다
            ...(data.careProfile ? { careProfile: data.careProfile } : {}),
        }),
    });
}

// 어르신 수정
export async function updateCompanyElder(id: string | number, data: {
    name: string;
    homeAddress?: string;
    requiredFrontSeat?: boolean;
    careProfile?: ElderCareProfileInput;
}) {
    return fetchWithAuth(`/v1/elders/company/elder/${id}`, {
        method: 'PUT',
        body: JSON.stringify({
            name: data.name,
            homeAddress: data.homeAddress || '',
            requiredFrontSeat: data.requiredFrontSeat || false,
            // 미포함 = 케어 정보를 건드리지 않는다 (계약서 4번)
            ...(data.careProfile ? { careProfile: data.careProfile } : {}),
        }),
    });
}

// 어르신 케어 정보만 갱신 (앱·웹 공용 엔드포인트 — 이름·주소는 건드리지 않는다)
export async function updateElderCareProfile(
    id: string | number,
    profile: ElderCareProfileInput,
    options: { merge?: boolean } = {},
) {
    // merge는 엑셀 채우기 전용이다 — 값이 없는 칸은 저장된 값을 그대로 둔다.
    // 화면 수정은 merge 없이 부른다: 스위치를 끄거나 메모를 지운 것이 저장돼야 한다.
    const query = options.merge ? '?merge=true' : '';
    return fetchWithAuth(`/v1/elders/company/elder/${id}/care-profile${query}`, {
        method: 'PUT',
        body: JSON.stringify(profile),
    });
}

/**
 * 주민번호 전체 보기 — 관리자만 열 수 있고 서버에 열람 로그가 남는다.
 * 목록에는 마스킹본만 실리므로 전체 번호가 필요한 순간에만 이걸 부른다.
 */
export async function revealElderResidentNumber(id: string | number): Promise<string> {
    const data = await fetchWithAuth(`/v1/elders/company/elder/${id}/resident-number`);
    return typeof data?.residentNumber === 'string' ? data.residentNumber : '';
}

// 어르신 삭제
export async function deleteCompanyElder(id: string | number) {
    return fetchWithAuth(`/v1/elders/company/elder/${id}`, {
        method: 'DELETE',
    });
}

/** 삭제하면 함께 지워질 과거 출석 기록 건수 — 못 가져오면 null(문구만 일반형으로) */
export async function getElderDeleteImpact(id: string | number): Promise<number | null> {
    try {
        const data = await fetchWithAuth(`/v1/elders/company/elder/${id}/delete-impact`);
        return typeof data?.attendanceCount === 'number' ? data.attendanceCount : null;
    } catch {
        return null;
    }
}

// ================== 출석 관리 API ==================

// 직원 출석 요약 (대시보드용)
export async function getEmployeeAttendanceSummary(date?: string) {
    const companyId = getCompanyId();
    if (!companyId) {
        throw new Error('Company ID가 필요합니다. 다시 로그인해주세요.');
    }
    const d = date || new Date().toISOString().split('T')[0];
    return fetchWithAuth(`/v1/attendance/employee/summary?companyId=${companyId}&date=${d}`);
}

// 어르신 출석 요약 (대시보드용)
export async function getElderAttendanceSummary(date?: string) {
    const companyId = getCompanyId();
    if (!companyId) {
        throw new Error('Company ID가 필요합니다. 다시 로그인해주세요.');
    }
    const d = date || new Date().toISOString().split('T')[0];
    return fetchWithAuth(`/v1/attendance/elder/summary?companyId=${companyId}&date=${d}`);
}

// 직원 출석 상세 목록
export async function getEmployeeAttendanceList(date?: string) {
    const companyId = getCompanyId();
    if (!companyId) {
        throw new Error('Company ID가 필요합니다. 다시 로그인해주세요.');
    }
    const d = date || new Date().toISOString().split('T')[0];
    return fetchWithAuth(`/v1/attendance/employee?companyId=${companyId}&date=${d}`);
}

// 어르신 출석 상세 목록
export async function getElderAttendanceList(date?: string) {
    const companyId = getCompanyId();
    if (!companyId) {
        throw new Error('Company ID가 필요합니다. 다시 로그인해주세요.');
    }
    const d = date || new Date().toISOString().split('T')[0];
    return fetchWithAuth(`/v1/attendance/elder?companyId=${companyId}&date=${d}`);
}

// 직원 출석 체크
export async function checkEmployeeAttendance(data: {
    memberId: number;
    status: string;
    note?: string;
}) {
    const companyId = getCompanyId();
    if (!companyId) {
        throw new Error('Company ID가 필요합니다. 다시 로그인해주세요.');
    }
    return fetchWithAuth(`/v1/attendance/employee?companyId=${companyId}`, {
        method: 'POST',
        body: JSON.stringify(data),
    });
}

// 어르신 출결 기간 조회 (배차 캘린더/리스트가 월 단위로 읽는다)
export async function getElderAttendanceRange(startDate: string, endDate: string) {
    const companyId = getCompanyId();
    if (!companyId) {
        throw new Error('Company ID가 필요합니다. 다시 로그인해주세요.');
    }
    return fetchWithAuth(
        `/v1/attendance/elder/range?companyId=${companyId}&startDate=${startDate}&endDate=${endDate}`
    );
}

// 어르신 출석 체크
export async function checkElderAttendance(data: {
    elderlyId: number;
    date?: string;
    status: string;
    personalPickup?: boolean;
    personalDropoff?: boolean;
    note?: string;
}) {
    const companyId = getCompanyId();
    if (!companyId) {
        throw new Error('Company ID가 필요합니다. 다시 로그인해주세요.');
    }
    return fetchWithAuth(`/v1/attendance/elder?companyId=${companyId}`, {
        method: 'POST',
        body: JSON.stringify(data),
    });
}

// 직원 일괄 출석 체크
export async function bulkCheckEmployeeAttendance(data: Array<{
    memberId: number;
    status: string;
    note?: string;
}>) {
    const companyId = getCompanyId();
    if (!companyId) {
        throw new Error('Company ID가 필요합니다. 다시 로그인해주세요.');
    }
    return fetchWithAuth(`/v1/attendance/employee/bulk?companyId=${companyId}`, {
        method: 'POST',
        body: JSON.stringify(data),
    });
}

// 어르신 일괄 출석 체크
export async function bulkCheckElderAttendance(data: Array<{
    elderlyId: number;
    date?: string;
    status: string;
    personalPickup?: boolean;
    personalDropoff?: boolean;
    note?: string;
}>) {
    const companyId = getCompanyId();
    if (!companyId) {
        throw new Error('Company ID가 필요합니다. 다시 로그인해주세요.');
    }
    return fetchWithAuth(`/v1/attendance/elder/bulk?companyId=${companyId}`, {
        method: 'POST',
        body: JSON.stringify(data),
    });
}

// ================== 채팅 API ==================

// 채팅방 목록 조회
export async function fetchChatRooms() {
    const companyId = getCompanyId();
    // 채팅은 관리자/직원을 접두사로 구분한다 ([[chatIdentity]] 참고)
    const userId = getMyChatUserId() || '';
    return fetchWithAuth(`/api/v1/chat/rooms?companyId=${companyId}&userId=${userId}`);
}

// 채팅 메시지 조회
export async function fetchChatMessages(roomId: number, page = 0, size = 50) {
    const userId = getMyChatUserId() || '';
    const params = new URLSearchParams({ page: String(page), size: String(size) });
    if (userId) params.append('userId', userId);
    return fetchWithAuth(`/api/v1/chat/rooms/${roomId}/messages?${params.toString()}`);
}

/**
 * 메시지 하나를 기준으로 그 앞뒤를 조회한다.
 *
 * 검색 결과 등 지금 화면에 로드된 최근 목록 밖에 있는 메시지로 이동할 때 쓴다.
 * 응답의 messages는 기존 `/messages` 조회와 같은 ChatMessageDTO 배열·같은 최신순 정렬이다.
 */
export async function fetchChatMessagesAround(roomId: number, messageId: number, size = 50) {
    const userId = getMyChatUserId() || '';
    const params = new URLSearchParams({ messageId: String(messageId), size: String(size) });
    if (userId) params.append('userId', userId);
    return fetchWithAuth(`/api/v1/chat/rooms/${roomId}/messages/around?${params.toString()}`);
}

/**
 * 지정한 날짜의 첫 메시지 id를 조회한다 — 카톡처럼 날짜를 골라 그 날 대화 처음으로 이동할 때 쓴다.
 *
 * 404면 그 날짜 이후 대화가 없다는 뜻으로, 백엔드가 `{"error": "..."}` 형태로 이유를 함께 준다.
 * 호출부는 그 error 메시지를 그대로 사용자에게 보여주면 된다.
 */
export async function fetchFirstMessageOnDate(roomId: number, date: string) {
    const userId = getMyChatUserId() || '';
    const params = new URLSearchParams({ date });
    if (userId) params.append('userId', userId);
    return fetchWithAuth(`/api/v1/chat/rooms/${roomId}/messages/first-on-date?${params.toString()}`);
}

// 채팅 읽음 처리 — 메시지가 몰려 와도 방마다 묶어서 한 번에 하나씩 보낸다 (chatReadQueue 참고).
// 채팅 관리·플로팅 채팅·채팅 도크가 모두 이 함수를 거치므로 한 탭 안에서는 같은 방 요청이 겹치지 않는다.
const chatReadQueue = createChatReadQueue((roomId, lastMessageId) => {
    const userId = getMyChatUserId() || '';
    const userName = typeof window !== 'undefined' ? localStorage.getItem('userName') || '' : '';
    return fetchWithAuth(`/api/v1/chat/rooms/${roomId}/read`, {
        method: 'POST',
        body: JSON.stringify({ userId, userName, lastMessageId }),
    });
});

export function markChatAsRead(roomId: number, lastMessageId: number): Promise<void> {
    // 방을 읽으면 서버가 그 방 알림을 읽음으로 바꾼다 — 오른쪽 위 채팅 카드도 바로 내려가게 다시 받게 한다
    return chatReadQueue.mark(roomId, lastMessageId).then(() => requestNotificationsRefresh());
}

// 채팅 메시지 전송
export async function sendChatMessage(roomId: number, data: {
    senderId: string;
    senderName: string;
    type: string;
    content: string;
    replyToId?: number | null;
    // 같은 식별자로 다시 보내면 서버는 새로 저장하지 않는다 — 소켓 전송 뒤 에코를 못 받았을 때의 재전송용
    clientMessageId?: string;
    // 파일·사진 메시지 (업로드 후 결과를 그대로 실어 보낸다)
    fileUrl?: string;
    fileName?: string;
    fileSize?: number;
    mimeType?: string;
    // 팀 호출을 업무로도 올릴 때만 true — 없으면 호출(알림)만 간다
    asTask?: boolean;
    // asTask일 때만 쓰는 기한 'yyyy-MM-dd'
    taskDueDate?: string;
}) {
    return fetchWithAuth(`/api/v1/chat/rooms/${roomId}/messages`, {
        method: 'POST',
        body: JSON.stringify(data),
    });
}

/**
 * 채팅 파일·사진 전송 (업로드 + 메시지 생성을 서버가 한 번에 처리)
 *
 * 일반 파일 업로드 API와 달리 서버가 열람 가능한 절대 URL을 만들어 돌려주므로,
 * 웹·앱이 같은 형식의 파일 메시지를 갖게 된다.
 */
/**
 * 채팅 파일·사진 전송.
 *
 * batch는 사진 여러 장을 한 번에 보낼 때만 넘긴다. 서버가 마지막 장까지 올라온 뒤
 * "사진 5장" 알림을 한 번만 보내게 하기 위한 것으로, 안 넘기면 장마다 알림이 나간다.
 */
export async function uploadChatFile(
    roomId: number,
    file: File,
    senderId: string,
    senderName: string,
    batch?: { id: string; size: number },
) {
    const formData = new FormData();
    formData.append('file', file);
    formData.append('senderId', senderId);
    formData.append('senderName', senderName);
    if (batch && batch.size > 1) {
        formData.append('batchId', batch.id);
        formData.append('batchSize', String(batch.size));
    }

    // Vercel 프록시(4.5MB)를 거치지 않고 백엔드로 바로 — chatUploadDirect.ts 설명
    let response: Response;
    try {
        response = await postChatFileDirect(roomId, formData, {
            backendUrl: process.env.NEXT_PUBLIC_API_URL || 'https://silverithm.site',
            getToken: () => (typeof window !== 'undefined' ? localStorage.getItem('authToken') : null),
            refreshToken: refreshAccessTokenOnce,
        });
    } catch (error) {
        // 토큰 갱신이 끝내 안 되면 다른 요청과 같이 로그아웃한다(잠깐 흔들린 실패는 그대로 둔다)
        if (error instanceof Error && !isTransientError(error) && error.name !== 'TypeError') {
            handleLogout();
            throw new Error('인증이 만료되었습니다. 다시 로그인해주세요.');
        }
        throw error;
    }

    if (response.status === 413) {
        throw new Error('파일이 너무 커서 보낼 수 없습니다');
    }
    if (!response.ok) {
        const error = await response.json().catch(() => ({}));
        throw new Error(error.error || error.message || '파일 전송에 실패했습니다');
    }
    return response.json();
}

// ================== 기관 전용 자료실 ==================

/** 우리 기관 자료 목록 */
export async function fetchCompanyLibrary() {
    const companyId = getCompanyId();
    if (!companyId) {
        throw new Error('Company ID가 필요합니다. 다시 로그인해주세요.');
    }
    return fetchWithAuth(`/api/v1/company-library?companyId=${companyId}`);
}

/** 자료 등록 — 파일은 공용 업로드 API로 먼저 올리고 그 결과를 실어 보낸다 */
export async function createCompanyLibraryItem(data: {
    title: string;
    description?: string;
    category?: string;
    fileName: string;
    fileSize: number;
    filePath: string;
    uploaderId: string;
    uploaderName: string;
}) {
    const companyId = getCompanyId();
    if (!companyId) {
        throw new Error('Company ID가 필요합니다. 다시 로그인해주세요.');
    }
    return fetchWithAuth(`/api/v1/company-library?companyId=${companyId}`, {
        method: 'POST',
        body: JSON.stringify(data),
    });
}

/** 자료 삭제 */
export async function deleteCompanyLibraryItem(id: number) {
    return fetchWithAuth(`/api/v1/company-library/${id}`, { method: 'DELETE' });
}

/** 지금 접속 중인 사람들의 userId */
export async function fetchOnlineUserIds() {
    const companyId = getCompanyId();
    if (!companyId) {
        throw new Error('Company ID가 필요합니다. 다시 로그인해주세요.');
    }
    return fetchWithAuth(`/api/v1/presence?companyId=${companyId}`);
}

/** 방에서 주고받은 파일·사진 모아보기 */
export async function fetchChatSharedFiles(roomId: number) {
    return fetchWithAuth(`/api/v1/chat/rooms/${roomId}/files`);
}

/**
 * '파일 모아보기' 한 쪽 — 종류·검색어·달로 거른다(서버 /files?size=…).
 * 옛 서버는 이 매개변수를 몰라 통째로 준다 — 받는 쪽이 hasMore 유무로 가린다(chatFilesBrowse.ts).
 */
export async function fetchChatFilesPage(
    roomId: number,
    opts: { kind: 'IMAGE' | 'VIDEO' | 'FILE'; q?: string; beforeId?: number; month?: string; size?: number },
) {
    const params = new URLSearchParams({ kind: opts.kind, size: String(opts.size ?? 60) });
    if (opts.q) params.set('q', opts.q);
    if (opts.beforeId != null) params.set('beforeId', String(opts.beforeId));
    if (opts.month) params.set('month', opts.month);
    return fetchWithAuth(`/api/v1/chat/rooms/${roomId}/files?${params.toString()}`);
}

/** 방 안 메시지 검색 */
export async function searchChatMessages(roomId: number, keyword: string) {
    return fetchWithAuth(`/api/v1/chat/rooms/${roomId}/messages/search?keyword=${encodeURIComponent(keyword)}`);
}

/**
 * 방 공지 설정/해제 — messageId가 null이면 공지를 내린다.
 * fileMessageId를 함께 주면 그 파일 메시지의 파일명·URL이 공지에 스냅샷된다.
 */
export async function updateChatRoomNotice(roomId: number, messageId: number | null, setByName: string, fileMessageId?: number | null) {
    return fetchWithAuth(`/api/v1/chat/rooms/${roomId}/notice`, {
        method: 'PUT',
        body: JSON.stringify({ messageId, setByName, fileMessageId }),
    });
}

// 채팅 리액션 토글
export async function toggleChatReaction(roomId: number, messageId: number, emoji: string) {
    const userId = getMyChatUserId() || '';
    const userName = typeof window !== 'undefined' ? localStorage.getItem('userName') || '' : '';
    return fetchWithAuth(`/api/v1/chat/rooms/${roomId}/messages/${messageId}/reactions`, {
        method: 'POST',
        body: JSON.stringify({ userId, userName, emoji }),
    });
}

// 채팅 메시지 삭제 — 서버가 지우지 않고 '삭제됨'으로 표시만 한다(소프트 삭제).
// 그래서 삭제 후에도 그 자리에 "삭제된 메시지입니다"가 남아 대화 흐름이 끊기지 않는다.
export async function deleteChatMessage(roomId: number, messageId: number) {
    return fetchWithAuth(`/api/v1/chat/rooms/${roomId}/messages/${messageId}`, {
        method: 'DELETE',
    });
}

/**
 * 채팅 메시지 수정 — 본인이 보낸 글 메시지만.
 *
 * 권한·삭제 여부·글 메시지 여부는 모두 서버가 다시 확인한다(화면에서만 가리면 API를 직접 불러 뚫린다).
 * 고쳐진 메시지에는 editedAt이 찍혀 내려오고, 다른 참가자에게는 웹소켓 EDIT 이벤트로 전달된다.
 */
export async function editChatMessage(roomId: number, messageId: number, content: string) {
    return fetchWithAuth(`/api/v1/chat/rooms/${roomId}/messages/${messageId}`, {
        method: 'PUT',
        body: JSON.stringify({ content }),
    });
}

// 채팅방 생성
export async function createChatRoom(data: { name: string; description?: string; creatorId: string; creatorName: string; participantIds: string[] }) {
    const companyId = getCompanyId();
    // 백엔드 ChatRoomCreateRequest는 createdBy/createdByName 필드명을 요구한다
    return fetchWithAuth(`/api/v1/chat/rooms?companyId=${companyId}`, {
        method: 'POST',
        body: JSON.stringify({
            name: data.name,
            description: data.description,
            createdBy: data.creatorId,
            createdByName: data.creatorName,
            participantIds: data.participantIds,
        }),
    });
}

// 채팅방 참가자 조회
export async function fetchChatParticipants(roomId: number) {
    return fetchWithAuth(`/api/v1/chat/rooms/${roomId}/participants`);
}

/** 기존 채팅방에 사람 초대. userIds는 채팅 식별자([[chatIdentity]]) */
export async function addChatParticipants(roomId: number, userIds: string[]) {
    return fetchWithAuth(`/api/v1/chat/rooms/${roomId}/participants`, {
        method: 'POST',
        body: JSON.stringify({ userIds }),
    });
}

// 채팅방 삭제
export async function deleteChatRoom(roomId: number) {
    return fetchWithAuth(`/api/v1/chat/rooms/${roomId}`, {
        method: 'DELETE',
    });
}


// ================== 공개 문의 접수 ==================

export interface ContactInquiryPayload {
    name: string;
    email: string;
    organization?: string;
    phone?: string;
    inquiryType?: string;
    message: string;
}

/**
 * 문의하기·제휴 광고 문의를 서버가 바로 메일로 발송한다.
 *
 * 이전에는 `mailto:`로 방문자의 메일 앱을 열어 직접 보내기를 누르게 했다.
 * 메일 앱이 없으면 아예 접수가 안 되고, 접수 여부도 확인할 수 없었다.
 * 비로그인 공개 엔드포인트라 인증 헤더를 붙이지 않는다.
 */
export async function submitContactInquiry(payload: ContactInquiryPayload): Promise<void> {
    const response = await fetch(`${API_BASE_URL}/api/v1/contact`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
    });

    if (!response.ok) {
        const data = await response.json().catch(() => null);
        throw new Error(
            data?.message || data?.error || '문의 접수에 실패했습니다. 잠시 후 다시 시도해주세요.',
        );
    }
}

// ================== 회의록 (편의기능) ==================

import type {
    CreateMeetingMinutesInput,
    MeetingMinutes as MeetingMinutesModel,
    MinutesSection,
    MinutesSectionContent,
} from '@/types/meetingMinutes';

function requireCompanyIdForMinutes(): string {
    const companyId = getCompanyId();
    if (!companyId) {
        throw new Error('Company ID가 필요합니다. 다시 로그인해주세요.');
    }
    return String(companyId);
}

export async function getMeetingMinutesList(): Promise<MeetingMinutesModel[]> {
    const companyId = requireCompanyIdForMinutes();
    const response = await fetchWithAuth(`/api/v1/meeting-minutes?companyId=${companyId}`);
    return Array.isArray(response?.items) ? response.items : [];
}

export async function getMeetingMinutesById(id: number): Promise<MeetingMinutesModel> {
    const response = await fetchWithAuth(`/api/v1/meeting-minutes/${id}`);
    return response.minutes;
}

export async function createMeetingMinutes(input: CreateMeetingMinutesInput): Promise<MeetingMinutesModel> {
    const companyId = requireCompanyIdForMinutes();
    const response = await fetchWithAuth(`/api/v1/meeting-minutes?companyId=${companyId}`, {
        method: 'POST',
        body: JSON.stringify(input),
    });
    return response.minutes;
}

export async function updateMeetingMinutes(id: number, input: CreateMeetingMinutesInput): Promise<MeetingMinutesModel> {
    const response = await fetchWithAuth(`/api/v1/meeting-minutes/${id}`, {
        method: 'PUT',
        body: JSON.stringify(input),
    });
    return response.minutes;
}

export async function deleteMeetingMinutes(id: number): Promise<void> {
    await fetchWithAuth(`/api/v1/meeting-minutes/${id}`, { method: 'DELETE' });
}

/** 등록 — 참석자에게 서명 요청 푸시가 나간다 */
export async function registerMeetingMinutes(id: number): Promise<MeetingMinutesModel> {
    const response = await fetchWithAuth(`/api/v1/meeting-minutes/${id}/register`, { method: 'POST' });
    return response.minutes;
}

/** 미서명자 재알림 */
export async function remindMeetingMinutes(id: number): Promise<MeetingMinutesModel> {
    const response = await fetchWithAuth(`/api/v1/meeting-minutes/${id}/remind`, { method: 'POST' });
    return response.minutes;
}

/** 본인 서명 (signatureBase64 없으면 등록 서명 자동 사용) */
export async function signMeetingMinutes(
    id: number,
    attendeeId: number,
    signatureBase64?: string | null,
): Promise<MeetingMinutesModel> {
    const response = await fetchWithAuth(`/api/v1/meeting-minutes/${id}/attendees/${attendeeId}/sign`, {
        method: 'POST',
        body: JSON.stringify(signatureBase64 ? { signatureBase64 } : {}),
    });
    return response.minutes;
}

/** 입회 서명 — 관리자/작성자 화면에서 참석자가 직접 그린다 */
export async function guestSignMeetingMinutes(
    id: number,
    attendeeId: number,
    signatureBase64: string,
): Promise<MeetingMinutesModel> {
    const response = await fetchWithAuth(`/api/v1/meeting-minutes/${id}/attendees/${attendeeId}/guest-sign`, {
        method: 'POST',
        body: JSON.stringify({ signatureBase64 }),
    });
    return response.minutes;
}

/** 완료 — 결재함에 완결 문서로 등록 (멱등) */
export async function completeMeetingMinutes(id: number): Promise<MeetingMinutesModel> {
    const response = await fetchWithAuth(`/api/v1/meeting-minutes/${id}/complete`, { method: 'POST' });
    return response.minutes;
}

/** 실시간 전사문 주기 저장 (누적 전문을 통째로 보낸다) */
export async function saveMeetingMinutesTranscript(id: number, transcript: string): Promise<void> {
    await fetchWithAuth(`/api/v1/meeting-minutes/${id}/transcript`, {
        method: 'PUT',
        body: JSON.stringify({ transcript }),
    });
}

/** 녹음 조각 등록 (파일은 uploadFileToServer(category:'meetings')로 먼저 올린다) */
export async function addMeetingMinutesAudioChunk(
    id: number,
    chunk: { seq: number; filePath: string; durationSec?: number | null },
): Promise<void> {
    await fetchWithAuth(`/api/v1/meeting-minutes/${id}/audio-chunks`, {
        method: 'POST',
        body: JSON.stringify(chunk),
    });
}

/** 기관 회의록 양식(섹션 구성) — 커스텀이 없으면 기본값이 온다 */
export async function getMeetingMinutesTemplate(): Promise<MinutesSection[]> {
    const companyId = requireCompanyIdForMinutes();
    const response = await fetchWithAuth(`/api/v1/meeting-minutes/template?companyId=${companyId}`);
    try {
        const parsed = JSON.parse(response?.sections || '[]');
        return Array.isArray(parsed) ? parsed : [];
    } catch {
        return [];
    }
}

export async function saveMeetingMinutesTemplate(sections: MinutesSection[]): Promise<void> {
    const companyId = requireCompanyIdForMinutes();
    await fetchWithAuth(`/api/v1/meeting-minutes/template?companyId=${companyId}`, {
        method: 'PUT',
        body: JSON.stringify({ sections: JSON.stringify(sections) }),
    });
}

/** 실시간 전사용 Deepgram 단명 토큰 */
export async function getSttToken(): Promise<{ accessToken: string; expiresIn: number }> {
    return fetchWithAuth('/api/v1/meeting-minutes-stt-token', { method: 'POST', body: JSON.stringify({}) });
}

/** AI 자동 정리 — 메모+전사문을 섹션별 개조식으로. customInstruction/formatExample은 이번 정리에만 적용되는 선택 지시 */
export async function summarizeMeetingMinutes(input: {
    sections: MinutesSection[];
    rawNotes?: string;
    transcript?: string;
    title?: string;
    customInstruction?: string;
    formatExample?: string;
}): Promise<MinutesSectionContent[]> {
    const response = await fetchWithAuth('/api/v1/meeting-minutes-ai', {
        method: 'POST',
        body: JSON.stringify(input),
    });
    return Array.isArray(response?.sections) ? response.sections : [];
}

// ================== 전자결재 양식 순서 변경 API ==================

/** 양식 관리 화면의 드래그·위/아래 이동 결과를 저장한다. 넘긴 순서 그대로 sortOrder가 매겨진다 */
export async function reorderApprovalTemplates(orderedTemplateIds: (string | number)[]) {
    const companyId = getCompanyId();
    if (!companyId) {
        throw new Error('Company ID가 필요합니다. 다시 로그인해주세요.');
    }
    return fetchWithAuth(`/api/v1/approval-templates/reorder?companyId=${companyId}`, {
        method: 'PUT',
        body: JSON.stringify({ orderedTemplateIds: orderedTemplateIds.map((id) => Number(id)) }),
    });
}

// ================== 채팅방 나가기 ==================

/** 채팅방 나가기 — 삭제(방 자체가 사라짐)와 달리 나만 참가자 목록에서 빠진다. 되돌릴 수 없다 */
export async function leaveChatRoom(roomId: number) {
    const userId = getMyChatUserId() || '';
    return fetchWithAuth(`/api/v1/chat/rooms/${roomId}/leave?userId=${encodeURIComponent(userId)}`, {
        method: 'POST',
        body: JSON.stringify({ userId }),
    });
}

// ================== 채팅방 이름 바꾸기 ==================

/** 채팅방 이름 최대 길이 — 서버(ChatService.MAX_ROOM_NAME_LENGTH)와 같다 */
export const CHAT_ROOM_NAME_MAX = 50;

/**
 * 채팅방 이름을 바꾼다 — 기관 관리자나 방을 만든 사람만 된다(서버가 가린다, 아니면 403).
 * 응답은 바뀐 ChatRoomDTO. 이 응답의 pinned는 기본값(false)이라 목록에 그대로 펼치면 고정이 풀린다 — 이름만 옮긴다.
 */
export async function renameChatRoom(roomId: number, name: string) {
    return fetchWithAuth(`/api/v1/chat/rooms/${roomId}`, {
        method: 'PUT',
        body: JSON.stringify({ name }),
    });
}

// ================== 채팅방 상단 고정 ==================

/**
 * 채팅방을 내 목록 맨 위에 고정하거나 푼다 — 내 목록만 바뀐다(다른 참가자의 목록은 그대로).
 * 응답은 `{ success, pinned }`. 순서·병합 규칙은 [[chatRoomPin]].
 */
export async function setChatRoomPinned(roomId: number, pinned: boolean) {
    const userId = getMyChatUserId() || '';
    return fetchWithAuth(`/api/v1/chat/rooms/${roomId}/pin?userId=${encodeURIComponent(userId)}`, {
        method: 'PUT',
        body: JSON.stringify({ pinned }),
    });
}

// ================== 회의록 양식 (회사당 여러 개, V1.85) ==================

import { MinutesTemplate, parseTemplateResponse } from '@/types/meetingMinutes';

interface RawTemplateResponse {
    id: number | null;
    name: string;
    sectionsJson: string;
    aiInstruction: string | null;
    formatExample: string | null;
    isDefault: boolean;
    sortOrder: number;
}

export interface SaveMeetingMinutesTemplateInput {
    name: string;
    sections: MinutesSection[];
    aiInstruction?: string | null;
    formatExample?: string | null;
    isDefault?: boolean;
    sortOrder?: number;
}

/** 회사의 회의록 양식 목록 — 저장된 게 하나도 없으면 애플리케이션 기본값 1개를 돌려받는다(서버가 채워준다) */
export async function listMeetingMinutesTemplates(): Promise<MinutesTemplate[]> {
    const companyId = requireCompanyIdForMinutes();
    const response = await fetchWithAuth(`/api/v1/meeting-minutes/templates?companyId=${companyId}`);
    const templates = Array.isArray(response?.templates) ? response.templates as RawTemplateResponse[] : [];
    return templates.map(parseTemplateResponse);
}

function templateInputToBody(input: SaveMeetingMinutesTemplateInput) {
    return {
        name: input.name,
        sectionsJson: JSON.stringify(input.sections),
        aiInstruction: input.aiInstruction ?? null,
        formatExample: input.formatExample ?? null,
        isDefault: input.isDefault ?? null,
        sortOrder: input.sortOrder ?? null,
    };
}

/** 양식 생성 (관리자만) */
export async function createMeetingMinutesTemplate(input: SaveMeetingMinutesTemplateInput): Promise<MinutesTemplate> {
    const companyId = requireCompanyIdForMinutes();
    const response = await fetchWithAuth(`/api/v1/meeting-minutes/templates?companyId=${companyId}`, {
        method: 'POST',
        body: JSON.stringify(templateInputToBody(input)),
    });
    return parseTemplateResponse(response.template as RawTemplateResponse);
}

/** 양식 수정 (관리자만) */
export async function updateMeetingMinutesTemplate(
    templateId: number,
    input: SaveMeetingMinutesTemplateInput,
): Promise<MinutesTemplate> {
    const companyId = requireCompanyIdForMinutes();
    const response = await fetchWithAuth(
        `/api/v1/meeting-minutes/templates/${templateId}?companyId=${companyId}`,
        { method: 'PUT', body: JSON.stringify(templateInputToBody(input)) },
    );
    return parseTemplateResponse(response.template as RawTemplateResponse);
}

/** 양식 삭제 (관리자만) */
export async function deleteMeetingMinutesTemplate(templateId: number): Promise<void> {
    const companyId = requireCompanyIdForMinutes();
    await fetchWithAuth(`/api/v1/meeting-minutes/templates/${templateId}?companyId=${companyId}`, {
        method: 'DELETE',
    });
}

// ================== 업무진행도 API ==================
// 기관은 서버가 토큰으로 정한다 — companyId를 보내지 않는다.

/** 기관 업무 목록 — 진행 중 전부 + 최근 7일 안에 끝낸 것 */
export async function fetchWorkTasks(): Promise<WorkTask[]> {
    const response = await fetchWithAuth(`/api/v1/work-tasks`);
    return Array.isArray(response?.tasks) ? response.tasks : [];
}

/** 업무 하나 — 채팅 꼬리줄의 알약이 그 업무를 열 때(목록엔 끝낸 지 오래된 것이 없다) */
export async function fetchWorkTask(id: number): Promise<WorkTask> {
    return fetchWithAuth(`/api/v1/work-tasks/${id}`);
}

export async function createWorkTask(input: WorkTaskInput): Promise<WorkTask> {
    return fetchWithAuth(`/api/v1/work-tasks`, {
        method: 'POST',
        body: JSON.stringify(input),
    });
}

export async function updateWorkTask(id: number, input: WorkTaskInput): Promise<WorkTask> {
    return fetchWithAuth(`/api/v1/work-tasks/${id}`, {
        method: 'PUT',
        body: JSON.stringify(input),
    });
}

/** 목록에서 수행도만 바꿀 때 */
export async function updateWorkTaskProgress(id: number, progress: number): Promise<WorkTask> {
    return fetchWithAuth(`/api/v1/work-tasks/${id}/progress`, {
        method: 'PATCH',
        body: JSON.stringify({ progress }),
    });
}

export async function deleteWorkTask(id: number): Promise<void> {
    await fetchWithAuth(`/api/v1/work-tasks/${id}`, {
        method: 'DELETE',
    });
}

// ================== 내 알림함 API ==================
// 받는 사람은 서버가 토큰으로 정한다 — 남의 알림은 읽거나 확인할 수 없다.

export interface MyNotification {
    id: number;
    title: string;
    message: string;
    /** WORK_TASK, APPROVAL, NOTICE, VACATION_APPROVED … (채팅은 빠져 있다) */
    type: string | null;
    relatedEntityId: number | null;
    relatedEntityType: string | null;
    createdAt: string;
    /** 알림을 일으킨 사람 — 직원 "12", 시설장 "admin_3" (서버 V1.111.0부터, 리마인더·옛 알림은 없다) */
    actorId?: string | null;
    /** 결재 흐름 알림의 세부 종류 — approval_reminder·approval_circulation(type은 approval), approval_delegation(type은 general). 있을 때만 온다 */
    subType?: string | null;
}

/** 확인하지 않은 알림 (최근 며칠, 새것부터) */
export async function fetchMyUnreadNotifications(days = 3): Promise<MyNotification[]> {
    const response = await fetchWithAuth(`/api/v1/notifications/mine?days=${days}`);
    return Array.isArray(response?.notifications) ? response.notifications : [];
}

export async function markMyNotificationsRead(ids: number[]): Promise<number> {
    const response = await fetchWithAuth(`/api/v1/notifications/mine/read`, {
        method: 'POST',
        body: JSON.stringify({ ids }),
    });
    return typeof response?.updated === 'number' ? response.updated : 0;
}

// ================== QR 출퇴근 (관리자) ==================
// 회사는 서버가 토큰으로 정한다 — companyId를 보내지 않는다.

export interface AttendanceSite {
    /** 포스터에 인쇄하는 QR이 가리키는 주소 — https://carev.kr/attend?t=… */
    qrUrl: string;
    /** 서버가 그려 준 QR(SVG 문자열) — 화면에 그대로 끼운다 */
    qrSvg: string;
    latitude: number | null;
    longitude: number | null;
    radiusM: number;
    addressLabel: string | null;
    updatedAt: string | null;
    /** 위치가 아직 없으면 false — 찍어도 거절된다 */
    configured: boolean;
}

export async function getAttendanceSite(): Promise<AttendanceSite> {
    return fetchWithAuth('/api/v1/attendance/site');
}

export async function saveAttendanceSite(data: {
    latitude: number;
    longitude: number;
    radiusM: number;
    addressLabel: string;
}): Promise<AttendanceSite> {
    return fetchWithAuth('/api/v1/attendance/site', { method: 'PUT', body: JSON.stringify(data) });
}

/** QR 새로 만들기 — 벽에 붙인 옛 QR은 바로 쓸 수 없게 된다 */
export async function reissueAttendanceQr(): Promise<AttendanceSite> {
    return fetchWithAuth('/api/v1/attendance/site/qr/reissue', { method: 'POST' });
}

/** 기록 방식 — QR · 어르신 댁(HOME) · 직접 입력. 실험실 T_* 코드가 올 수도 있어 문자열도 받는다 */
export type AttendanceMethod = 'QR' | 'HOME' | 'MANUAL' | (string & {});

/** 하루 안의 근무 구간 하나 — 하루 두 번 출퇴근(오전·오후 운전원). minutes는 출근·퇴근이 다 있을 때 일한 분 */
export interface AttendancePeriod {
    in?: string | null;
    out?: string | null;
    inMethod?: AttendanceMethod | null;
    outMethod?: AttendanceMethod | null;
    inPlace?: string | null;
    outPlace?: string | null;
    inElderName?: string | null;
    outElderName?: string | null;
    minutes?: number | null;
}

export interface AttendanceDailyRow {
    /** 관리자 줄은 직원 번호가 없다(null) — 줄을 가르는 키는 personId */
    memberId?: number | null;
    /** 직원은 "12", 관리자는 "admin_3". 서버가 아직 안 주면 없다 */
    personId?: string | null;
    /** 관리자 계정 줄 */
    admin?: boolean;
    checkInPlace?: string | null;
    checkOutPlace?: string | null;
    /** 어르신 이름만("김순자") — 표 칸은 이걸로 만든다 */
    checkInElderName?: string | null;
    checkOutElderName?: string | null;
    name: string;
    position?: string | null;
    team?: string | null;
    /** 여러 팀에 속하면 전부(새 서버). 없으면 team만 */
    teams?: string[] | null;
    checkInTime?: string | null;
    checkInMethod?: AttendanceMethod | null;
    checkInDistanceM?: number | null;
    checkOutTime?: string | null;
    checkOutMethod?: AttendanceMethod | null;
    checkOutDistanceM?: number | null;
    /** 승인된 휴가가 그날을 덮으면 "연차" 같은 이름 */
    vacation?: string | null;
    note?: string | null;
    /** 그날 근무 구간 전부(옛 서버는 안 준다). checkIn*은 첫 출근, checkOut*은 마지막 퇴근(근무 중이면 비어 있다) */
    periods?: AttendancePeriod[];
    /** 다 찍힌 구간들의 합(분) — 휴게 자동 빼기를 켰으면 휴게를 뺀 값 */
    workedMinutes?: number | null;
    /** 자동으로 뺀 휴게(분) — 안 뺐으면 없다 */
    breakMinutes?: number | null;
    /** 왜 뺐는지(마우스를 올렸을 때 보일 글) */
    breakNote?: string | null;
    /** 관리자가 '마감' 체크한 줄 — 누가·언제(ISO) */
    closed?: boolean;
    closedBy?: string | null;
    closedAt?: string | null;
}

export interface AttendanceDaily {
    date: string;
    radiusM: number;
    counts: { total: number; checkedIn: number; checkedOut: number; notYet: number; onVacation: number };
    rows: AttendanceDailyRow[];
    /** 오늘 거절된 시도 */
    rejected: { memberName: string; time: string; result: string; distanceM?: number | null; method?: AttendanceMethod | null; place?: string | null; elderName?: string | null; personId?: string | null }[];
}

/** 출퇴근 하루 현황 지도 — 그날 찍은 위치·시각·결과 (관리자만) */
export async function getAttendanceScans(date: string): Promise<import('./attendanceScanMap').AttendanceDayMapData> {
    return fetchWithAuth(`/api/v1/attendance/scans?date=${encodeURIComponent(date)}`);
}

export async function getAttendanceDaily(date: string): Promise<AttendanceDaily> {
    return fetchWithAuth(`/api/v1/attendance/daily?date=${encodeURIComponent(date)}`);
}

export interface AttendanceMonthlyDay {
    in?: string | null;
    out?: string | null;
    inMethod?: AttendanceMethod | null;
    outMethod?: AttendanceMethod | null;
    inPlace?: string | null;
    outPlace?: string | null;
    inElderName?: string | null;
    outElderName?: string | null;
    periods?: AttendancePeriod[];
    workedMinutes?: number | null;
    /** 그날 승인된 휴가("연차"·"반차"·"휴무") — 휴가만 있는 날도 days에 들어온다(새 서버) */
    vacation?: string | null;
    note?: string | null;
    breakMinutes?: number | null;
    breakNote?: string | null;
    closed?: boolean;
}

export interface AttendanceMonthlyMember {
    memberId?: number | null;
    personId?: string | null;
    admin?: boolean;
    name: string;
    position?: string | null;
    team?: string | null;
    teams?: string[] | null;
    workedDays: number;
    /** 그달 다 찍힌 구간들의 합(분) — 옛 서버는 안 준다 */
    workedMinutes?: number;
    days: Record<string, AttendanceMonthlyDay>;
}

export interface AttendanceMonthly {
    month: string;
    members: AttendanceMonthlyMember[];
}

export async function getAttendanceMonthly(month: string): Promise<AttendanceMonthly> {
    return fetchWithAuth(`/api/v1/attendance/monthly?month=${encodeURIComponent(month)}`);
}

/** 직원 본인의 오늘 출퇴근 — 대시보드 '출근' 칸(직원 화면). 관리자 계정은 서버가 거절한다 */
export interface MyAttendanceToday {
    today?: { date: string; checkInTime?: string | null; checkOutTime?: string | null } | null;
}

export async function getMyAttendanceToday(): Promise<MyAttendanceToday> {
    return fetchWithAuth('/api/v1/attendance/me');
}

/** 출퇴근 시간을 관리자가 직접 고친다 (HH:mm, 비우면 null). 기록 방법은 '직접 입력'이 된다 */
export async function saveAttendanceRecord(data: {
    /** 직원은 memberId, 관리자는 personId("admin_3") — 둘 중 하나 */
    memberId?: number;
    personId?: string;
    date: string;
    /** 첫 출근 · 마지막 퇴근 — 구간을 모르는 옛 서버용 */
    checkInTime: string | null;
    checkOutTime: string | null;
    /** 그날 구간 전부(빈 목록이면 다 지운다). 새 서버는 이것을 쓴다 */
    periods?: { checkInTime: string | null; checkOutTime: string | null }[];
    /** 생략하면 메모 유지, 빈 문자열이면 지운다 */
    note?: string;
}): Promise<unknown> {
    return fetchWithAuth('/api/v1/attendance/records', { method: 'PUT', body: JSON.stringify(data) });
}

// ---- 어르신 댁 출퇴근 (2026-12-06) ----

export interface HomeSettingsPerson {
    personId: string;
    name: string;
    position?: string | null;
    admin?: boolean;
}

export interface HomeSettings {
    homeCheckOn: boolean;
    /** 100·150·200·300 */
    homeRadiusM: number;
    /** 직원이 댁 앞에서 위치를 등록해도 되는지 */
    homeRegisterOn: boolean;
}

export async function getHomeSettings(): Promise<HomeSettings> {
    return fetchWithAuth('/api/v1/attendance/home-settings');
}

export async function saveHomeSettings(data: HomeSettings): Promise<HomeSettings> {
    return fetchWithAuth('/api/v1/attendance/home-settings', { method: 'PUT', body: JSON.stringify(data) });
}

/** 휴게시간 자동 빼기 — OFF(기본) · WINDOW(정해진 휴게시간대와 겹친 만큼) · HOURS(근무 시간 기준) */
export type BreakMode = 'OFF' | 'WINDOW' | 'HOURS';
/** 근무가 afterMin분 이상이면 deductMin분을 뺀다 */
export interface BreakRule { afterMin: number; deductMin: number }
/** 정해진 휴게시간대 — start·end는 "HH:mm" (끝은 "24:00"도 가능) */
export interface BreakWindow { name: string; start: string; end: string }
export interface BreakSettings { mode: BreakMode; rules: BreakRule[]; windows: BreakWindow[] }

export async function getBreakSettings(): Promise<BreakSettings> {
    return fetchWithAuth('/api/v1/attendance/break-settings');
}

export async function saveBreakSettings(data: BreakSettings): Promise<BreakSettings> {
    return fetchWithAuth('/api/v1/attendance/break-settings', { method: 'PUT', body: JSON.stringify(data) });
}

/** 출퇴근 명단 — 기관의 직원·관리자 전부. excluded면 현황·월별·대시보드·앱에서 안 보인다 */
export interface AttendanceExclusion {
    personId: string;
    name: string;
    position?: string | null;
    team?: string | null;
    admin?: boolean;
    excluded: boolean;
    excludedBy?: string | null;
    excludedAt?: string | null;
}

export async function getAttendanceExclusions(): Promise<AttendanceExclusion[]> {
    return fetchWithAuth('/api/v1/attendance/exclusions');
}

export async function setAttendanceExcluded(personId: string, excluded: boolean): Promise<AttendanceExclusion> {
    return fetchWithAuth('/api/v1/attendance/exclusions', { method: 'PUT', body: JSON.stringify({ personId, excluded }) });
}

/** 여러 명을 한 번에 — 바뀐 사람 수를 돌려준다 */
export async function setAttendanceExcludedBulk(personIds: string[], excluded: boolean): Promise<{ changed: number }> {
    return fetchWithAuth('/api/v1/attendance/exclusions/bulk', { method: 'PUT', body: JSON.stringify({ personIds, excluded }) });
}

/** 하루 현황 줄의 '마감' 체크 — 누가·언제 했는지는 서버가 남긴다 */
export async function setAttendanceClosed(personId: string, date: string, closed: boolean): Promise<{ personId: string; date: string; closed: boolean; closedBy?: string | null; closedAt?: string | null }> {
    return fetchWithAuth('/api/v1/attendance/closes', { method: 'PUT', body: JSON.stringify({ personId, date, closed }) });
}

/** 전체 마감·전체 해제 — 여러 줄을 한 번에 */
export async function setAttendanceClosedBulk(date: string, personIds: string[], closed: boolean): Promise<{ date: string; closed: boolean; changed: number; closedBy?: string | null; closedAt?: string | null }> {
    return fetchWithAuth('/api/v1/attendance/closes/bulk', { method: 'PUT', body: JSON.stringify({ date, personIds, closed }) });
}

/** 위치를 정한 방법 — 주소로 찾음 · 관리자가 지도에서 · 직원이 댁 앞에서 */
export type HomeLocationSource = 'ADDRESS' | 'MAP' | 'DRIVER';

export interface HomeLocationRow {
    elderlyId: number;
    name: string;
    address?: string | null;
    /** 지도에 찍힌 자리의 주소(서버가 좌표로 찾아 줌, 옛 자리는 뒤에서 채움) — 없으면 null */
    placeAddress?: string | null;
    latitude?: number | null;
    longitude?: number | null;
    source?: HomeLocationSource | null;
    setBy?: string | null;
    setAt?: string | null;
}

export interface HomeLocations {
    radiusM: number;
    total: number;
    located: number;
    rows: HomeLocationRow[];
}

export async function getHomeLocations(): Promise<HomeLocations> {
    return fetchWithAuth('/api/v1/attendance/homes');
}

export async function setHomeLocation(elderlyId: number, latitude: number, longitude: number): Promise<HomeLocationRow> {
    return fetchWithAuth(`/api/v1/attendance/homes/${elderlyId}`, { method: 'PUT', body: JSON.stringify({ latitude, longitude }) });
}

export async function deleteHomeLocation(elderlyId: number): Promise<void> {
    await fetchWithAuth(`/api/v1/attendance/homes/${elderlyId}`, { method: 'DELETE' });
}

/** 주소는 있는데 위치가 없는 어르신을 주소로 한꺼번에 찾는다 */
export async function geocodeHomeLocations(): Promise<{ found: number; failed: number; skipped: number; remaining?: number }> {
    return fetchWithAuth('/api/v1/attendance/homes/geocode', { method: 'POST' });
}

/** 엑셀로 어르신 댁 주소 넣기 — 결과 코드는 elderAddressImport.ts의 importResultView가 문구로 바꾼다 */
export interface HomeImportResultRow {
    row: number;
    name: string;
    address: string;
    result: string;
    elderlyId?: number | null;
    elderName?: string | null;
    label?: string | null;
    latitude?: number | null;
    longitude?: number | null;
    replaced: boolean;
    saved: boolean;
    sameName: number;
}

export interface HomeImportResult {
    save: boolean;
    total: number;
    ok: number;
    skipped: number;
    failed: number;
    saved: number;
    rows: HomeImportResultRow[];
}

/** save=false면 미리보기만, save=true면 저장. overwrite=true면 위치가 있던 분도 바꾼다(최대 500줄) */
export async function importHomeAddresses(
    rows: { row: number; name: string; address: string }[],
    options: { save: boolean; overwrite: boolean },
): Promise<HomeImportResult> {
    return fetchWithAuth('/api/v1/attendance/homes/import', {
        method: 'POST',
        body: JSON.stringify({ rows, save: options.save, overwrite: options.overwrite }),
    });
}

export interface AddressCandidate {
    label: string;
    address: string;
    latitude: number;
    longitude: number;
}

/** 주소·장소 이름 찾기 — 최대 5개. 서버에 카카오 키가 없으면 503 */
export async function searchHomeAddress(query: string): Promise<AddressCandidate[]> {
    return fetchWithAuth(`/api/v1/attendance/address-search?q=${encodeURIComponent(query)}`);
}

// ================== 팀 ==================
// 팀은 기관이 직접 만들고 사람을 넣는다. 쓰기는 관리자·회원관리 권한자만(서버가 판단).

/** 팀 목록 + 팀이 없는 직원 */
export async function getTeams(): Promise<import('./teams').TeamsOverview> {
    return fetchWithAuth('/api/v1/teams');
}

export async function createTeam(name: string): Promise<import('./teams').Team> {
    return fetchWithAuth('/api/v1/teams', { method: 'POST', body: JSON.stringify({ name }) });
}

export async function renameTeam(teamId: number, name: string): Promise<import('./teams').Team> {
    return fetchWithAuth(`/api/v1/teams/${teamId}`, { method: 'PATCH', body: JSON.stringify({ name }) });
}

/** 팀만 지운다 — 직원은 그대로 */
export async function deleteTeam(teamId: number): Promise<void> {
    await fetchWithAuth(`/api/v1/teams/${teamId}`, { method: 'DELETE' });
}

/** 이 팀에 들어갈 사람을 통째로 바꾼다 */
export async function setTeamMembers(teamId: number, memberIds: number[]): Promise<import('./teams').Team> {
    return fetchWithAuth(`/api/v1/teams/${teamId}/members`, { method: 'PUT', body: JSON.stringify({ memberIds }) });
}

/** 한 사람이 속할 팀을 통째로 바꾼다 */
export async function setMemberTeams(memberId: number | string, teamIds: number[]): Promise<{ memberId: number; teams: { id: number; name: string }[] }> {
    return fetchWithAuth(`/api/v1/members/${memberId}/teams`, { method: 'PUT', body: JSON.stringify({ teamIds }) });
}

/** 팀 순서 */
export async function reorderTeams(teamIds: number[]): Promise<void> {
    await fetchWithAuth('/api/v1/teams/order', { method: 'PUT', body: JSON.stringify({ teamIds }) });
}

// ================== 채팅: 팀 호출 업무 · 호출 후보 ==================

/** 이 방에서 부를 수 있는 팀(방에 참여자가 있는 팀만)과 어르신 */
export async function getChatMentionTargets(roomId: number) {
    return fetchWithAuth(`/api/v1/chat/rooms/${roomId}/mention-targets`);
}

/** 내가 할게요 */
export async function takeChatTask(messageId: number) {
    return fetchWithAuth(`/api/v1/chat/messages/${messageId}/task/take`, {
        method: 'POST',
    });
}

/** 전달 — 방 참여자에게 */
export async function assignChatTask(messageId: number, userId: string, userName: string) {
    return fetchWithAuth(`/api/v1/chat/messages/${messageId}/task/assign`, {
        method: 'POST',
        body: JSON.stringify({ userId, userName }),
    });
}

export async function completeChatTask(messageId: number) {
    return fetchWithAuth(`/api/v1/chat/messages/${messageId}/task/complete`, {
        method: 'POST',
    });
}

export async function reopenChatTask(messageId: number) {
    return fetchWithAuth(`/api/v1/chat/messages/${messageId}/task/reopen`, {
        method: 'POST',
    });
}

/** 업무 아님 — 요청한 사람·관리자가 아무도 안 맡은 업무를 업무에서 뺀다 (메시지는 그대로) */
export async function dismissChatTask(messageId: number) {
    return fetchWithAuth(`/api/v1/chat/messages/${messageId}/task/dismiss`, {
        method: 'POST',
    });
}

/** 업무로 만들기 — 이미 보낸 글을 업무로 올린다(보낸 사람·관리자). 돌려주는 메시지로 바꿔 끼운다 */
export async function makeChatTask(messageId: number, dueDate?: string | null) {
    return fetchWithAuth(`/api/v1/chat/messages/${messageId}/task`, {
        method: 'POST',
        ...(dueDate ? { body: JSON.stringify({ dueDate }) } : {}),
    });
}

// ================== 공지 첨부 ==================

export interface NoticeAttachmentUpload {
    fileUrl: string;
    fileName: string;
    fileSize: number;
    mimeType: string;
    kind: 'IMAGE' | 'FILE';
}

/** 공지 첨부 한 개 올리기 — 큰 파일이 프록시 한도(~4.5MB)에 걸리지 않게 백엔드로 직접 보낸다 */
export async function uploadNoticeAttachment(file: File | Blob, fileName?: string): Promise<NoticeAttachmentUpload> {
    const formData = new FormData();
    if (fileName) formData.append('file', file, fileName);
    else formData.append('file', file);
    return uploadFormDataDirect('/api/v1/notices/attachments', formData);
}
