'use client';

/**
 * 첫 화면 로그인 카드가 쓰는 로그인 상태.
 *
 * localStorage에 토큰이 남아 있다고 로그인 중인 것은 아니다(만료·로그아웃 처리된 토큰).
 * 그래서 마운트 뒤 토큰을 한 번 확인해, 풀린 세션이면 비로그인 카드로 돌려 보낸다.
 * (apiService의 fetchWithAuth는 인증이 풀리면 /login 으로 튕겨 보내므로, 첫 화면에서는 쓰지 않는다.)
 */
import { useCallback, useEffect, useState } from 'react';
import { logout, refreshAuthTokenForSocket } from '@/lib/apiService';
import { readAuthState } from '@/lib/authState';
import { isJwtExpiringSoon } from '@/lib/chatSocketAuth';

export interface HomeSessionUser {
    kind: 'admin' | 'employee';
    name: string;
    companyName: string;
    /** 관리자는 '관리자', 직원은 직급(없으면 '직원') */
    roleLabel: string;
    /** 프로그램 시작 시 여는 경로 */
    programPath: string;
}

export interface HomeNoticeLine {
    id: string;
    title: string;
}

export type HomeSession =
    | { status: 'checking' }
    | { status: 'guest' }
    | { status: 'member'; user: HomeSessionUser; notices: HomeNoticeLine[] };

function readUser(kind: 'admin' | 'employee', programPath: string): HomeSessionUser {
    const name = localStorage.getItem('userName') || '';
    const position = localStorage.getItem('userPosition') || '';
    return {
        kind,
        name,
        companyName: localStorage.getItem('companyName') || '',
        roleLabel: kind === 'admin' ? '관리자' : position || '직원',
        programPath,
    };
}

/** 세션이 일시적으로 흔들린 것(오프라인·서버 오류)인지 — 그럴 때는 로그인 상태를 유지한다. */
function isTransient(error: unknown): boolean {
    return error instanceof TypeError || (error as { isTransient?: boolean })?.isTransient === true;
}

async function fetchNotices(token: string): Promise<Response> {
    const companyId = localStorage.getItem('companyId') || '';
    return fetch(`/api/v1/notices?companyId=${encodeURIComponent(companyId)}&status=PUBLISHED`, {
        headers: { Authorization: `Bearer ${token}`, Accept: 'application/json' },
    });
}

export function useHomeSession(): { session: HomeSession; signOut: () => Promise<void>; refresh: () => void } {
    const [session, setSession] = useState<HomeSession>({ status: 'checking' });
    const [tick, setTick] = useState(0);

    useEffect(() => {
        let cancelled = false;
        const set = (next: HomeSession) => {
            if (!cancelled) setSession(next);
        };

        (async () => {
            const state = readAuthState();
            if (state === 'guest' || state === 'demo') {
                set({ status: 'guest' });
                return;
            }
            const kind = state === 'employee' ? 'employee' : 'admin';
            const programPath = kind === 'employee' ? '/employee' : '/admin';

            let token = localStorage.getItem('authToken');
            try {
                if (isJwtExpiringSoon(token, Date.now())) token = await refreshAuthTokenForSocket();
            } catch (error) {
                if (!isTransient(error)) {
                    await logout();
                    set({ status: 'guest' });
                    return;
                }
            }
            if (!token) {
                set({ status: 'guest' });
                return;
            }

            // 공지 줄을 받으면서 토큰이 아직 살아 있는지도 함께 확인한다
            let notices: HomeNoticeLine[] = [];
            try {
                let res = await fetchNotices(token);
                if (res.status === 401) {
                    token = await refreshAuthTokenForSocket();
                    res = await fetchNotices(token);
                }
                if (res.status === 401) {
                    await logout();
                    set({ status: 'guest' });
                    return;
                }
                if (res.ok) {
                    const body = await res.json();
                    const list = Array.isArray(body?.notices) ? body.notices : [];
                    notices = list
                        .sort((a: { isPinned?: boolean; publishedAt?: string; createdAt?: string }, b: { isPinned?: boolean; publishedAt?: string; createdAt?: string }) => {
                            if (!!a.isPinned !== !!b.isPinned) return a.isPinned ? -1 : 1;
                            return new Date(b.publishedAt || b.createdAt || 0).getTime() - new Date(a.publishedAt || a.createdAt || 0).getTime();
                        })
                        .slice(0, 3)
                        .map((n: { id: string | number; title: string }) => ({ id: String(n.id), title: n.title }));
                }
            } catch (error) {
                if (!isTransient(error)) {
                    await logout();
                    set({ status: 'guest' });
                    return;
                }
            }
            set({ status: 'member', user: readUser(kind, programPath), notices });
        })();

        return () => {
            cancelled = true;
        };
    }, [tick]);

    const signOut = useCallback(async () => {
        await logout();
        setSession({ status: 'guest' });
    }, []);
    const refresh = useCallback(() => setTick((n) => n + 1), []);

    return { session, signOut, refresh };
}
