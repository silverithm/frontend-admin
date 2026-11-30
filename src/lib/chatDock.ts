import { useSyncExternalStore } from 'react';
import { create } from 'zustand';

/**
 * 대시보드 오른쪽 칸의 '채팅' 자리 (2026-12-01 숲속 대시보드 그림).
 *
 * 대시보드에서는 오른쪽 패널이 직원·업무 대신 채팅을 품는다. 채팅 창을 새로 만들지 않고
 * 셸에 떠 있는 FloatingChat 한 벌을 이 자리로 옮겨 그린다(포털) — 소켓·방 목록·고른 방이
 * 그대로 이어지고, 다른 탭으로 가면 다시 오른쪽 아래 말풍선으로 돌아간다.
 *
 * ChatRail이 자리(slot)를 내놓고 접기 함수를 함께 맡긴다. FloatingChat은 자리가 있으면 그 안에 그린다.
 */
interface ChatDockStore {
    slot: HTMLElement | null;
    /** 붙은 채팅 머리줄의 '패널 접기' — 레일이 맡긴 함수 */
    onCollapse: (() => void) | null;
}

export const useChatDockStore = create<ChatDockStore>(() => ({ slot: null, onCollapse: null }));

/** 레일이 자리를 내놓는다 */
export function setChatDockSlot(slot: HTMLElement, onCollapse: () => void): void {
    useChatDockStore.setState({ slot, onCollapse });
}

/** 레일이 자리를 거둔다 — 그사이 다른 자리가 들어왔으면 건드리지 않는다 */
export function clearChatDockSlot(slot: HTMLElement | null): void {
    if (useChatDockStore.getState().slot === slot) {
        useChatDockStore.setState({ slot: null, onCollapse: null });
    }
}

export const useChatDockSlot = () => useChatDockStore((s) => s.slot);
export const useChatDockCollapse = () => useChatDockStore((s) => s.onCollapse);

/** 오른쪽 패널이 보이는 폭 — globals.css .carev-chat-rail(1280px 이상)과 같은 값 */
export const RAIL_MEDIA_QUERY = '(min-width: 1280px)';
/**
 * 대시보드에서 채팅 칸(320px)을 붙이는 폭 — 내용이 정한 값이다.
 * 왼쪽 메뉴 224 + 본문 여백 32 + 채팅 칸 320을 빼고도 대시보드 본문이 864px(공지·결재·소식 세 칸이
 * 칸마다 278px 이상)으로 남는 폭. 1280에서 붙였더니 세 칸이 227px로 눌려 공지 제목이 몇 글자만 남고
 * 머리줄이 두 줄로 꺾였다. 이보다 좁은 대시보드는 패널 없이 오른쪽 아래 말풍선이 채팅을 맡는다.
 */
export const DOCK_MEDIA_QUERY = '(min-width: 1440px)';

function subscribeMedia(query: string) {
    return (onChange: () => void): (() => void) => {
        if (typeof window === 'undefined' || !window.matchMedia) return () => {};
        const mql = window.matchMedia(query);
        mql.addEventListener('change', onChange);
        return () => mql.removeEventListener('change', onChange);
    };
}
const subscribeRail = subscribeMedia(RAIL_MEDIA_QUERY);
const subscribeDock = subscribeMedia(DOCK_MEDIA_QUERY);
const matches = (query: string) => typeof window !== 'undefined' && !!window.matchMedia && window.matchMedia(query).matches;

/** 지금 화면이 오른쪽 패널을 보여 줄 만큼 넓은가 — 서버 렌더에서는 false */
export function useRailWide(): boolean {
    return useSyncExternalStore(subscribeRail, () => matches(RAIL_MEDIA_QUERY), () => false);
}

/** 대시보드에 채팅 칸을 붙일 만큼 넓은가 — 서버 렌더에서는 false */
export function useDockWide(): boolean {
    return useSyncExternalStore(subscribeDock, () => matches(DOCK_MEDIA_QUERY), () => false);
}
