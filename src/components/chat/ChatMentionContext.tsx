'use client';

import { createContext, useContext, useMemo, type ReactNode } from 'react';

import type { MentionNames } from '@/lib/chatMention';

/**
 * 이 채팅 화면이 아는 이름들 — 말풍선의 '@이름'을 팀·직원·어르신·나로 가려 칠하는 데 쓴다.
 * 감싸지 않은 화면(알림 미리보기 등)은 빈 값이라 예전처럼 모든 '@글자'를 직원 호출로 칠한다.
 */
const ChatMentionContext = createContext<MentionNames>({});

export function ChatMentionProvider({
  members, teams, elders, myName, children,
}: MentionNames & { children: ReactNode }) {
  const value = useMemo<MentionNames>(
    () => ({ members, teams, elders, myName }),
    [members, teams, elders, myName],
  );
  return <ChatMentionContext.Provider value={value}>{children}</ChatMentionContext.Provider>;
}

export function useChatMentionNames(): MentionNames {
  return useContext(ChatMentionContext);
}
