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

function subscribeRailWidth(onChange: () => void): () => void {
    if (typeof window === 'undefined' || !window.matchMedia) return () => {};
    const mql = window.matchMedia(RAIL_MEDIA_QUERY);
    mql.addEventListener('change', onChange);
    return () => mql.removeEventListener('change', onChange);
}

/** 지금 화면이 오른쪽 패널을 보여 줄 만큼 넓은가 — 서버 렌더에서는 false */
export function useRailWide(): boolean {
    return useSyncExternalStore(
        subscribeRailWidth,
        () => (typeof window !== 'undefined' && !!window.matchMedia && window.matchMedia(RAIL_MEDIA_QUERY).matches),
        () => false,
    );
}
