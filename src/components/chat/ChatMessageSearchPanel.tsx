'use client';

import { useRef, useState } from 'react';
import { FiSearch } from 'react-icons/fi';
import { Text } from '@astryxdesign/core/Text';
import { TextInput } from '@astryxdesign/core/TextInput';
import { VStack } from '@astryxdesign/core/Stack';
import { searchChatMessages } from '@/lib/apiService';

/** 검색 결과 한 줄에 필요한 만큼 — 두 채팅 화면의 메시지 타입이 그대로 들어온다 */
export interface ChatSearchHit {
    id: number;
    senderName?: string;
    content: string;
    createdAt: string;
}

/** "11.28 오후 3:05" — 검색은 여러 날에 걸치므로 날짜를 함께 보인다 */
function formatHitTime(timestamp: string) {
    const d = new Date(timestamp);
    const h = d.getHours();
    return `${d.getMonth() + 1}.${d.getDate()} ${h >= 12 ? '오후' : '오전'} ${h % 12 || 12}:${String(d.getMinutes()).padStart(2, '0')}`;
}

/**
 * 방 안 대화 검색 패널 — 검색어를 넣고 Enter, 결과를 누르면 그 메시지로 이동한다.
 * (관리자 채팅 화면의 검색 패널과 같은 API·같은 규칙. 떠 있는 채팅 창처럼 좁은 곳에 맞춘 모양이다.)
 */
export function ChatMessageSearchPanel<T extends ChatSearchHit>({
    roomId,
    onSelect,
}: {
    roomId: number;
    onSelect: (message: T) => void;
}) {
    const [keyword, setKeyword] = useState('');
    const [results, setResults] = useState<T[] | null>(null);
    const [isSearching, setIsSearching] = useState(false);
    const [hasError, setHasError] = useState(false);
    const requestRef = useRef(0);

    const run = async () => {
        const q = keyword.trim();
        if (!q) return;
        const requestId = ++requestRef.current;
        setIsSearching(true);
        setHasError(false);
        try {
            const response = await searchChatMessages(roomId, q);
            if (requestId !== requestRef.current) return;
            setResults(response?.messages || []);
        } catch (error) {
            if (requestId !== requestRef.current) return;
            console.error('메시지 검색 실패:', error);
            setHasError(true);
            setResults([]);
        } finally {
            if (requestId === requestRef.current) setIsSearching(false);
        }
    };

    return (
        <div style={{ display: 'flex', flexDirection: 'column', flex: 1, minHeight: 0 }}>
            <div style={{ padding: 'var(--spacing-3) var(--spacing-3) var(--spacing-2)', flexShrink: 0 }}>
                <TextInput
                    label="메시지 검색"
                    isLabelHidden
                    startIcon={FiSearch}
                    value={keyword}
                    onChange={setKeyword}
                    onKeyDown={(e: React.KeyboardEvent) => {
                        // 조합 중 Enter는 글자를 확정하는 것이지 검색이 아니다
                        if (e.nativeEvent.isComposing) return;
                        if (e.key === 'Enter') run();
                    }}
                    placeholder="찾을 말을 입력하고 Enter"
                    hasClear
                    width="100%"
                />
            </div>
            <div style={{ padding: '0 var(--spacing-3) var(--spacing-2)', flexShrink: 0 }}>
                {isSearching ? (
                    <Text type="supporting" color="secondary">검색 중...</Text>
                ) : hasError ? (
                    <Text type="supporting" color="secondary">검색에 실패했습니다. 잠시 후 다시 시도해주세요</Text>
                ) : results === null ? (
                    <Text type="supporting" color="secondary">이 방의 대화에서 찾습니다.</Text>
                ) : results.length === 0 ? (
                    <Text type="supporting" color="secondary">일치하는 메시지가 없습니다.</Text>
                ) : (
                    <Text type="supporting" color="secondary">{results.length}건</Text>
                )}
            </div>
            {/* 결과는 이 칸 안에서만 스크롤한다 — 마지막 줄이 잘리지 않게 아래 여백을 둔다 */}
            <div style={{ flex: 1, minHeight: 0, overflowY: 'auto', padding: '0 var(--spacing-3) var(--spacing-3)', overscrollBehavior: 'contain' }}>
                {!isSearching && results && results.length > 0 && (
                    <VStack gap={1}>
                        {results.map((m) => (
                            <button
                                key={m.id}
                                type="button"
                                onClick={() => onSelect(m)}
                                style={{
                                    display: 'block', width: '100%', textAlign: 'left', minWidth: 0,
                                    padding: 'var(--spacing-2)', background: 'var(--color-background-card)',
                                    border: '1px solid var(--color-border)', borderRadius: 'var(--radius-inner)',
                                    cursor: 'pointer',
                                }}
                            >
                                <Text type="supporting" weight="semibold" color="primary" maxLines={1}>
                                    {m.senderName} · {formatHitTime(m.createdAt)}
                                </Text>
                                <Text type="supporting" color="primary" maxLines={2}>{m.content}</Text>
                            </button>
                        ))}
                    </VStack>
                )}
            </div>
        </div>
    );
}
