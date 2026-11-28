"use client";

import { Fragment } from "react";

import { splitMessageLinks } from "@/lib/messageLinks";
import { tokenizeMentions } from "@/lib/chatMention";
import { useChatMentionNames } from "@/components/chat/ChatMentionContext";

interface Props {
    content: string;
    /** 내 말풍선(진한 배경)인지 — 언급·링크 색을 배경에 맞춘다 */
    isMyMessage: boolean;
}

/** 팀 호출 앞의 작은 사람들 모양 — 직원 호출과 한눈에 구분된다 */
function TeamGlyph() {
    return (
        <svg className="carev-mention-icon" viewBox="0 0 16 16" aria-hidden="true" focusable="false" fill="currentColor">
            <circle cx="5.5" cy="5" r="2.3" />
            <circle cx="11" cy="5.6" r="1.9" opacity="0.75" />
            <path d="M1 13c0-2.5 2-4 4.5-4S10 10.5 10 13z" />
            <path d="M10.6 9.3c2.4-.2 4.4 1 4.4 3.7h-3.7c0-1.5-.3-2.6-.7-3.7z" opacity="0.75" />
        </svg>
    );
}

/**
 * 말풍선 안의 글 — '@이름'을 칩으로 칠하고(직원·나·팀·어르신, 시안 B), 링크는 눌러 열 수 있게 그린다.
 *
 * 링크가 그냥 글자였다: 붙여 넣어도 눌리지 않았다. 언급과 링크가 한 글에 섞여 있을 수
 * 있으므로 링크로 먼저 쪼갠 뒤, 링크가 아닌 조각 안에서만 언급을 찾는다.
 * (앱 `lib/screens/chat_room_screen.dart`의 _buildTextWithMentions와 같은 순서)
 */
export function ChatMessageText({ content, isMyMessage }: Props) {
    const names = useChatMentionNames();
    if (!content) return null;

    return (
        <>
            {splitMessageLinks(content).map((part, i) => {
                if (part.isLink) {
                    return (
                        <a
                            key={i}
                            href={part.url}
                            target="_blank"
                            rel="noopener noreferrer"
                            /* 말풍선 배경 위에서 읽히도록 글자색은 물려받고 밑줄로만 구분한다 */
                            style={{
                                color: "inherit",
                                textDecoration: "underline",
                                textUnderlineOffset: 2,
                                fontWeight: 'var(--font-weight-semibold)',
                                wordBreak: "break-all",
                            }}
                            onClick={(e) => e.stopPropagation()}
                        >
                            {part.text}
                        </a>
                    );
                }

                if (!part.text.includes("@")) {
                    return <Fragment key={i}>{part.text}</Fragment>;
                }

                return tokenizeMentions(part.text, names).map((seg, j) =>
                    seg.kind === "text" ? (
                        <Fragment key={`${i}-${j}`}>{seg.text}</Fragment>
                    ) : (
                        <strong key={`${i}-${j}`} className="carev-mention" data-kind={seg.kind} data-mine={isMyMessage}>
                            {seg.kind === "team" && <TeamGlyph />}
                            {seg.text}
                        </strong>
                    ),
                );
            })}
        </>
    );
}
