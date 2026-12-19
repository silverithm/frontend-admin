"use client";

import { subheaderStyle, subheaderClass } from '@/components/subheaderStyle';
import { useState, useEffect, useRef, useCallback, useMemo, Fragment } from "react";
import { Client, IMessage } from "@stomp/stompjs";
import { createRoomBoundState, isStaleRoomResponse } from '@/lib/chatRoomSwitch';
import { fetchChatRooms, fetchChatMessages, fetchChatMessagesAround, fetchFirstMessageOnDate, markChatAsRead, toggleChatReaction, createChatRoom, fetchChatParticipants, getChatMentionTargets, addChatParticipants, deleteChatRoom, leaveChatRoom, deleteChatMessage, editChatMessage, uploadChatFile, updateChatRoomNotice, searchChatMessages, setChatRoomPinned, renameChatRoom, makeChatTask, CHAT_ROOM_NAME_MAX } from '@/lib/apiService';
import ScheduleCreateDialog from '@/components/ScheduleCreateDialog';
import { openOrCreateDirectRoom, OPEN_DIRECT_CHAT_EVENT, type DirectChatMember } from '@/lib/directChat';
import { getMyChatUserId } from '@/lib/chatIdentity';
import { createChatClient } from '@/lib/chatSocket';
import { applyIncoming, isLocalOnly } from '@/lib/chatSend';
import { filterRoomsBySearch } from '@/lib/chatRoomSearch';
import { CHAT_ROOM_PIN_EVENT, keepLocalPins, mergeRoomKeepingPin, setRoomPinned, sortRoomsPinnedFirst, type ChatRoomPinChange } from '@/lib/chatRoomPin';
import { useReliableChatSend } from '@/lib/useReliableChatSend';
import { useOlderChatMessages, CHAT_PAGE_SIZE, prependUniqueMessages } from '@/lib/useOlderChatMessages';
import { mergeMissedMessages, hasMissedMessages, readAscendingMessages, isConnectionStale } from '@/lib/chatReconnect';
import { ChatScrollDateBadge, chatDateMarkerProps, useChatScrollDateBadge } from '@/components/chat/ChatScrollDateBadge';
import { useOrgPresenceStore, sortMembersByPresence } from '@/lib/orgPresenceStore';
import { useMessageMenuPosition } from '@/hooks/useMessageMenuPosition';
import { MAX_CHAT_FILE_SIZE, isViewableDocument, chatListImageUrl, chatMediaType } from '@/lib/chatAttachments';
import { describeUploadFailures, type ChatUploadFailure } from '@/lib/chatUploadFailures';
import { buildChatRenderItems, formatDateSeparator, chatAttachmentLabel, lastMessagePreview } from '@/lib/chatMessageGrouping';
import DocumentViewerModal from '@/components/DocumentViewerModal';
import { ChatPhotoGroup } from '@/components/chat/ChatPhotoGroup';
import { ChatImageLightbox, type ChatLightboxItem } from '@/components/chat/ChatImageLightbox';
import { ChatAttachmentLabel } from '@/components/chat/ChatAttachmentLabel';
import { ChatFilesBrowser } from '@/components/chat/ChatFilesBrowser';
import { ChatImage } from '@/components/chat/ChatImage';
import { ChatVideoBubble } from '@/components/chat/ChatVideoBubble';
import MemberItem from '@/components/MemberItem';
import { ChatFileCard } from '@/components/chat/ChatFileCard';
import { ChatRoomAvatarStack, type ChatRoomAvatarPerson } from '@/components/chat/ChatRoomAvatarStack';
import MemberAvatar from '@/components/MemberAvatar';
import '@/styles/staff.css';
import { chatRoomRowLabel, chatRoomRowDescription } from '@/components/chat/ChatRoomRow';
import { ChatMessageText } from '@/components/chat/ChatMessageText';
import { ChatMentionProvider } from '@/components/chat/ChatMentionContext';
import { ChatTaskStrip } from '@/components/chat/ChatTaskStrip';
import { MakeTaskDialog } from '@/components/chat/MakeTaskDialog';
import { ChatAsTaskChip } from '@/components/chat/ChatAsTaskChip';
import { isAdminSession } from '@/lib/chatIdentity';
import { applyTaskUpdate, buildMentionSections, canMakeTask, draftHasTeamMention, effectiveAsTask, taskErrorText, type ChatTask, type MentionTargets } from '@/lib/chatTask';
import ChatMemberPicker from '@/components/ChatMemberPicker';
import { Button } from '@astryxdesign/core/Button';
import { IconButton } from '@astryxdesign/core/IconButton';
import { TextInput } from '@astryxdesign/core/TextInput';
import { TextArea } from '@astryxdesign/core/TextArea';
import { DateInput } from '@astryxdesign/core/DateInput';
import type { ISODateString } from '@astryxdesign/core/Calendar';
import { Loading } from '@/components/Loading';
import { Text } from '@astryxdesign/core/Text';
import { Icon } from '@astryxdesign/core/Icon';
import { Badge } from '@astryxdesign/core/Badge';
import { StatusDot } from '@astryxdesign/core/StatusDot';
import { EmptyState } from '@astryxdesign/core/EmptyState';
import { Avatar } from '@astryxdesign/core/Avatar';
import { Item } from '@astryxdesign/core/Item';
import { Divider } from '@astryxdesign/core/Divider';
import { Spinner } from '@astryxdesign/core/Spinner';
import { SegmentedControlItem } from '@astryxdesign/core/SegmentedControl';
import { SegmentedControl } from '@/components/ui/SlidingSegmentedControl';
import { Banner } from '@astryxdesign/core/Banner';
import { VStack, HStack } from '@astryxdesign/core/Stack';
import { Dialog, DialogHeader } from '@astryxdesign/core/Dialog';
import { Layout, LayoutContent, LayoutFooter } from '@astryxdesign/core/Layout';
import { FiCornerUpLeft, FiPaperclip, FiMessageCircle, FiSearch, FiTrash2, FiLogOut, FiCalendar, FiEdit2, FiVideo, FiCheckSquare } from 'react-icons/fi';
import { IconPin, IconPinnedOff } from '@tabler/icons-react';

import { useVisiblePolling } from '@/lib/useVisiblePolling';
import { useBottomSheetDialog } from '@/hooks/useBottomSheetDialog';
import { scrollBehavior } from '@/lib/reducedMotion';

interface ChatManagementProps {
    onNotification: (message: string, type: "success" | "error" | "info") => void;
    isAdmin?: boolean;
    /** 바깥(우측 레일 등)에서 지목한 대화방 — 열릴 때 이 방을 펴 둔다 */
    initialRoomId?: number | null;
    /** 같은 방을 연달아 지목해도 다시 펴도록, 지목할 때마다 셸이 올려 주는 값 */
    initialRoomNonce?: number;
    /**
     * 전체 안 읽은 메시지 수를 셸에 알린다 — 채팅 탭이 열려 있는 동안은 레일이
     * 내려가 있어(같은 목록 중복) 이 화면이 배지 숫자를 책임진다.
     */
    onUnreadChange?: (total: number) => void;
    /** 지금 화면에 펴 둔 방이 바뀔 때마다 알려준다 — 셸이 그 방의 새 메시지 토스트를 건너뛰는 데 쓴다 */
    onActiveRoomChange?: (roomId: number | null) => void;
}

interface ReactionSummary {
    emoji: string;
    count: number;
    userNames: string[];
    myReaction: boolean;
}

interface ChatMessage {
    id: number;
    chatRoomId: number;
    senderId: string;
    senderName: string;
    senderPosition?: string;
    type: "TEXT" | "IMAGE" | "FILE" | "SYSTEM";
    content: string;
    /** 대화 밖에서 이 메시지를 가리키는 한 줄 — 서버가 정리해 준 "사진"/"동영상"/파일명 */
    displayContent?: string;
    fileUrl?: string;
    /** 목록에 그릴 축소본 — 기존 메시지엔 없을 수 있어 옵셔널 (그럴 땐 원본으로 대체) */
    thumbnailUrl?: string;
    fileName?: string;
    /** 서버가 판단한 첨부 종류 — 저장된 type은 그대로 두고 파생만 내려온다 (동영상도 type은 FILE) */
    mediaType?: "IMAGE" | "VIDEO" | "FILE";
    mimeType?: string;
    fileSize?: number;
    createdAt: string;
    isDeleted: boolean;
    /** 수정된 시각 — null/undefined면 한 번도 고치지 않은 메시지 */
    editedAt?: string | null;
    readCount: number;
    reactions?: ReactionSummary[];
    /** 보내는 쪽이 붙인 식별자 — 서버가 되돌려준다. '전송 중' 말풍선을 이 값으로 찾아 바꾼다 (chatSend.ts) */
    clientMessageId?: string;
    /** 서버에 아직 없는 말풍선의 상태. 서버에서 온 메시지에는 없다 */
    sendingStatus?: "sending" | "failed";
    replyToId?: number;
    replyToSenderName?: string;
    replyToContent?: string;
    replyToType?: string;
    /** 답글 미리보기용 — 원본이 동영상인지 사진인지 (없으면 replyToType으로 대체 판단) */
    replyToMediaType?: string;
    /** 팀 호출(@요양팀)이 만든 업무 — 없으면 null */
    task?: ChatTask | null;
}

interface ChatRoom {
    id: number;
    name: string;
    description?: string;
    /** 서버는 lastMessage로 메시지 전체를 준다 — 미리보기에는 displayContent("사진"/"동영상"/파일명)를 쓴다 */
    lastMessage?: {
        content: string;
        senderName: string;
        createdAt: string;
        displayContent?: string;
        type?: string;
        mediaType?: string;
        mimeType?: string;
        fileName?: string;
    } | null;
    lastMessageAt?: string;
    unreadCount: number;
    participantCount: number;
    /** 방 상단 고정 공지 (없으면 전부 null) */
    noticeMessageId?: number | null;
    noticeContent?: string | null;
    noticeByName?: string | null;
    noticeAt?: string | null;
    noticeFileName?: string | null;
    noticeFileUrl?: string | null;
    /** 방 아이콘에 겹쳐 그릴 참여자(최대 4명, 나는 빠져 있다) — 서버가 목록에 실어 준다 */
    avatars?: ChatRoomAvatarPerson[];
    /**
     * 내 목록 상단 고정 — 사람마다 다르다. 목록 조회만 제대로 채워 주고, 방 하나짜리 응답·소켓 값에는
     * 없거나 기본값(false)이라 합칠 때 mergeRoomKeepingPin으로 지킨다 [[chatRoomPin]]
     */
    pinned?: boolean;
    pinnedAt?: string | null;
    /** 방을 만든 사람의 채팅 사용자 id — 이름 바꾸기 권한(관리자 또는 만든 사람)에 쓴다 */
    createdBy?: string | null;
}

interface WebSocketMessage {
    type: "MESSAGE" | "TYPING" | "READ" | "JOIN" | "LEAVE" | "DELETE" | "EDIT" | "TASK_UPDATED";
    roomId: number;
    senderId?: string;
    senderName?: string;
    message?: ChatMessage;
    isTyping?: boolean;
}

interface ChatParticipant {
    userId: string;
    userName: string;
    role?: string;
    joinedAt?: string;
    profileImageUrl?: string;
    /** 이 사람이 어디까지 읽었는지 — 메시지 옆 '안 읽은 수'를 세는 근거 */
    lastReadMessageId?: number | null;
}


/**
 * 메시지 옆 '아직 안 읽은 사람 수'.
 *
 * 숫자만 덩그러니 두면 무슨 수인지 알 수 없어 화면 낭독기용 설명을 함께 준다.
 * 모두 읽으면(0) 아무것도 그리지 않는다 — 카카오톡과 같다.
 */
function UnreadCount({ count }: { count: number | null }) {
    // null = 참가자를 아직 못 받아온 상태(모른다) — '다 읽음'과 구분해 아무것도 그리지 않는다
    if (count === null || count <= 0) return null;
    return (
        <Text type="supporting" weight="medium" color="accent" aria-label={`${count}명이 아직 읽지 않음`}>
            {count}
        </Text>
    );
}

/**
 * 말풍선 옆 시각·안 읽은 수 — 한 줄 고정(줄바꿈 금지, 줄어들지 않음). 말풍선 쪽이 줄어든다.
 * '오전 8:13'이 두 줄로 꺾이던 것을 막는다. 안 읽은 수가 위, 시각이 아래(앱과 같다).
 */
function MessageMeta({ unread, time, align }: { unread: number | null; time: string; align: "start" | "end" }) {
    return (
        <span style={{ display: "flex", flexDirection: "column", alignItems: align === "end" ? "flex-end" : "flex-start", flexShrink: 0, whiteSpace: "nowrap" }}>
            <UnreadCount count={unread} />
            <Text type="supporting">{time}</Text>
        </span>
    );
}

// Astryx 마이그레이션: bespoke 레이아웃(스플릿 패널/메시지 버블)에서만 쓰는 잔여 색상 — 전부 디자인 토큰
const C = {
    accent: 'var(--color-accent)',
    border: 'var(--color-border)',
    // 남의 말풍선 테두리 — 흰 말풍선이 muted 배경(#f1f1f1) 위에서도 경계가 보이게 한 단계 진한 선을 쓴다
    borderStrong: 'var(--color-border-emphasized)',
    bgGray: 'var(--color-background-muted)',
    gray300: 'var(--color-border-emphasized)',
    gray500: 'var(--color-text-secondary)',
    gray900: 'var(--color-text-primary)',
    card: 'var(--color-background-card)',
    onAccent: 'var(--color-on-accent)',
};

/**
 * 본문의 '@이름'을 눈에 띄게 칠한다.
 *
 * 참가자 목록과 대조하지 않고 패턴만 본다 — 이름이 바뀌거나 방을 나간 뒤에도
 * 지난 대화가 그대로 보여야 하고, 강조가 조금 넉넉한 편이 읽기에 낫다.
 */
function renderWithMentions(content: string, isMyMessage: boolean) {
    if (!content || !content.includes("@")) return content;

    const parts = content.split(/(@[^\s@]{1,20})/g);
    return parts.map((part, index) =>
        part.startsWith("@") && part.length > 1 ? (
            <strong
                key={index}
                style={{
                    fontWeight: 'var(--font-weight-semibold)',
                    color: isMyMessage ? 'var(--color-on-accent)' : 'var(--color-text-accent)',
                    background: isMyMessage ? "rgba(255,255,255,0.22)" : 'var(--color-background-teal)',
                    borderRadius: 'var(--radius-inner)',
                    padding: "0 var(--spacing-0-5)",
                }}
            >
                {part}
            </strong>
        ) : (
            <Fragment key={index}>{part}</Fragment>
        ),
    );
}

// 목록(말풍선·정보 서랍 사진 그리드) 이미지 URL 고르기는 chatListImageUrl(@/lib/chatAttachments)로
// 옮겨 플로팅 채팅(FloatingChat)과 같은 규칙을 공유한다.

// 날짜 구분선(getDateKey/formatDateSeparator)과 사진 묶음 규칙은
// @/lib/chatMessageGrouping으로 옮겨 플로팅 채팅과 같은 규칙을 공유한다.

export function ChatManagement({ onNotification, isAdmin = true, initialRoomId = null, initialRoomNonce = 0, onUnreadChange, onActiveRoomChange }: ChatManagementProps) {
    // 좁은 화면(640px 미만)에서 삭제·나가기 확인 창을 화면 아래에 붙여 올린다(DESIGN.md "Motion")
    const sheetProps = useBottomSheetDialog();
    const [rooms, setRooms] = useState<ChatRoom[]>([]);
    const [selectedRoom, setSelectedRoom] = useState<number | null>(initialRoomId);

    // 방을 읽어 unreadCount가 줄면 셸의 채팅 탭 배지도 바로 줄어든다.
    // 첫 목록을 받기 전의 빈 배열은 보고하지 않는다 — '아직 모른다'를 '0건'으로
    // 올리면 탭을 오갈 때마다 배지가 사라졌다 되살아난다 (UserManagement와 같은 가드)
    const hasLoadedRoomsRef = useRef(false);
    useEffect(() => {
        if (!hasLoadedRoomsRef.current) return;
        onUnreadChange?.(rooms.reduce((sum, room) => sum + (room.unreadCount || 0), 0));
    }, [rooms, onUnreadChange]);

    // 우측 레일이나 새 메시지 토스트에서 방을 눌러 들어온 경우 그 방을 펴 준다.
    // 같은 방을 다시 눌렀을 때도 반응해야 한다 — 방 번호만 의존성에 두면 값이 같아
    // effect가 다시 돌지 않아, 목록으로 나갔다가 같은 방 알림을 누르면 목록에 머물렀다.
    // 그래서 셸이 누를 때마다 올려 주는 nonce를 함께 본다.
    useEffect(() => {
        if (initialRoomId != null) setSelectedRoom(initialRoomId);
    }, [initialRoomId, initialRoomNonce]);
    const [messages, setMessages] = useState<ChatMessage[]>([]);
    /** 지금 화면이 들고 있는 메시지 — effect 안에서 최신값을 보기 위한 거울 */
    const messagesRef = useRef<ChatMessage[]>([]);
    useEffect(() => { messagesRef.current = messages; }, [messages]);
    const [messageInput, setMessageInput] = useState("");
    const [isLoadingRooms, setIsLoadingRooms] = useState(false);
    const [isLoadingMessages, setIsLoadingMessages] = useState(false);
    const [showCreateModal, setShowCreateModal] = useState(false);
    const [newRoomName, setNewRoomName] = useState("");
    const [newRoomDescription, setNewRoomDescription] = useState("");
    /** 새 방에 함께 넣을 사람들 (나는 항상 들어가므로 목록에 없다) */
    const [newRoomParticipantIds, setNewRoomParticipantIds] = useState<string[]>([]);
    const [isCreatingRoom, setIsCreatingRoom] = useState(false);
    /** 이미 있는 방에 사람 부르기 */
    const [showInviteModal, setShowInviteModal] = useState(false);
    const [inviteIds, setInviteIds] = useState<string[]>([]);
    const [isInviting, setIsInviting] = useState(false);
    const [isConnected, setIsConnected] = useState(false);
    /**
     * 연결 '세대' 번호 — 소켓이 붙을 때마다 1씩 오른다.
     *
     * 구독 effect를 불리언 isConnected에 매달면, 끊겼다 다시 붙었을 때 값이 true 그대로라
     * effect가 다시 돌지 않아 방 구독이 영영 안 붙는다(= 새 메시지가 안 온다).
     * 세대 번호는 붙을 때마다 반드시 달라지므로 매 연결마다 확실히 다시 구독한다. [[chatReconnect]]
     */
    const [connectionEpoch, setConnectionEpoch] = useState(0);
    /** 인증이 연달아 거절돼 소켓이 재연결을 포기했다 — "연결 중..."이 아니라 재로그인 안내가 나가야 한다 */
    const [authExhausted, setAuthExhausted] = useState(false);
    /** 끊긴 시각 — 오래(30초+) 끊겨 있으면 새로고침을 안내한다. 붙어 있으면 null. */
    const [disconnectedAt, setDisconnectedAt] = useState<number | null>(null);
    const [connectionIsStale, setConnectionIsStale] = useState(false);
    const [showDrawer, setShowDrawer] = useState(false);
    const [participants, setParticipants] = useState<ChatParticipant[]>([]);
    const [isLoadingParticipants, setIsLoadingParticipants] = useState(false);
    /** 지금 방의 참가자를 한 번이라도 받아왔는지 — '아직 모른다'와 '읽음 0명'을 가르는 값 */
    const [participantsReady, setParticipantsReady] = useState(false);

    // 메시지 발신자 아바타 표시용 — 참여자의 profileImageUrl을 미리 조회해둔다
    const participantAvatarMap = useMemo(() => {
        const map = new Map<string, string | undefined>();
        participants.forEach((p) => map.set(p.userId, p.profileImageUrl));
        return map;
    }, [participants]);

    /**
     * 메시지 옆에 붙는 '아직 안 읽은 사람 수' (카카오톡과 같은 규칙).
     *
     * 참가자마다 어디까지 읽었는지(lastReadMessageId)를 들고 있으므로, 그 값이 이 메시지보다
     * 앞이면 아직 안 읽은 것이다. 보낸 사람 자신은 언제나 읽은 것으로 친다 —
     * 서버는 전송 시 읽음 행만 남기고 참가자 포인터는 옮기지 않는다.
     * 0이면 모두 읽었다는 뜻이라 숫자를 지운다.
     */
    const countUnreadReaders = useCallback((message: ChatMessage): number | null => {
        // 참가자를 아직 못 받아온 상태('모른다')와 '정말 다 읽음'(0)을 구분한다.
        // 구분하지 않으면 탭 재진입 직후 participants가 빈 배열로 시작해 잠깐 모두 읽은 것처럼 보인다.
        if (!participantsReady) return null;
        return participants.filter(p =>
            p.userId !== String(message.senderId) && (p.lastReadMessageId ?? 0) < message.id
        ).length;
    }, [participants, participantsReady]);
    const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
    const [isDeletingRoom, setIsDeletingRoom] = useState(false);
    const [replyTo, setReplyTo] = useState<ChatMessage | null>(null);
    const [isUploadingFile, setIsUploadingFile] = useState(false);
    const [isUpdatingNotice, setIsUpdatingNotice] = useState(false);
    /** 헤더 아래로 펼치는 보조 패널 — 검색 / 파일함 (동시에 하나만) */
    const [sidePanel, setSidePanel] = useState<'search' | 'files' | null>(null);
    const [searchKeyword, setSearchKeyword] = useState("");
    /** null = 아직 검색 안 함 (빈 배열은 '결과 없음') */
    const [searchResults, setSearchResults] = useState<ChatMessage[] | null>(null);
    const [isSearching, setIsSearching] = useState(false);
    /** 검색 패널의 "날짜로 이동" — 고른 날짜, 조회 중 여부 */
    const [jumpToDate, setJumpToDate] = useState<string>("");
    const [isJumpingToDate, setIsJumpingToDate] = useState(false);
    /** 검색 결과를 눌러 이동한 메시지 — 잠깐 배경을 강조했다가 지운다 */
    const [highlightedMessageId, setHighlightedMessageId] = useState<number | null>(null);
    /**
     * 검색 결과를 눌러 오래된 구간으로 점프한 상태 — 이 상태에선 messages가 최신 대화의
     * 꼬리가 아니라 그 메시지 주변 구간이므로, 웹소켓으로 오는 새 메시지를 이어붙이면
     * 안 되고(사이 구간이 비어 대화가 끊겨 보인다) "최신으로 돌아가기"로만 벗어난다.
     */
    const [isJumpedToOlder, setIsJumpedToOlder] = useState(false);
    // 웹소켓 구독 콜백(아래)이 매번 재구독되지 않도록 최신 값을 ref로도 들고 있는다
    const isJumpedToOlderRef = useRef(false);
    useEffect(() => { isJumpedToOlderRef.current = isJumpedToOlder; }, [isJumpedToOlder]);
    /** @를 입력하면 뜨는 참가자 추천 — null이면 닫힘 */
    const [mentionQuery, setMentionQuery] = useState<string | null>(null);
    /** 이 방에서 부를 수 있는 팀(방에 사람이 있는 팀만)과 어르신 — 방이 바뀔 때 받는다 */
    const [mentionTargets, setMentionTargets] = useState<MentionTargets | null>(null);
    // '업무로 등록' 칩 — 꺼 둔 채가 기본(그냥 호출). 보내거나 팀 호출이 사라지면 꺼진다
    const [asTask, setAsTask] = useState(false);
    const [taskDue, setTaskDue] = useState<string | null>(null);
    const [makeTaskTarget, setMakeTaskTarget] = useState<ChatMessage | null>(null);
    const [makingTaskId, setMakingTaskId] = useState<number | null>(null);
    /** 호출 후보에서 키보드로 고른 줄 */
    const [mentionActive, setMentionActive] = useState(0);
    /** 왼쪽 목록 전환 — 대화방 / 직원 */
    const [listTab, setListTab] = useState<'rooms' | 'people'>('rooms');
    // 방 목록 검색어 — 방 이름·참여자 이름으로 거른다
    const [roomSearch, setRoomSearch] = useState('');
    const [isOpeningDirect, setIsOpeningDirect] = useState(false);
    // 기관 인원 명단과 접속 상태는 플로팅 채팅과 스토어를 함께 쓴다 (둘 다 떠 있을 수 있다)
    const orgMembers = useOrgPresenceStore(s => s.members);
    const onlineUserIds = useOrgPresenceStore(s => s.onlineUserIds);
    const loadOrgPresence = useOrgPresenceStore(s => s.load);
    const setPresence = useOrgPresenceStore(s => s.setPresence);
    /** 공지가 길면 두 줄만 보여주고 필요할 때 펼친다 */
    const [isNoticeExpanded, setIsNoticeExpanded] = useState(false);
    const fileInputRef = useRef<HTMLInputElement>(null);
    /** 파일을 대화 영역 위로 끌어왔을 때만 안내를 띄운다 */
    const [isDraggingFile, setIsDraggingFile] = useState(false);
    /** 자식 위를 지날 때마다 dragleave가 튀어서, 진입 횟수를 세어 상쇄한다 */
    const dragDepthRef = useRef(0);
    /** 채팅에서 받은 문서를 앱 안에서 바로 여는 뷰어 (이미지는 자체 확대 보기로 처리) */
    const [viewerFile, setViewerFile] = useState<{ fileUrl: string; fileName: string } | null>(null);
    /** 사진 크게 보기 — 묶음에서 열면 그 묶음 전체가 들어와 좌우로 넘길 수 있다 (한 장이면 길이 1) */
    const [imagePreview, setImagePreview] = useState<{ items: ChatLightboxItem[]; index: number } | null>(null);
    const [contextMenuMessageId, setContextMenuMessageId] = useState<number | null>(null);
    /** 지금 열려 있는 메뉴가 붙는 말풍선(anchor)과 메뉴 자신 — 옆/아래 위치 계산에 쓴다 [[useMessageMenuPosition]] */
    const contextMenuAnchorRef = useRef<HTMLDivElement | null>(null);
    const contextMenuElRef = useRef<HTMLDivElement | null>(null);
    /** 삭제를 누른 메시지 — 같은 메뉴 안에서 한 번 더 확인받는다 */
    const [pendingDeleteMessageId, setPendingDeleteMessageId] = useState<number | null>(null);
    /** 지금 고치고 있는 메시지 — null이면 평소의 새 메시지 입력 상태 */
    const [editingMessage, setEditingMessage] = useState<ChatMessage | null>(null);
    const [isSavingEdit, setIsSavingEdit] = useState(false);
    /** 메시지 우클릭 → 일정 등록 — 이 메시지의 내용을 제목 초기값으로 다이얼로그를 연다 */
    const [scheduleSourceMessage, setScheduleSourceMessage] = useState<ChatMessage | null>(null);

    /** 헤더 우측 더보기(⋯) 메뉴 — 앱의 채팅방 ⋮ 메뉴와 같은 자리다 */
    const [showRoomMenu, setShowRoomMenu] = useState(false);
    /** 채팅방 나가기 확인 */
    const [showLeaveConfirm, setShowLeaveConfirm] = useState(false);
    /** 나가기·삭제 확인창이 가리키는 방 — 목록 메뉴에서 열어도 확인 전에 그 방을 열지 않는다 */
    const [confirmRoomId, setConfirmRoomId] = useState<number | null>(null);
    /** 이름 바꾸기 창 — 대상 방과 입력값. 저장 중에는 닫히지 않게 막는다 */
    const [renameTarget, setRenameTarget] = useState<ChatRoom | null>(null);
    const [renameValue, setRenameValue] = useState("");
    const [isRenaming, setIsRenaming] = useState(false);
    /* 목록에서 방 자체를 눌러 나가기까지 갈 수 있어야 한다.
       앱은 목록 길게 누르기·방 ⋯·정보 화면 세 곳에서 나갈 수 있는데 웹은 방 머리의 ⋯ 하나뿐이라,
       "컴퓨터로는 나가기가 안 된다"는 이야기가 나왔다. 목록에도 같은 입구를 둔다. */
    const [roomMenuId, setRoomMenuId] = useState<number | null>(null);
    const [isLeavingRoom, setIsLeavingRoom] = useState(false);
    /** 고정/해제를 보내는 중인 방 — 결과가 오기 전에 또 누르면 요청 순서가 엇갈려 반대로 끝날 수 있다 */
    const [pinPendingRoomIds, setPinPendingRoomIds] = useState<number[]>([]);
    /**
     * 고정을 바꿀 때마다 올린다. 목록 갱신은 요청을 보낼 때 이 값을 기억했다가, 응답이 왔을 때
     * 달라져 있으면(그사이 고정을 바꿨으면) 고정 여부만은 화면 값을 지킨다 [[chatRoomPin]]
     */
    const pinChangeSeqRef = useRef(0);

    /**
     * 목록 방 메뉴가 닫히면 누른 메뉴 버튼이 사라져 키보드 포커스가 문서 맨 처음으로 튄다 —
     * 그 방의 ⋯ 버튼으로 돌려준다. 고정으로 방이 자리를 옮겨도 방 id로 찾으므로 따라간다.
     */
    const focusRoomMenuButton = useCallback((roomId: number) => {
        requestAnimationFrame(() => {
            document
                .querySelector<HTMLButtonElement>(`[data-chat-room-row="${roomId}"] .carev-chat-roomrow-actions button`)
                ?.focus();
        });
    }, []);

    // 목록의 방 메뉴도 Escape로 닫는다 (헤더 더보기 메뉴와 같은 이유로 document에 건다)
    useEffect(() => {
        if (roomMenuId === null) return;
        const onKeyDown = (event: KeyboardEvent) => {
            if (event.key !== 'Escape') return;
            setRoomMenuId(null);
            focusRoomMenuButton(roomMenuId);
        };
        document.addEventListener('keydown', onKeyDown);
        return () => document.removeEventListener('keydown', onKeyDown);
    }, [roomMenuId, focusRoomMenuButton]);

    // 열린 메시지 메뉴는 Escape로 닫는다.
    // 메뉴 요소에 onKeyDown을 붙이면 안 된다 — 메뉴를 연 직후 포커스는 그것을 연 버튼에 남아 있어
    // (키보드 사용자의 정상 경로) 메뉴로 이벤트가 오지 않는다.
    useEffect(() => {
        if (contextMenuMessageId === null) return;
        const onKeyDown = (event: KeyboardEvent) => {
            if (event.key === 'Escape') setContextMenuMessageId(null);
        };
        document.addEventListener('keydown', onKeyDown);
        return () => document.removeEventListener('keydown', onKeyDown);
    }, [contextMenuMessageId]);

    // 메뉴가 닫히면 삭제 확인도 푼다 — 안 그러면 다음에 연 메뉴가 확인 상태로 시작한다
    useEffect(() => {
        if (contextMenuMessageId === null) setPendingDeleteMessageId(null);
    }, [contextMenuMessageId]);

    // 헤더 더보기 메뉴도 Escape와 바깥 클릭으로 닫는다 (메시지 메뉴와 같은 이유로 document에 건다)
    useEffect(() => {
        if (!showRoomMenu) return;
        const onKeyDown = (event: KeyboardEvent) => {
            if (event.key === 'Escape') setShowRoomMenu(false);
        };
        document.addEventListener('keydown', onKeyDown);
        return () => document.removeEventListener('keydown', onKeyDown);
    }, [showRoomMenu]);

    // 채팅방 정보 서랍 — 열리면 서랍으로 포커스를 옮기고, Escape로 닫는다.
    // (사진 확대·문서 뷰어·초대 창이 위에 떠 있을 땐 그쪽 Escape가 먼저이므로 건드리지 않는다)
    const drawerRef = useRef<HTMLDivElement>(null);
    useEffect(() => {
        if (!showDrawer || imagePreview || viewerFile) return;
        drawerRef.current?.focus();
        const onKeyDown = (event: KeyboardEvent) => {
            if (event.key !== 'Escape' || event.defaultPrevented) return;
            if (document.querySelector('[role="dialog"]:not([data-chat-info-drawer])')) return;
            setShowDrawer(false);
        };
        document.addEventListener('keydown', onKeyDown);
        return () => document.removeEventListener('keydown', onKeyDown);
    }, [showDrawer, imagePreview, viewerFile]);

    // 방을 옮기면 열려 있던 메뉴는 닫는다
    useEffect(() => { setShowRoomMenu(false); }, [selectedRoom]);
    // 방을 옮기면 수정 중이던 상태는 의미가 없다 — 남겨두면 다른 방 메시지를 고치게 된다.
    // 수정 중이 아니었다면 입력창은 손대지 않는다 (쓰던 새 메시지 초안이 사라지면 안 된다)
    const editingMessageRef = useRef<ChatMessage | null>(null);
    useEffect(() => { editingMessageRef.current = editingMessage; }, [editingMessage]);
    useEffect(() => {
        if (!editingMessageRef.current) return;
        setEditingMessage(null);
        setMessageInput("");
    }, [selectedRoom]);

    // 방에 묶인 나머지 상태(답장 대기, 검색·파일함, 패널 …)도 함께 비운다 [[chatRoomSwitch]].
    // 남기면 B방 메시지에 A방 replyToId가 실리고, A방 검색 결과를 눌러 B방 id로 조회하게 된다.
    const selectedRoomRef = useRef<number | null>(selectedRoom);
    useEffect(() => {
        selectedRoomRef.current = selectedRoom;
        const fresh = createRoomBoundState<ChatMessage>();
        setReplyTo(fresh.replyTo);
        setSidePanel(fresh.sidePanel);
        setSearchKeyword(fresh.searchKeyword);
        setSearchResults(fresh.searchResults);
        setIsSearching(false);
        setJumpToDate(fresh.jumpToDate);
        setHighlightedMessageId(fresh.highlightedMessageId);
        setIsJumpedToOlder(fresh.isJumpedToOlder);
        setMentionQuery(fresh.mentionQuery);
        setIsNoticeExpanded(fresh.isNoticeExpanded);
        setContextMenuMessageId(fresh.contextMenuMessageId);
        setPendingDeleteMessageId(fresh.pendingDeleteMessageId);
    }, [selectedRoom]);

    const messagesEndRef = useRef<HTMLDivElement>(null);
    /** 메시지 스크롤 영역 — 지금 맨 아래 근처를 보고 있는지 판단하는 데 쓴다 */
    const messagesContainerRef = useRef<HTMLDivElement>(null);
    /** 남이 보낸 메시지가 왔는데 내가 위쪽을 보고 있을 때 띄우는 배지 */
    const [showNewMessageBadge, setShowNewMessageBadge] = useState(false);
    /** 위로 올릴 때 "지금 며칠 대화인지" 알려주는 떠 있는 배지 [[ChatScrollDateBadge]] */
    const { dateBadgeLabel, updateDateBadge } = useChatScrollDateBadge(messagesContainerRef);
    /**
     * 위로 올려 옛 대화를 이어 붙이는 일은 플로팅 채팅과 공유하는 훅이 맡는다
     * (id 기준 around 조회 + 화면 튐 보정). [[useOlderChatMessages]]
     */
    const { isLoadingOlder, hasMoreOlder, resetWindow: resetOlderWindow, scrollAreaProps: olderScrollProps } =
        useOlderChatMessages<ChatMessage>({
            roomId: selectedRoom,
            messages,
            containerRef: messagesContainerRef,
            onPrepend: (older) => setMessages(prev => prependUniqueMessages(prev, older)),
            onError: () => onNotification("이전 대화를 불러오지 못했습니다. 잠시 후 다시 시도해주세요", "error"),
        });
    const stompClientRef = useRef<Client | null>(null);
    const subscriptionRef = useRef<{ unsubscribe: () => void } | null>(null);
    const longPressTimerRef2 = useRef<NodeJS.Timeout | null>(null);

    const [companyId] = useState(() => typeof window !== "undefined" ? localStorage.getItem("companyId") : null);
    // 채팅에서 나를 가리키는 값. 관리자 계정은 접두사가 붙는다 — localStorage의 원시 userId와 다르다
    const [userId] = useState(() => getMyChatUserId());
    const [userName] = useState(() => typeof window !== "undefined" ? localStorage.getItem("userName") : null);

    // 지금 열려 있는 메뉴가 내 메시지 것인지 — 옆 배치 방향(내 메시지=왼쪽, 상대=오른쪽) 판단에 쓴다
    const contextMenuIsMyMessage = contextMenuMessageId !== null
        ? messages.find(m => m.id === contextMenuMessageId)?.senderId === userId
        : false;
    const contextMenuStyle = useMessageMenuPosition({
        isOpen: contextMenuMessageId !== null,
        anchorRef: contextMenuAnchorRef,
        menuRef: contextMenuElRef,
        containerRef: messagesContainerRef,
        isMyMessage: contextMenuIsMyMessage,
        recalcKey: pendingDeleteMessageId,
    });

    const scrollToBottom = () => {
        messagesEndRef.current?.scrollIntoView({ behavior: scrollBehavior() });
        setShowNewMessageBadge(false);
        setIsAwayFromBottom(false);
    };

    /** 지금 스크롤이 맨 아래에서 120px 이내인지 — 이 안쪽일 때만 새 메시지를 따라 내려간다 */
    const isNearBottom = () => {
        const el = messagesContainerRef.current;
        if (!el) return true;
        return el.scrollHeight - el.scrollTop - el.clientHeight < 120;
    };

    /** 지금 맨 아래를 보고 있는지 — '맨 아래로' 버튼을 띄울지 판단한다(한 화면의 절반쯤 올리면 뜬다) */
    const [isAwayFromBottom, setIsAwayFromBottom] = useState(false);

    /** 끝까지 내리면 새 메시지 배지를 치운다 (맨 위에서 옛 대화를 잇는 것은 훅이 맡는다) */
    const handleMessagesScroll = () => {
        if (showNewMessageBadge && isNearBottom()) setShowNewMessageBadge(false);
        const el = messagesContainerRef.current;
        if (el) {
            const away = el.scrollHeight - el.scrollTop - el.clientHeight > Math.max(240, el.clientHeight * 0.5);
            setIsAwayFromBottom(prev => (prev === away ? prev : away));
        }
        updateDateBadge();
    };

    // 읽음 처리 API 호출 (lastMsgId는 반드시 인자로 전달)
    const markAsRead = useCallback(async (roomId: number, lastMsgId: number) => {
        if (!userId || !userName) return;

        try {
            await markChatAsRead(roomId, lastMsgId);

            // 로컬 unreadCount 즉시 0으로 갱신
            setRooms(prev => sortRoomsPinnedFirst(prev.map(room =>
                room.id === roomId ? { ...room, unreadCount: 0 } : room
            )));
            // 내 읽음 위치도 함께 옮긴다 — 안 그러면 남이 보낸 메시지 옆 숫자에
            // 내가 계속 '안 읽은 사람'으로 남는다 (서버는 내 읽음 이벤트를 나에게 되돌려주지 않는다)
            setParticipants(prev => prev.map(p =>
                p.userId === String(userId)
                    ? { ...p, lastReadMessageId: Math.max(p.lastReadMessageId ?? 0, lastMsgId) }
                    : p
            ));
        } catch (error) {
            console.error("Error marking messages as read:", error);
        }
    }, [userId, userName]);

    const fetchRooms = useCallback(async () => {
        if (!companyId || !userId) return;

        setIsLoadingRooms(true);
        const pinSeqAtRequest = pinChangeSeqRef.current;
        try {
            const data = await fetchChatRooms();
            const roomList: ChatRoom[] = Array.isArray(data) ? data : (data.rooms || data.content || data.data || []);
            hasLoadedRoomsRef.current = true; // setRooms로 인한 재렌더에서 배지 보고가 열리도록 먼저 세운다
            if (pinChangeSeqRef.current !== pinSeqAtRequest) {
                // 목록을 묻는 사이 고정을 바꿨다 — 이 응답의 고정 값은 바꾸기 전 것일 수 있어 화면 값을 지킨다
                setRooms(prev => keepLocalPins(roomList, prev));
            } else {
                // 서버가 이미 고정 먼저 순서로 주지만, 고정을 모르는 서버(배포 전)에서도 규칙은 같게 둔다
                setRooms(sortRoomsPinnedFirst(roomList));
            }
        } catch (error) {
            console.error("Error fetching rooms:", error);
            onNotification("채팅방 목록을 불러오지 못했습니다. 네트워크 연결을 확인해주세요", "error");
        } finally {
            setIsLoadingRooms(false);
        }
    }, [companyId, userId, onNotification]);

    // 메시지 로드 후 마지막 메시지 ID 반환 — 항상 '최신 대화'를 불러오는 경로이므로
    // 검색으로 오래된 구간에 점프해 있던 상태(isJumpedToOlder)도 여기서 함께 벗어난다
    const fetchMessages = useCallback(async (roomId: number): Promise<number | null> => {
        setIsLoadingMessages(true);
        resetOlderWindow();
        try {
            const data = await fetchChatMessages(roomId, 0, CHAT_PAGE_SIZE);
            const msgList = Array.isArray(data) ? data : (data.messages || data.content || data.data || []);
            // 백엔드가 createdAt DESC(최신순)로 반환하므로 뒤집어서 오래된 메시지가 위로
            const sorted = [...msgList].reverse();
            setMessages(sorted);
            // 요청한 만큼 꽉 찼으면 더 있다고 본다 (서버의 hasMore와 같은 관례)
            resetOlderWindow(data?.hasMore !== undefined ? Boolean(data.hasMore) : null);
            setIsJumpedToOlder(false);
            setTimeout(scrollToBottom, 100);
            // DESC 기준 첫 번째(= 가장 최신) 메시지의 ID 반환
            return msgList.length > 0 ? msgList[0].id : null;
        } catch (error) {
            console.error("Error fetching messages:", error);
            onNotification("메시지를 불러오지 못했습니다. 채팅방을 다시 선택해주세요", "error");
            return null;
        } finally {
            setIsLoadingMessages(false);
        }
    }, [onNotification]);

    const { send, ack, retry, discard } = useReliableChatSend<ChatMessage>({
        label: "ChatManagement",
        clientRef: stompClientRef,
        isConnected,
        userId,
        userName,
        setMessages,
        makePending: (seed) => ({
            id: seed.id,
            chatRoomId: seed.roomId,
            senderId: seed.senderId,
            senderName: seed.senderName,
            type: "TEXT",
            content: seed.content,
            createdAt: seed.createdAt,
            isDeleted: false,
            readCount: 1,
            clientMessageId: seed.clientMessageId,
            sendingStatus: "sending",
            replyToId: seed.replyToId || undefined,
        }),
        onSent: () => fetchRooms(),
        onFailed: () => onNotification("메시지 전송에 실패했습니다. 말풍선의 '다시 보내기'를 눌러주세요", "error"),
    });

    // WebSocket 연결
    useEffect(() => {
        if (!userId) return;

        // 토큰 재읽기·401 갱신·하트비트는 chatSocket.ts가 한다 — 네 화면이 같은 규칙으로 붙는다
        const client = createChatClient({
            label: "ChatManagement",
            onConnect: (client) => {
                // 연결 상태는 isConnected로 화면에 이미 드러나므로 콘솔 로그는 남기지 않는다
                setIsConnected(true);
                setAuthExhausted(false);
                setDisconnectedAt(null);
                // 붙을 때마다 반드시 값이 달라져야 구독 effect가 다시 돈다 (재연결 포함)
                setConnectionEpoch(n => n + 1);

                // 접속 상태 — 내가 붙었음을 알리고, 다른 사람의 상태 변화를 받는다.
                // (연결이 끊기면 서버가 알아서 오프라인 처리하므로 나갈 때 보낼 것은 없다)
                if (userId && companyId) {
                    client.publish({
                        destination: "/app/presence/join",
                        body: JSON.stringify({ userId, companyId }),
                    });
                    client.subscribe(`/topic/presence/${companyId}`, (frame: IMessage) => {
                        try {
                            const { userId: changedId, online } = JSON.parse(frame.body) as { userId: string; online: boolean };
                            setPresence(changedId, online);
                        } catch (error) {
                            console.error("[Presence] 상태 수신 처리 실패:", error);
                        }
                    });
                }
            },
            onDisconnect: () => {
                setIsConnected(false);
                setDisconnectedAt((prev) => prev ?? Date.now());
            },
            onAuthExhausted: () => {
                // 401이 계속돼 chatSocket.ts가 재연결을 완전히 멈췄다 — 세션이 끝난 것이다.
                // 다음 REST 호출이 곧 로그아웃시키지만, 그 전에도 사용자가 이유를 알아야 한다.
                setAuthExhausted(true);
            },
        });

        client.activate();
        stompClientRef.current = client;

        return () => {
            if (subscriptionRef.current) {
                subscriptionRef.current.unsubscribe();
                subscriptionRef.current = null;
            }
            client.deactivate();
            stompClientRef.current = null;
        };
    }, [userId, companyId, setPresence]);

    // 끊긴 지 30초가 넘으면 "연결 중..."을 새로고침 안내로 바꾼다 — 짧은 끊김까지 소란 떨지 않는다
    useEffect(() => {
        if (disconnectedAt === null) {
            setConnectionIsStale(false);
            return;
        }
        const check = () => setConnectionIsStale(isConnectionStale(disconnectedAt, Date.now()));
        check();
        const timer = setInterval(check, 5_000);
        return () => clearInterval(timer);
    }, [disconnectedAt]);

    // 방 선택 시 메시지 로드 → 읽음 처리
    /**
     * 방을 처음 열 때 한 번만 통째로 받아온다.
     *
     * 전에는 이 effect가 fetchMessages·markAsRead를 의존성으로 두고 있었다. fetchMessages는
     * 부모가 내려준 onNotification에 묶여 있는데, 부모(관리자 화면)가 그 함수를 매 렌더마다
     * 새로 만들어 넘기고 있었다 — 그래서 부모가 다시 그려질 때마다(새 메시지로 안읽음 수가
     * 바뀌는 것만으로도) 방을 통째로 다시 받아 스크롤이 맨 아래로 튀었다.
     * 2026-09-17 "옛 글을 읽는데 자꾸 최신으로 돌아간다" 제보의 원인. 이제 방이 바뀔 때만 돈다.
     */
    const fetchMessagesRef = useRef(fetchMessages);
    fetchMessagesRef.current = fetchMessages;
    const markAsReadRef = useRef(markAsRead);
    markAsReadRef.current = markAsRead;
    useEffect(() => {
        if (!selectedRoom) return;
        (async () => {
            const lastMsgId = await fetchMessagesRef.current(selectedRoom);
            if (lastMsgId) {
                markAsReadRef.current(selectedRoom, lastMsgId);
            }
        })();
    }, [selectedRoom]);

    /**
     * 끊겼다 다시 붙은 순간, 끊겨 있던 사이에 온 메시지를 메운다.
     * 아래 구독 effect가 구독을 새로 붙이지만 그것은 '앞으로 올 것'만 받는다 —
     * 끊겨 있던 동안 지나간 메시지는 이렇게 따로 받아와야 한다.
     *
     * 첫 연결(1세대)은 위 '방 선택' 경로가 이미 불러왔으므로 건너뛴다.
     */
    useEffect(() => {
        if (connectionEpoch < 2 || !selectedRoom) return;
        let cancelled = false;
        (async () => {
            try {
                const data = await fetchChatMessages(selectedRoom, 0, CHAT_PAGE_SIZE);
                if (cancelled) return;
                const latest = readAscendingMessages<ChatMessage>(data);
                if (latest.length === 0) return;

                // 옛 대화 구간에 점프해 있는 동안은 목록을 건드리지 않는다 — 그 사이 구간이
                // 빠진 채 이어져 보인다. 실시간 수신과 같은 규칙으로 배지로만 알린다.
                if (isJumpedToOlderRef.current) {
                    if (hasMissedMessages(messagesRef.current, latest)) setShowNewMessageBadge(true);
                    return;
                }

                // 붙이기 전에 스크롤 위치를 먼저 봐둔다 (붙인 뒤엔 높이가 이미 늘어나 있다)
                const wasNearBottom = isNearBottom();
                const missed = hasMissedMessages(messagesRef.current, latest);
                setMessages(prev => mergeMissedMessages(prev, latest));
                if (missed) {
                    markAsReadRef.current(selectedRoom, latest[latest.length - 1].id);
                    // 맨 아래를 보고 있었으면 따라 내려가고, 위쪽을 읽던 중이면 배지로만 알린다
                    if (wasNearBottom) setTimeout(scrollToBottom, 100);
                    else setShowNewMessageBadge(true);
                }
            } catch (error) {
                console.error("[Chat WebSocket] 재연결 후 놓친 메시지 보충 실패:", error);
            }
        })();
        return () => { cancelled = true; };
        // markAsRead는 ref로 부른다 — 의존성에 두면 위와 같은 재실행 사고가 또 난다
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [connectionEpoch, selectedRoom]);

    // 기관 인원 목록 + 지금 접속 중인 사람 (첫 화면용 — 이후 변화는 WebSocket으로 받는다).
    // 이미 받았거나 받는 중이면 load()가 알아서 넘긴다
    useEffect(() => {
        if (!companyId) return;
        loadOrgPresence(companyId);
    }, [companyId, loadOrgPresence]);

    // 방 선택 시 / 소켓이 새로 붙을 때 WebSocket 구독 변경.
    // connectionEpoch에 매다는 것이 핵심이다 — isConnected(불리언)에 매달면 끊겼다 다시
    // 붙어도 값이 true 그대로라 이 effect가 안 돌고, 방 구독이 영영 안 붙는다. [[chatReconnect]]
    useEffect(() => {
        if (!selectedRoom || !stompClientRef.current || connectionEpoch === 0) return;

        // 이전 구독 해제
        if (subscriptionRef.current) {
            subscriptionRef.current.unsubscribe();
            subscriptionRef.current = null;
        }

        // 새 방 구독
        const subscription = stompClientRef.current.subscribe(
            `/topic/chat/${selectedRoom}`,
            (stompMessage: IMessage) => {
                try {
                    const wsMessage: WebSocketMessage = JSON.parse(stompMessage.body);

                    // 누가 메시지를 지우면 그 자리를 '삭제된 메시지입니다'로 갈아끼운다
                    if (wsMessage.type === "DELETE" && wsMessage.message) {
                        const deleted = wsMessage.message;
                        setMessages(prev => prev.map(m => (m.id === deleted.id ? deleted : m)));
                        return;
                    }

                    // 누가 메시지를 고치면 그 자리만 새 내용으로 갈아끼운다.
                    // 삭제와 같은 방식 — 서버가 바뀐 메시지 전체를 실어 보내므로 id로 교체하면 끝난다.
                    if (wsMessage.type === "EDIT" && wsMessage.message) {
                        const edited = wsMessage.message;
                        setMessages(prev => prev.map(m => (m.id === edited.id ? edited : m)));
                        return;
                    }

                    // 팀 업무의 담당·완료가 바뀌면 그 메시지만 통째로 갈아끼운다 (서버가 바뀐 메시지 전체를 싣는다)
                    if (wsMessage.type === "TASK_UPDATED" && wsMessage.message) {
                        const updated = wsMessage.message;
                        setMessages(prev => applyTaskUpdate(prev, updated));
                        return;
                    }

                    if (wsMessage.type === "MESSAGE" && wsMessage.message) {
                        // 메시지가 목록에 붙기 전, 지금 스크롤 위치를 먼저 봐둔다
                        // (붙인 뒤에 재면 스크롤 높이가 이미 늘어나 있어 판단이 어긋난다)
                        const isMine = wsMessage.message.senderId === userId;
                        const wasNearBottom = isNearBottom();

                        // 남이 보낸 메시지는, 내가 옛 구간에 점프해 있는 동안은 이어붙이지 않는다
                        // (붙이면 그 사이 구간이 빠진 채 이어져 보인다) — 배지로만 알리고 끝낸다.
                        if (!isMine && isJumpedToOlderRef.current) {
                            setShowNewMessageBadge(true);
                            markAsRead(wsMessage.roomId, wsMessage.message.id);
                            return;
                        }

                        // 내가 보낸 메시지는 절대 놓치지 않는다. sendMessage/sendFileMessage가
                        // 보내기 전에 미리 최신으로 돌아가 두지만, 경합으로 그 복귀가 아직
                        // 끝나지 않은 채 이 메시지가 먼저 도착했을 수 있다 — 그때는 옛 구간
                        // 위에 내 메시지만 덜렁 붙이는 대신, 최신 목록을 통째로 다시 받아
                        // (이미 서버에 저장돼 있으니 그 안에 포함돼 있다) 자연스럽게 잇는다.
                        // 내가 보낸 것의 에코면 재전송 시계를 멈춘다
                        if (isMine) ack(wsMessage.message.clientMessageId);

                        if (isMine && isJumpedToOlderRef.current) {
                            markAsRead(wsMessage.roomId, wsMessage.message.id);
                            fetchMessages(wsMessage.roomId);
                        } else {
                            // 내 '전송 중' 말풍선이면 그 자리를 바꾸고, 이미 있으면 그대로, 아니면 뒤에 붙인다
                            setMessages(prev => applyIncoming(prev, wsMessage.message!));

                            // 내가 보낸 메시지는 항상 따라 내려간다. 남이 보낸 메시지는 내가 이미
                            // 맨 아래 근처를 보고 있을 때만 따라 내려가고, 아니면 배지로만 알린다
                            // (위쪽 대화를 읽던 중에 화면이 갑자기 끝으로 튀는 것을 막는다)
                            if (isMine || wasNearBottom) {
                                setTimeout(scrollToBottom, 100);
                            } else {
                                setShowNewMessageBadge(true);
                            }

                            // 현재 보고 있는 방이면 바로 읽음 처리
                            markAsRead(wsMessage.roomId, wsMessage.message.id);
                        }

                        // 방 목록의 마지막 메시지도 업데이트 — 소켓 값에는 고정 여부가 없어 목록 것을 지킨다
                        setRooms(prevRooms => sortRoomsPinnedFirst(prevRooms.map(room => {
                            if (room.id === wsMessage.roomId && wsMessage.message) {
                                return mergeRoomKeepingPin(room, {
                                    lastMessage: {
                                        content: wsMessage.message.content,
                                        senderName: wsMessage.message.senderName,
                                        createdAt: wsMessage.message.createdAt,
                                        // 이게 없으면 사진을 받는 순간 목록만 파일 이름으로 되돌아간다
                                        displayContent: wsMessage.message.displayContent,
                                        type: wsMessage.message.type,
                                        mediaType: wsMessage.message.mediaType,
                                        mimeType: wsMessage.message.mimeType,
                                        fileName: wsMessage.message.fileName,
                                    },
                                    lastMessageAt: wsMessage.message.createdAt,
                                });
                            }
                            return room;
                        })));
                    }
                } catch (e) {
                    console.error("[Chat WebSocket] 메시지 파싱 오류:", e);
                }
            }
        );

        // 읽음 이벤트 구독
        const readSubscription = stompClientRef.current.subscribe(
            `/topic/chat/${selectedRoom}/read`,
            (stompMessage: IMessage) => {
                try {
                    const wsMessage = JSON.parse(stompMessage.body);
                    if (wsMessage.type === "READ" && wsMessage.senderId !== userId) {
                        // 그 사람이 '어디까지 읽었는지'만 옮긴다.
                        // 메시지마다 readCount를 올리는 방식은 같은 사람이 두 번 읽을 때
                        // 이전 메시지가 또 올라가 참가자 수를 넘어버린다.
                        setParticipants(prev => prev.map(p =>
                            p.userId === String(wsMessage.senderId)
                                ? { ...p, lastReadMessageId: wsMessage.lastReadMessageId ?? p.lastReadMessageId }
                                : p
                        ));
                    }
                } catch (e) {
                    console.error("[Chat WebSocket] 읽음 이벤트 파싱 오류:", e);
                }
            }
        );

        subscriptionRef.current = subscription;

        return () => {
            subscription.unsubscribe();
            readSubscription.unsubscribe();
        };
    }, [selectedRoom, connectionEpoch, fetchMessages, markAsRead, userId, ack]);

    const QUICK_EMOJIS = ["❤️", "👍", "😂", "😮", "😢", "✅"];

    /**
     * 내 메시지 삭제. 서버는 지우지 않고 '삭제됨'으로만 바꾸므로(소프트 삭제)
     * 화면에서도 지우지 않고 그 자리에 "삭제된 메시지입니다"를 남긴다.
     */
    const handleDeleteMessage = async (messageId: number) => {
        if (!selectedRoom) return;
        setContextMenuMessageId(null);
        setPendingDeleteMessageId(null);

        // 낙관적 업데이트 — 왕복을 기다리는 동안 눌린 게 반영 안 된 것처럼 보이지 않게
        setMessages(prev => prev.map(msg => (msg.id === messageId ? { ...msg, isDeleted: true } : msg)));
        try {
            await deleteChatMessage(selectedRoom, messageId);
        } catch (error) {
            console.error('[ChatManagement] 메시지 삭제 실패:', error);
            // 되돌릴 때 목록을 통째로 되돌리면, 그 사이 도착한 새 메시지가 사라진다.
            // 건드린 한 건만 원래대로 돌린다.
            setMessages(prev => prev.map(msg => (msg.id === messageId ? { ...msg, isDeleted: false } : msg)));
            onNotification('메시지를 삭제하지 못했습니다. 잠시 후 다시 시도해주세요', 'error');
        }
    };

    /**
     * 메시지 수정 시작 — 입력창에 원래 내용을 담고 '수정 중' 상태로 바꾼다.
     * 답장과는 동시에 성립하지 않으므로(답장은 새 메시지를 만드는 일이다) 답장 상태는 접는다.
     */
    const startEditingMessage = (message: ChatMessage) => {
        setContextMenuMessageId(null);
        setPendingDeleteMessageId(null);
        setReplyTo(null);
        setEditingMessage(message);
        setMessageInput(message.content ?? "");
        setMentionQuery(null);
    };

    /** 수정 취소 — 입력창을 비우고 평소 상태로 되돌린다 */
    const cancelEditingMessage = () => {
        setEditingMessage(null);
        setMessageInput("");
        setMentionQuery(null);
    };

    /**
     * 수정 저장. 서버가 본인 여부·삭제 여부·텍스트 여부를 다시 확인하므로
     * 화면의 조건은 편의일 뿐이고, 실패하면 원래 내용으로 되돌린다.
     */
    const submitEditingMessage = async () => {
        if (!editingMessage || !selectedRoom) return;
        const next = messageInput.trim();
        // 빈 내용은 '삭제'와 다른 일이다 — 지우고 싶으면 삭제를 쓰게 한다
        if (!next) {
            onNotification("수정할 내용을 입력해주세요. 지우려면 삭제를 사용해주세요", "error");
            return;
        }
        // 그대로면 서버를 부르지 않는다 — 괜히 '수정됨' 표시만 남는다
        if (next === (editingMessage.content ?? "")) {
            cancelEditingMessage();
            return;
        }

        const targetId = editingMessage.id;
        const previous = editingMessage;
        setIsSavingEdit(true);
        // 낙관적 업데이트 — 왕복을 기다리는 동안 눌린 게 반영 안 된 것처럼 보이지 않게
        setMessages(prev => prev.map(m => (m.id === targetId ? { ...m, content: next, editedAt: new Date().toISOString() } : m)));
        cancelEditingMessage();
        try {
            const response = await editChatMessage(selectedRoom, targetId, next);
            const saved = response?.message || response;
            // 서버가 확정한 내용(editedAt 포함)으로 맞춘다
            if (saved && typeof saved === "object" && "id" in saved) {
                setMessages(prev => prev.map(m => (m.id === targetId ? saved : m)));
            }
            fetchRooms();
        } catch (error) {
            console.error("[ChatManagement] 메시지 수정 실패:", error);
            // 되돌릴 때 목록을 통째로 되돌리면 그 사이 도착한 새 메시지가 사라진다. 건드린 한 건만 돌린다.
            setMessages(prev => prev.map(m => (m.id === targetId ? { ...m, content: previous.content, editedAt: previous.editedAt ?? null } : m)));
            onNotification("메시지를 수정하지 못했습니다. 잠시 후 다시 시도해주세요", "error");
        } finally {
            setIsSavingEdit(false);
        }
    };

    const handleToggleReaction = async (messageId: number, emoji: string) => {
        if (!userId || !selectedRoom) return;
        setContextMenuMessageId(null);

        // 낙관적 업데이트
        setMessages(prev => prev.map(msg => {
            if (msg.id !== messageId) return msg;
            const reactions = [...(msg.reactions || [])];
            const existing = reactions.find(r => r.emoji === emoji);
            if (existing?.myReaction) {
                if (existing.count <= 1) return { ...msg, reactions: reactions.filter(r => r.emoji !== emoji) };
                return { ...msg, reactions: reactions.map(r => r.emoji === emoji ? { ...r, count: r.count - 1, myReaction: false } : r) };
            } else if (existing) {
                return { ...msg, reactions: reactions.map(r => r.emoji === emoji ? { ...r, count: r.count + 1, myReaction: true } : r) };
            }
            return { ...msg, reactions: [...reactions, { emoji, count: 1, userNames: [userName || ""], myReaction: true }] };
        }));

        try {
            await toggleChatReaction(selectedRoom, messageId, emoji);
        } catch (error) {
            console.error("Error toggling reaction:", error);
        }
    };

    const sendMessage = async () => {
        // 수정 중이면 새로 보내는 대신 그 메시지를 고친다
        if (editingMessage) {
            await submitEditingMessage();
            return;
        }
        if (!messageInput.trim() || !selectedRoom || !userId || !userName) return;

        // 옛 대화 구간에 점프해 있는 채로 보내면 카톡처럼 자동으로 최신 대화로 돌아간다.
        // (발행 전에 미리 돌아가 둔다 — 아래 웹소켓 핸들러도 내 메시지는 안전망으로
        // 절대 버리지 않지만, 그것만 믿으면 옛 구간 위에 내 메시지만 덜렁 붙어 그 사이
        // 구간이 빠진 채로 보이게 된다)
        if (isJumpedToOlderRef.current) {
            await returnToLatestMessages();
        }

        // 보내는 즉시 '전송 중' 말풍선이 뜨고, 에코가 없으면 REST로 다시 보내며, 그래도 안 되면 '실패'로 남는다.
        void send({
            roomId: selectedRoom,
            content: messageInput,
            replyToId: replyTo?.id || null,
            asTask: effectiveAsTask(asTask, messageInput, teamNameList),
            taskDueDate: effectiveAsTask(asTask, messageInput, teamNameList) ? taskDue : null,
        });
        setMessageInput("");
        setAsTask(false);
        setReplyTo(null);
        setTimeout(scrollToBottom, 100);
    };

    /**
     * 파일·사진 전송.
     *
     * 앱과 같은 채팅 전용 업로드 엔드포인트를 쓴다 — 서버가 S3 저장부터 메시지 생성,
     * 열람 가능한 절대 URL 변환까지 한 번에 처리해서 웹·앱이 같은 형식을 갖는다.
     * (일반 파일 업로드 API는 상대 경로를 돌려줘 이미지가 그대로 뜨지 않는다)
     */
    const sendFileMessage = async (file: File, batch?: { id: string; size: number }): Promise<ChatUploadFailure | null> => {
        if (!selectedRoom || !userId || !userName) return null;
        // 실패는 여기서 알리지 않고 돌려준다 — 여러 개를 보낼 때 어느 파일이 안 갔는지 모아 한 번에 알린다(sendFiles)
        if (file.size > MAX_CHAT_FILE_SIZE) {
            return { name: file.name, reason: "tooLarge" };
        }

        // 텍스트 전송과 같은 이유로, 옛 대화 구간에서 파일을 보내도 최신 대화로 돌아간다
        if (isJumpedToOlderRef.current) {
            await returnToLatestMessages();
        }

        setIsUploadingFile(true);
        try {
            const response = await uploadChatFile(selectedRoom, file, userId, userName, batch);
            const newMessage = response.message || response;
            setMessages(prev => (prev.some(m => m.id === newMessage.id) ? prev : [...prev, newMessage]));
            setReplyTo(null);
            setTimeout(scrollToBottom, 100);
            fetchRooms();
            return null;
        } catch (error) {
            console.error("파일 전송 실패:", error);
            return { name: file.name, reason: "failed" };
        } finally {
            setIsUploadingFile(false);
        }
    };

    /**
     * 입력값이 바뀔 때 @호출 후보를 띄운다.
     * 마지막 '@' 뒤에 공백이 없을 때만 (문장 중간의 이메일 등은 걸리지 않게 앞이 공백/처음일 때만).
     */
    const handleMessageInputChange = (value: string) => {
        setMessageInput(value);

        const atIndex = value.lastIndexOf("@");
        if (atIndex < 0) {
            setMentionQuery(null);
            return;
        }
        const charBefore = atIndex === 0 ? " " : value[atIndex - 1];
        const after = value.slice(atIndex + 1);
        if (/\s/.test(charBefore) && !/\s/.test(after)) {
            setMentionQuery(after);
        } else {
            setMentionQuery(null);
        }
    };

    /** 추천에서 고른 이름(직원·팀·어르신)을 '@이름 '으로 바꿔 넣는다 */
    const applyMention = (name: string) => {
        const atIndex = messageInput.lastIndexOf("@");
        if (atIndex < 0) return;
        setMessageInput(`${messageInput.slice(0, atIndex)}@${name} `);
        setMentionQuery(null);
        setMentionActive(0);
    };

    /** 이 방에서 부를 수 있는 팀 이름들 — '업무로 등록' 칩이 보일 조건 */
    const teamNameList = useMemo(() => mentionTargets?.teams.map((t) => t.name) ?? [], [mentionTargets]);
    const draftHasTeam = draftHasTeamMention(messageInput, teamNameList);
    useEffect(() => { if (!draftHasTeam) setAsTask(false); }, [draftHasTeam]);
    useEffect(() => { if (!asTask) setTaskDue(null); }, [asTask]);

    /** 메시지 메뉴 '업무로 만들기' — 돌려받은 메시지로 바꿔 끼운다. 서버가 막으면(403·409) 그 문구를 그대로 보인다 */
    const makeTask = async (message: ChatMessage, dueDate: string | null) => {
        if (makingTaskId !== null) return;
        setMakingTaskId(message.id);
        try {
            const res = await makeChatTask(message.id, dueDate);
            const updated = (res && typeof res === 'object' && 'message' in res && res.message ? res.message : res) as ChatMessage;
            if (updated && typeof updated === 'object' && 'id' in updated) setMessages((prev) => applyTaskUpdate(prev, updated));
            setContextMenuMessageId(null);
            setMakeTaskTarget(null);
        } catch (e) {
            onNotification(taskErrorText(e), "error");
        } finally {
            setMakingTaskId(null);
        }
    };

    /** 호출 후보 — 팀(N명)·직원·어르신 세 묶음. 직원은 나를 뺀 참가자 중 입력한 글자가 든 사람 */
    const mentionSections = useMemo(() => {
        if (mentionQuery === null) return null;
        return buildMentionSections(
            mentionQuery,
            participants.map((p) => ({ userId: p.userId, userName: p.userName, position: p.role })),
            mentionTargets,
            userId,
        );
    }, [mentionQuery, participants, mentionTargets, userId]);

    /** 화면에 나열되는 순서대로 펼친 후보 — 키보드로 오르내릴 때 쓴다 */
    const mentionFlat = useMemo(() => {
        if (!mentionSections) return [] as { kind: "team" | "member" | "elder"; name: string }[];
        return [
            ...mentionSections.teams.map((t) => ({ kind: "team" as const, name: t.name })),
            ...mentionSections.members.map((m) => ({ kind: "member" as const, name: m.userName })),
            ...mentionSections.elders.map((e) => ({ kind: "elder" as const, name: e.name })),
        ];
    }, [mentionSections]);
    useEffect(() => { setMentionActive(0); }, [mentionQuery]);

    /** 말풍선의 '@이름'을 칠할 때 쓰는 알려진 이름들 */
    const mentionNames = useMemo(() => ({
        members: participants.map((p) => p.userName),
        teams: mentionTargets?.teams.map((t) => t.name),
        elders: mentionTargets?.elders.map((e) => e.name),
        myName: userName,
    }), [participants, mentionTargets, userName]);

    /** 업무 띠의 '전달'이 보여 줄 참여자 */
    const assignPeople = useMemo(
        () => participants.map((p) => ({ userId: p.userId, userName: p.userName, position: p.role })),
        [participants],
    );

    /**
     * 1:1 대화 열기.
     *
     * 같은 사람과의 방이 이미 있으면 새로 만들지 않고 그 방을 연다 — 매번 새 방이 생기면
     * 대화가 흩어져 쓸모가 없어진다. 판별은 '나와 상대 둘만 있는 방' 기준.
     */
    const openDirectChat = async (member: { id: string; name: string }) => {
        if (!userId || !userName || isOpeningDirect) return;

        setIsOpeningDirect(true);
        try {
            const { roomId, isNew } = await openOrCreateDirectRoom({ rooms, member, userId, userName });
            // 새로 만들었을 때만 목록을 다시 받아야 방이 목록에 나타난다
            if (isNew) await fetchRooms();
            if (roomId) setSelectedRoom(roomId);
            setListTab('rooms');
        } catch (error) {
            console.error("1:1 대화 열기 실패:", error);
            onNotification("대화를 열지 못했습니다. 잠시 후 다시 시도해주세요", "error");
        } finally {
            setIsOpeningDirect(false);
        }
    };

    // 오른쪽 '상태표시바'에서 직원을 누르면(requestDirectChat) 이 화면 안에서 그 사람과의 1:1 방을 연다.
    // 채팅 탭에는 말풍선(FloatingChat)이 없어 이 화면이 그 신호를 받는다. 리스너는 한 번만 달고 최신 함수는 ref로 넘긴다.
    const openDirectChatRef = useRef(openDirectChat);
    openDirectChatRef.current = openDirectChat;
    useEffect(() => {
        const onOpenDirect = (event: Event) => {
            const member = (event as CustomEvent<DirectChatMember>).detail;
            if (member) void openDirectChatRef.current(member);
        };
        window.addEventListener(OPEN_DIRECT_CHAT_EVENT, onOpenDirect);
        return () => window.removeEventListener(OPEN_DIRECT_CHAT_EVENT, onOpenDirect);
    }, []);

    /** 내 프로필 사진 — 인원 목록에 내가 섞여 있으므로 거기서 꺼낸다 */
    const myProfileImageUrl = useMemo(
        () => orgMembers.find(m => m.id === userId)?.profileImageUrl ?? null,
        [orgMembers, userId],
    );

    /** 온라인인 사람을 위로 올리고, 그 안에서는 이름순 */
    const sortedMembers = useMemo(
        () => sortMembersByPresence(orgMembers, onlineUserIds, userId),
        [orgMembers, onlineUserIds, userId],
    );

    /** 정보 서랍의 사진/파일 섹션 — 렌더마다 messages.filter가 6번씩 돌던 것을 한 번씩만 계산 */
    const drawerImageMessages = useMemo(
        () => messages.filter(m => m.type === "IMAGE" && m.fileUrl),
        [messages],
    );
    const drawerFileMessages = useMemo(
        () => messages.filter(m => m.type === "FILE" && m.fileUrl),
        [messages],
    );

    /** 방 안 메시지 검색 */
    const runSearch = async () => {
        if (!selectedRoom || !searchKeyword.trim()) return;
        setIsSearching(true);
        try {
            const requestedRoom = selectedRoom;
            const response = await searchChatMessages(requestedRoom, searchKeyword.trim());
            if (isStaleRoomResponse(requestedRoom, selectedRoomRef.current)) return; // 그사이 방을 옮겼다
            setSearchResults(response.messages || []);
        } catch (error) {
            console.error("메시지 검색 실패:", error);
            onNotification("검색에 실패했습니다. 잠시 후 다시 시도해주세요", "error");
            setSearchResults([]);
        } finally {
            setIsSearching(false);
        }
    };

    /**
     * 메시지 하나로 스크롤 + 잠깐 강조 (검색 패널이 접히는 레이아웃 변화가 끝난 뒤 스크롤한다).
     *
     * **부드러운 스크롤(behavior: smooth)에 맡기면 안 된다.** 이 목록에는 스크롤을 붙잡는
     * 장치가 여럿 있어서(맨 아래 고정, 옛 대화 이어붙일 때 위치 보정) 애니메이션이
     * 진행되는 사이 그 손길에 밀려 원래 자리로 되돌아온다 — 눌러도 아무 일이 없어 보인다.
     * 그래서 목록 안에서의 위치를 직접 계산해 한 번에 옮긴다.
     */
    const scrollToMessageAndHighlight = (messageId: number) => {
        setTimeout(() => {
            const target = document.getElementById(`chat-message-${messageId}`);
            const container = messagesContainerRef.current;
            if (!target) return;
            if (!container) {
                target.scrollIntoView({ block: "center" });
                return;
            }
            const offset = container.scrollTop
                + (target.getBoundingClientRect().top - container.getBoundingClientRect().top)
                - container.clientHeight / 2;
            container.scrollTop = Math.max(0, offset);
        }, 50);
        setHighlightedMessageId(messageId);
        setTimeout(() => setHighlightedMessageId(null), 2000);
    };

    /**
     * 검색 결과를 눌러 그 메시지로 이동한다.
     *
     * 지금 로드된 목록(최근 50건)에 있으면 그냥 스크롤해서 보여주고 잠깐 강조한다.
     * 더 오래된 메시지라 목록에 없으면, 그 메시지를 중심으로 앞뒤를 불러오는
     * `/messages/around` API로 목록을 통째로 그 구간으로 바꿔치기한다.
     * 그 구간 뒤로 더 최신 메시지가 남아 있으면(hasAfter) 지금 화면이 대화의 꼬리가
     * 아니라는 뜻이라 '최신 대화로 돌아가기'를 띄운다.
     */
    const handleSearchResultClick = async (message: ChatMessage) => {
        setSidePanel(null);
        await jumpToMessageId(message.id);
    };

    /**
     * 메시지 하나로 이동한다 — 검색 결과에서도, 답장 인용문을 눌렀을 때도 같은 길을 쓴다.
     *
     * 지금 로드된 목록에 있으면 그냥 스크롤하고, 더 오래된 메시지면 그 주변을 불러와
     * 목록을 그 구간으로 바꿔친다.
     */
    const jumpToMessageId = async (messageId: number) => {
        if (messages.some(m => m.id === messageId)) {
            scrollToMessageAndHighlight(messageId);
            return;
        }

        if (!selectedRoom) return;
        setIsLoadingMessages(true);
        resetOlderWindow();
        try {
            const data = await fetchChatMessagesAround(selectedRoom, messageId, CHAT_PAGE_SIZE);
            const msgList: ChatMessage[] = Array.isArray(data) ? data : (data.messages || []);
            if (msgList.length === 0) throw new Error("빈 응답");
            // 기존 /messages와 같은 최신순(DESC) 정렬 — 뒤집어야 오래된 메시지가 위로 온다
            const sorted = [...msgList].reverse();
            setMessages(sorted);
            resetOlderWindow(Boolean(data?.hasBefore));
            setIsJumpedToOlder(Boolean(data?.hasAfter));
            scrollToMessageAndHighlight(messageId);
        } catch (error) {
            console.error("메시지 주변 조회 실패:", error);
            // 403(참가자 아님)·404(지운 메시지 등)·네트워크 오류 모두 같은 안내로 폴백한다
            onNotification("더 오래된 대화에 있는 메시지라 지금은 이동할 수 없습니다. 잠시 후 다시 시도해주세요", "error");
        } finally {
            setIsLoadingMessages(false);
        }
    };

    /**
     * 검색 패널의 "날짜로 이동" — 고른 날짜의 첫 메시지를 찾아 검색 결과 클릭과
     * 같은 경로(jumpToMessageId)로 이동한다. 404("그 날짜 이후 대화가 없습니다")는
     * 백엔드 문구를 그대로 보여주고, 그 외 오류(엔드포인트 미배포·500·네트워크 등)도
     * 조용히 삼키지 않고 알림을 띄운다.
     */
    const jumpToDateHandler = async (date: string) => {
        if (!selectedRoom || !date || isJumpingToDate) return;
        setIsJumpingToDate(true);
        try {
            const data = await fetchFirstMessageOnDate(selectedRoom, date);
            if (!data?.messageId) throw new Error("빈 응답");
            setSidePanel(null);
            await jumpToMessageId(data.messageId);
        } catch (error) {
            console.error("날짜로 이동 실패:", error);
            const message = (error as { status?: number; message?: string })?.status === 404
                ? ((error as Error).message || "그 날짜 이후 대화가 없습니다")
                : "이동 중 오류가 발생했습니다. 잠시 후 다시 시도해주세요";
            onNotification(message, "error");
        } finally {
            setIsJumpingToDate(false);
        }
    };

    /**
     * 점프해 있던 구간을 접고 최신 대화로 돌아간다.
     * 메시지 전송 앞에서 이 완료를 기다려 쓰기도 하므로(끝난 뒤에야 isJumpedToOlder가
     * false가 됨을 보장) Promise를 그대로 반환한다.
     */
    const returnToLatestMessages = () => {
        if (!selectedRoom) return Promise.resolve(null);
        setHighlightedMessageId(null);
        return fetchMessages(selectedRoom); // 내부에서 isJumpedToOlder도 false로 되돌리고 맨 아래로 스크롤한다
    };

    /** 방 공지 등록/해제 — messageId가 null이면 내린다 */
    const changeNotice = async (messageId: number | null) => {
        if (!selectedRoom) return;
        setIsUpdatingNotice(true);
        try {
            const response = await updateChatRoomNotice(selectedRoom, messageId, userName || "");
            const updated = response.room;
            // 목록 쪽 방 정보에 공지를 반영해야 상단 바가 바로 갱신된다.
            // 이 응답도 ChatRoomDTO라 pinned:false가 기본값으로 실려 온다 — 그대로 펼치면 고정이 풀린다
            setRooms(prev => sortRoomsPinnedFirst(prev.map(r => (r.id === selectedRoom ? mergeRoomKeepingPin(r, updated) : r))));
            setContextMenuMessageId(null);
            setIsNoticeExpanded(false);
            onNotification(messageId === null ? "공지를 내렸습니다" : "공지로 등록했습니다", "success");
        } catch (error) {
            console.error("공지 변경 실패:", error);
            onNotification("공지 변경에 실패했습니다. 잠시 후 다시 시도해주세요", "error");
        } finally {
            setIsUpdatingNotice(false);
        }
    };

    /**
     * 첨부 버튼으로 고른 파일들을 보낸다.
     *
     * 사진 서른 장을 서른 번 고르게 둘 수 없다 — 끌어다 놓기·붙여넣기와 마찬가지로
     * 한 번에 여러 개를 고를 수 있고, 그 경우 알림도 한 번만 간다(sendFiles).
     */
    const handleFilePick = (event: React.ChangeEvent<HTMLInputElement>) => {
        const files = Array.from(event.target.files ?? []);
        // 같은 파일을 연달아 보낼 수 있게 값을 비운다
        event.target.value = "";
        if (files.length > 0) sendFiles(files);
    };

    /**
     * 여러 개를 한 번에 떨어뜨려도 보낸 순서가 뒤섞이지 않게 하나씩 올린다.
     *
     * 한 번의 동작으로 보낸 것이므로 알림도 한 번이어야 한다. 같은 묶음 표시를 달아
     * 보내면 서버가 마지막 장까지 올라온 뒤 "사진 5장" 알림을 한 번만 보낸다.
     */
    const sendFiles = async (files: File[]) => {
        const batch = files.length > 1
            ? { id: `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`, size: files.length }
            : undefined;
        const failures: ChatUploadFailure[] = [];
        for (const file of files) {
            const failure = await sendFileMessage(file, batch);
            if (failure) failures.push(failure);
        }
        const message = describeUploadFailures(failures, MAX_CHAT_FILE_SIZE / (1024 * 1024));
        if (message) onNotification(message, "error");
    };

    /** 대화 영역에 파일을 떨어뜨려 보내기 */
    const handleDragEnter = (event: React.DragEvent) => {
        if (!selectedRoom || !event.dataTransfer.types.includes("Files")) return;
        dragDepthRef.current += 1;
        setIsDraggingFile(true);
    };

    const handleDragOver = (event: React.DragEvent) => {
        if (!selectedRoom || !event.dataTransfer.types.includes("Files")) return;
        // 막지 않으면 브라우저가 파일을 새 탭으로 열어버린다
        event.preventDefault();
        event.dataTransfer.dropEffect = "copy";
    };

    const handleDragLeave = () => {
        dragDepthRef.current = Math.max(0, dragDepthRef.current - 1);
        if (dragDepthRef.current === 0) setIsDraggingFile(false);
    };

    const handleDrop = (event: React.DragEvent) => {
        if (!selectedRoom || !event.dataTransfer.types.includes("Files")) return;
        event.preventDefault();
        dragDepthRef.current = 0;
        setIsDraggingFile(false);
        const files = Array.from(event.dataTransfer.files);
        if (files.length > 0) sendFiles(files);
    };

    /** 캡쳐한 화면을 Cmd+V로 바로 보내기 — 클립보드에 이미지가 있을 때만 가로챈다 */
    const handlePaste = (event: React.ClipboardEvent) => {
        if (!selectedRoom) return;
        const files = Array.from(event.clipboardData.files);
        if (files.length === 0) return;
        // 글자와 이미지가 함께 담긴 경우가 있어, 이미지가 있을 때만 붙여넣기를 가로챈다
        event.preventDefault();
        sendFiles(files);
    };

    const closeCreateModal = () => {
        setShowCreateModal(false);
        setNewRoomName("");
        setNewRoomDescription("");
        setNewRoomParticipantIds([]);
    };

    const toggleNewRoomParticipant = (id: string) => {
        setNewRoomParticipantIds(prev =>
            prev.includes(id) ? prev.filter(x => x !== id) : [...prev, id]
        );
    };

    const createRoom = async () => {
        if (!newRoomName.trim() || !companyId || !userId || !userName || isCreatingRoom) return;

        setIsCreatingRoom(true);
        try {
            const response = await createChatRoom({
                name: newRoomName.trim(),
                description: newRoomDescription.trim() || undefined,
                creatorId: userId,
                creatorName: userName,
                // 서버는 만든 사람을 자동으로 넣어주지 않는다 — 내가 빠지면 내 목록에 안 보인다
                participantIds: [userId, ...newRoomParticipantIds],
            });

            onNotification("채팅방이 생성되었습니다", "success");
            closeCreateModal();
            await fetchRooms();

            // 만들자마자 그 방을 펴 준다 (목록에서 다시 찾게 하지 않는다)
            const createdId = (response?.room ?? response)?.id;
            if (typeof createdId === "number") setSelectedRoom(createdId);
        } catch (error) {
            console.error("Error creating room:", error);
            onNotification(error instanceof Error ? error.message : "채팅방 생성에 실패했습니다. 잠시 후 다시 시도해주세요", "error");
        } finally {
            setIsCreatingRoom(false);
        }
    };

    /** 열려 있는 방에 고른 사람들을 부른다 */
    const inviteToRoom = async () => {
        if (!selectedRoom || inviteIds.length === 0 || isInviting) return;

        setIsInviting(true);
        try {
            await addChatParticipants(selectedRoom, inviteIds);
            onNotification(`${inviteIds.length}명을 초대했습니다`, "success");
            setShowInviteModal(false);
            setInviteIds([]);
            // 참가자 수는 방 목록에도 붙어 있어 둘 다 다시 받는다
            await Promise.all([fetchParticipants(selectedRoom), fetchRooms()]);
        } catch (error) {
            console.error("Error inviting participants:", error);
            onNotification(error instanceof Error ? error.message : "초대에 실패했습니다. 잠시 후 다시 시도해주세요", "error");
        } finally {
            setIsInviting(false);
        }
    };

    const fetchParticipants = useCallback(async (roomId: number) => {
        setIsLoadingParticipants(true);
        try {
            const data = await fetchChatParticipants(roomId);
            const list = Array.isArray(data) ? data : (data.participants || data.content || data.data || []);
            setParticipants(list);
            setParticipantsReady(true);
        } catch (error) {
            console.error("Error fetching participants:", error);
        } finally {
            setIsLoadingParticipants(false);
        }
    }, []);

    // 방을 열면 참가자를 받아둔다 — 메시지 옆 '안 읽은 수'를 참가자별 읽음 위치로 세므로
    // 참가자 서랍을 열지 않아도 필요하다
    useEffect(() => {
        // 방을 바꾸는 순간부터는 이전 방의 참가자 값이라 '모른다' 상태로 되돌린다
        // (재조회가 끝나기 전까지 이전 방 기준 안읽음 수가 잘못 보이는 것을 막는다)
        setParticipantsReady(false);
        if (selectedRoom) fetchParticipants(selectedRoom);
    }, [selectedRoom, fetchParticipants]);

    // 이 방에서 부를 수 있는 팀·어르신 — 방을 열 때 받는다. 못 받아도 직원 호출은 그대로 된다.
    useEffect(() => {
        setMentionTargets(null);
        if (!selectedRoom) return;
        let alive = true;
        getChatMentionTargets(selectedRoom)
            .then((t) => { if (alive) setMentionTargets(t as MentionTargets); })
            .catch(() => { /* 호출 후보에서 팀·어르신이 빠질 뿐이다 */ });
        return () => { alive = false; };
    }, [selectedRoom]);

    // 셸에 지금 보고 있는 방을 알린다 — 우측 레일의 새 메시지 토스트가 이 방만 건너뛴다
    useEffect(() => {
        onActiveRoomChange?.(selectedRoom);
        return () => onActiveRoomChange?.(null);
    }, [selectedRoom, onActiveRoomChange]);

    const deleteRoom = async () => {
        const targetId = confirmRoomId ?? selectedRoom;
        if (!targetId) return;

        setIsDeletingRoom(true);
        try {
            await deleteChatRoom(targetId);

            onNotification("채팅방이 삭제되었습니다", "success");
            setShowDeleteConfirm(false);
            setConfirmRoomId(null);
            if (targetId === selectedRoom) {
                setShowDrawer(false);
                setSelectedRoom(null);
                setMessages([]);
            }
            fetchRooms();
        } catch (error) {
            console.error("Error deleting room:", error);
            onNotification("채팅방 삭제에 실패했습니다. 잠시 후 다시 시도해주세요", "error");
        } finally {
            setIsDeletingRoom(false);
        }
    };

    /** 나가기 — 방은 그대로 남고 나만 참가자 목록에서 빠진다. 삭제와 달리 되돌릴 수 없다는 문구를 확인받는다 */
    const leaveRoom = async () => {
        const targetId = confirmRoomId ?? selectedRoom;
        if (!targetId) return;

        setIsLeavingRoom(true);
        try {
            await leaveChatRoom(targetId);

            onNotification("채팅방에서 나갔습니다", "success");
            setShowLeaveConfirm(false);
            setConfirmRoomId(null);
            if (targetId === selectedRoom) {
                setShowDrawer(false);
                setSelectedRoom(null);
                setMessages([]);
            }
            fetchRooms();
        } catch (error) {
            console.error("Error leaving room:", error);
            onNotification("채팅방 나가기에 실패했습니다. 잠시 후 다시 시도해주세요", "error");
        } finally {
            setIsLeavingRoom(false);
        }
    };

    /**
     * 상단 고정/해제 — 내 목록에서만 바뀐다.
     * 누르는 즉시 화면부터 옮기고(기다리지 않게), 서버가 거절하면 원래 자리로 되돌린다.
     */
    const toggleRoomPin = async (room: ChatRoom) => {
        if (pinPendingRoomIds.includes(room.id)) return;
        const wasPinned = Boolean(room.pinned);
        const nextPinned = !wasPinned;
        const previousPinnedAt = room.pinnedAt ?? null;
        const optimisticPinnedAt = nextPinned ? new Date().toISOString() : null;

        setRoomMenuId(null);
        setPinPendingRoomIds(prev => [...prev, room.id]);
        pinChangeSeqRef.current += 1;
        setRooms(prev => setRoomPinned(prev, room.id, nextPinned, optimisticPinnedAt));
        focusRoomMenuButton(room.id);

        try {
            const response = await setChatRoomPinned(room.id, nextPinned);
            const confirmed = typeof response?.pinned === "boolean" ? response.pinned : nextPinned;
            const confirmedPinnedAt = confirmed ? optimisticPinnedAt : null;
            pinChangeSeqRef.current += 1;
            setRooms(prev => setRoomPinned(prev, room.id, confirmed, confirmedPinnedAt));
            // 숨어 있는 우측 레일도 다음 갱신(30초)을 기다리지 않고 따라오게 알린다
            const change: ChatRoomPinChange = { roomId: room.id, pinned: confirmed, pinnedAt: confirmedPinnedAt };
            window.dispatchEvent(new CustomEvent<ChatRoomPinChange>(CHAT_ROOM_PIN_EVENT, { detail: change }));
            onNotification(confirmed ? "상단에 고정했어요" : "고정을 풀었어요", "success");
        } catch (error) {
            console.error("채팅방 고정 변경 실패:", error);
            pinChangeSeqRef.current += 1;
            setRooms(prev => setRoomPinned(prev, room.id, wasPinned, previousPinnedAt));
            onNotification(
                nextPinned
                    ? "상단에 고정하지 못했어요. 잠시 후 다시 시도해주세요"
                    : "고정을 풀지 못했어요. 잠시 후 다시 시도해주세요",
                "error",
            );
        } finally {
            setPinPendingRoomIds(prev => prev.filter(id => id !== room.id));
        }
    };

    /** 이름 바꾸기 — 앱과 같은 규칙: 기관 관리자이거나 방을 만든 사람. 최종 판정은 서버가 한다(아니면 403) */
    const canRenameRoom = (room: ChatRoom) =>
        isAdmin || (Boolean(room.createdBy) && room.createdBy === userId);

    /**
     * 목록 방 ⋯ 메뉴 위치. 목록이 overflow:auto라 absolute로 두면 아래쪽 방에서 잘린다 —
     * 행 위치를 재서 fixed로 띄우고, 아래 공간이 모자라면 행 위로 연다.
     */
    const roomMenuStyle = (roomId: number): React.CSSProperties => {
        const row = typeof document !== "undefined"
            ? document.querySelector<HTMLElement>(`[data-chat-room-row="${roomId}"]`)
            : null;
        if (!row) return { position: "absolute", top: "100%", right: 'var(--spacing-2)' };
        const rect = row.getBoundingClientRect();
        const menuHeight = 188; // 항목 4~5개 높이 여유
        const right = Math.max(8, window.innerWidth - rect.right + 8);
        return window.innerHeight - rect.bottom >= menuHeight
            ? { position: "fixed", top: rect.bottom, right }
            : { position: "fixed", bottom: window.innerHeight - rect.top, right };
    };

    /** 지금 열려 있는 방 — 대화방 머리 ⋯ 메뉴가 쓴다 */
    const currentRoom = rooms.find(r => r.id === selectedRoom) ?? null;

    const openRename = (room: ChatRoom) => {
        setRoomMenuId(null);
        setRenameTarget(room);
        setRenameValue(room.name);
    };

    const closeRename = () => {
        if (isRenaming) return;
        setRenameTarget(null);
        setRenameValue("");
    };

    const saveRename = async () => {
        if (!renameTarget) return;
        const name = renameValue.trim();
        if (!name || name === renameTarget.name) {
            closeRename();
            return;
        }
        setIsRenaming(true);
        try {
            const updated = await renameChatRoom(renameTarget.id, name);
            const confirmedName = typeof updated?.name === "string" && updated.name ? updated.name : name;
            // 이름만 옮긴다 — 이 응답의 pinned는 기본값이라 통째로 펼치면 고정이 풀린다
            setRooms(prev => prev.map(r => (r.id === renameTarget.id ? { ...r, name: confirmedName } : r)));
            onNotification("채팅방 이름을 바꿨어요", "success");
            setRenameTarget(null);
            setRenameValue("");
        } catch (error) {
            console.error("채팅방 이름 변경 실패:", error);
            const message = error instanceof Error && error.message ? error.message : "";
            onNotification(
                message && !message.startsWith("백엔드 서버 오류") ? message : "이름을 바꾸지 못했어요. 잠시 후 다시 시도해주세요",
                "error",
            );
        } finally {
            setIsRenaming(false);
        }
    };

    const toggleDrawer = () => {
        // 서랍을 열 때마다 다시 받아 이름·프로필이 최신이 되게 한다 (읽음 위치는 아래 effect가 이미 채워둔다)
        if (!showDrawer && selectedRoom) {
            fetchParticipants(selectedRoom);
        }
        setShowDrawer(!showDrawer);
    };

    const formatMessageTime = (timestamp: string) => {
        const date = new Date(timestamp);
        const hours = date.getHours();
        const minutes = String(date.getMinutes()).padStart(2, "0");
        const ampm = hours >= 12 ? "오후" : "오전";
        const displayHours = hours % 12 || 12;

        return `${ampm} ${displayHours}:${minutes}`;
    };

    // 초기 방 목록 로드 + 30초 주기 갱신 (보고 있는 탭에서만)
    // 소켓은 지금 열어둔 방만 구독하므로, 다른 방의 새 메시지·안읽음 수는 이 갱신으로 받는다.
    useVisiblePolling(fetchRooms, 30000);

    const handleKeyDown = (e: React.KeyboardEvent) => {
        // 한글 조합 중의 Enter는 '조합 확정'이지 전송이 아니다.
        // 거르지 않으면 "알림"을 치고 Enter를 눌렀을 때 조합 중인 값으로 한 번 보내고,
        // 입력창이 비워진 뒤 확정된 "림"이 들어가 두 번째 Enter에 또 나간다.
        // 확정 뒤 브라우저가 Enter keydown을 한 번 더 주므로 이걸 걸러도 Enter 한 번에 전송된다.
        if (e.nativeEvent.isComposing) return;
        // 호출 후보가 떠 있으면 방향키·Enter·Tab·Esc는 후보 고르기에 쓴다
        if (mentionFlat.length > 0) {
            if (e.key === "ArrowDown") { e.preventDefault(); setMentionActive((i) => (i + 1) % mentionFlat.length); return; }
            if (e.key === "ArrowUp") { e.preventDefault(); setMentionActive((i) => (i - 1 + mentionFlat.length) % mentionFlat.length); return; }
            if ((e.key === "Enter" && !e.shiftKey) || e.key === "Tab") {
                e.preventDefault();
                applyMention(mentionFlat[Math.min(mentionActive, mentionFlat.length - 1)].name);
                return;
            }
            if (e.key === "Escape") { e.preventDefault(); setMentionQuery(null); return; }
        }
        if (e.key === "Enter" && !e.shiftKey) {
            e.preventDefault();
            sendMessage();
        }
    };

    if (!companyId || !userId || !userName) {
        return (
            <div style={{ display: "flex", alignItems: "center", justifyContent: "center", height: 384 }}>
                <Text type="body" color="secondary">로그인 정보를 확인할 수 없습니다</Text>
            </div>
        );
    }

    return (
        <ChatMentionProvider {...mentionNames}>
        <div
            className="carev-chat-split"
            data-room-open={selectedRoom ? "1" : "0"}
            style={{
                display: "flex",
                flex: 1,
                minHeight: 0,
                background: C.card,
                borderRadius: 'var(--radius-element)',
                border: `1px solid ${C.border}`,
                overflow: "hidden",
            }}
        >
            {/* Left Panel - Room List (폰 폭에서는 방을 열기 전까지 전폭, 연 뒤에는 숨는다) */}
            <div className="carev-chat-listpane" style={{ borderRight: `1px solid ${C.border}`, display: "flex", flexDirection: "column" }}>
                {/* Header */}
                <div className={subheaderClass} style={{ ...subheaderStyle, padding: 'var(--spacing-4)', display: "flex", alignItems: "center", justifyContent: "space-between" }}>
                    <HStack gap={2} vAlign="center">
                        <Text type="large" weight="semibold" color="accent">채팅</Text>
                        <StatusDot
                            variant={isConnected ? "success" : authExhausted ? "error" : "neutral"}
                            label={isConnected ? "실시간 연결됨" : authExhausted ? "다시 로그인 필요" : "연결 중..."}
                            tooltip={isConnected ? "실시간 연결됨" : authExhausted ? "다시 로그인 필요" : "연결 중..."}
                            isPulsing={isConnected}
                        />
                    </HStack>
                    {isAdmin && (
                        <Button label="새 채팅방" variant="primary" size="sm" onClick={() => setShowCreateModal(true)} />
                    )}
                </div>

                {(authExhausted || connectionIsStale) && (
                    <div style={{ padding: 'var(--spacing-2) var(--spacing-3)' }}>
                        <Banner
                            status={authExhausted ? "error" : "warning"}
                            title={authExhausted ? "로그인이 만료되었습니다" : "실시간 연결이 오래 끊겨 있습니다"}
                            description={authExhausted ? "다시 로그인해 주세요." : "잠시 후에도 이어지지 않으면 새로고침해 주세요."}
                        />
                    </div>
                )}

                {/* 대화 / 직원 전환 */}
                <div style={{ padding: 'var(--spacing-2) var(--spacing-3)', borderBottom: `1px solid ${C.border}` }}>
                    <SegmentedControl
                        label="목록 전환"
                        value={listTab}
                        onChange={(value) => setListTab(value as 'rooms' | 'people')}
                        layout="fill"
                    >
                        <SegmentedControlItem value="rooms" label={`대화 (${rooms.length})`} />
                        <SegmentedControlItem value="people" label={`직원 (${sortedMembers.length})`} />
                    </SegmentedControl>
                </div>

                {/* 직원 목록 — 온라인이 위, 누르면 1:1 대화 */}
                {listTab === 'people' && (
                    <div style={{ flex: 1, overflowY: "auto" }}>
                        {/* 맨 위는 내 프로필 — 이 화면을 보고 있다는 것 자체가 접속 중이라는 뜻 */}
                        <div style={{ borderBottom: `1px solid ${C.border}`, background: C.bgGray }}>
                            <MemberItem
                                name={userName || "나"}
                                suffix="나"
                                imageUrl={myProfileImageUrl}
                                presence="online"
                            />
                        </div>

                        {sortedMembers.length === 0 ? (
                            <div style={{ padding: 'var(--spacing-6)' }}>
                                <EmptyState isCompact title="등록된 직원이 없습니다" />
                            </div>
                        ) : (
                            sortedMembers.map((member) => (
                                <div key={member.id} style={{ borderBottom: `1px solid ${C.border}` }}>
                                    <MemberItem
                                        name={member.name}
                                        role={member.position}
                                        imageUrl={member.profileImageUrl}
                                        presence={onlineUserIds.has(member.id) ? 'online' : 'offline'}
                                        isDisabled={isOpeningDirect}
                                        onClick={() => openDirectChat(member)}
                                        endContent={<Icon icon={FiMessageCircle} size="sm" color="tertiary" />}
                                    />
                                </div>
                            ))
                        )}
                    </div>
                )}

                {/* 방 목록 검색 */}
                {listTab === 'rooms' && rooms.length > 0 && (
                    <div style={{ padding: 'var(--spacing-2) var(--spacing-3)', borderBottom: `1px solid ${C.border}` }}>
                        <TextInput label="채팅방 검색" isLabelHidden width="100%" placeholder="채팅방·참여자 이름 검색" startIcon={FiSearch} hasClear value={roomSearch} onChange={(v) => setRoomSearch(v)} />
                    </div>
                )}

                {/* Room List */}
                {listTab === 'rooms' && (
                <div style={{ flex: 1, overflowY: "auto" }}>
                    {isLoadingRooms ? (
                        <Loading variant="rows" size="inline" height={128} label="채팅방을 불러오는 중..." />
                    ) : rooms.length === 0 ? (
                        <div style={{ padding: 'var(--spacing-6)' }}>
                            <EmptyState
                                isCompact
                                icon={<Icon icon={FiMessageCircle} size="lg" color="tertiary" />}
                                title="채팅방이 없습니다"
                            />
                        </div>
                    ) : filterRoomsBySearch(rooms, roomSearch).length === 0 ? (
                        <div style={{ padding: 'var(--spacing-6)' }}>
                            <EmptyState
                                isCompact
                                icon={<Icon icon={FiSearch} size="lg" color="tertiary" />}
                                title="검색 결과가 없습니다"
                                description="다른 이름으로 찾아보세요."
                            />
                        </div>
                    ) : (
                        filterRoomsBySearch(rooms, roomSearch).map((room) => {
                            const isSelected = selectedRoom === room.id;
                            const roomTime = room.lastMessageAt || room.lastMessage?.createdAt;
                            return (
                                <div
                                    key={room.id}
                                    className="carev-chat-roomrow"
                                    data-chat-room-row={room.id}
                                    style={{ position: "relative" }}
                                    onContextMenu={(e) => { e.preventDefault(); setRoomMenuId(room.id); }}
                                >
                                <Item
                                    onClick={() => { setSelectedRoom(room.id); setShowDrawer(false); }}
                                    isSelected={isSelected}
                                    align="start"
                                    startContent={
                                        <ChatRoomAvatarStack
                                            roomName={room.name}
                                            people={room.avatars || []}
                                            size={36}
                                        />
                                    }
                                    label={chatRoomRowLabel(room)}
                                    labelLines={1}
                                    description={chatRoomRowDescription(
                                        room,
                                        room.lastMessage
                                            ? `${room.lastMessage.senderName}: ${lastMessagePreview(room.lastMessage)}`
                                            : "메시지가 없습니다",
                                    )}
                                    descriptionLines={1}
                                />
                                {/* 마우스를 올리면 나타나는 ⋯ — 오른쪽 버튼으로도 같은 메뉴가 열린다 */}
                                <div
                                    className="carev-chat-roomrow-actions"
                                    /* 줄 1 오른쪽 끝 — 뜨는 동안 시간은 비켜 준다(globals.css). 줄 2 오른쪽 끝은 안 읽은 수 배지 자리 */
                                    style={{ position: "absolute", top: 'var(--spacing-1)', right: 'var(--spacing-2)', zIndex: 10 }}
                                    onClick={(e) => e.stopPropagation()}
                                >
                                    <IconButton
                                        label={`${room.name} 채팅방 메뉴`}
                                        variant="ghost"
                                        size="sm"
                                        icon={<Icon icon="moreHorizontal" size="sm" />}
                                        onClick={() => setRoomMenuId(roomMenuId === room.id ? null : room.id)}
                                    />
                                </div>
                                {roomMenuId === room.id && (
                                    <>
                                        <div
                                            style={{ position: "fixed", inset: 0, zIndex: 30 }}
                                            onClick={() => setRoomMenuId(null)}
                                        />
                                        <div
                                            style={{
                                                ...roomMenuStyle(room.id),
                                                zIndex: 40,
                                                minWidth: 160,
                                                background: C.card,
                                                border: `1px solid ${C.border}`,
                                                borderRadius: 'var(--radius-element)',
                                                boxShadow: 'var(--shadow-high)',
                                                overflow: "hidden",
                                            }}
                                        >
                                            {/* 자주 쓰는 방을 맨 위에 — 내 목록에서만 바뀐다 */}
                                            <Button
                                                label={room.pinned ? "고정 해제" : "상단 고정"}
                                                variant="ghost"
                                                size="sm"
                                                icon={<Icon icon={room.pinned ? IconPinnedOff : IconPin} size="sm" />}
                                                isDisabled={pinPendingRoomIds.includes(room.id)}
                                                onClick={() => toggleRoomPin(room)}
                                                style={{ width: "100%", justifyContent: "flex-start" }}
                                            />
                                            {canRenameRoom(room) && (
                                                <Button
                                                    label="이름 바꾸기"
                                                    variant="ghost"
                                                    size="sm"
                                                    icon={<Icon icon={FiEdit2} size="sm" />}
                                                    onClick={() => openRename(room)}
                                                    style={{ width: "100%", justifyContent: "flex-start" }}
                                                />
                                            )}
                                            <Button
                                                label="채팅방 나가기"
                                                variant="ghost"
                                                size="sm"
                                                icon={<Icon icon={FiLogOut} size="sm" />}
                                                onClick={() => {
                                                    /* 확인창은 confirmRoomId 기준 — 확인하기 전에는 그 방을 열지 않는다 */
                                                    setConfirmRoomId(room.id);
                                                    setRoomMenuId(null);
                                                    setShowLeaveConfirm(true);
                                                }}
                                                style={{ width: "100%", justifyContent: "flex-start" }}
                                            />
                                            {isAdmin && (
                                                <Button
                                                    label="채팅 삭제"
                                                    variant="ghost"
                                                    size="sm"
                                                    icon={<Icon icon={FiTrash2} size="sm" color="error" />}
                                                    onClick={() => {
                                                        setConfirmRoomId(room.id);
                                                        setRoomMenuId(null);
                                                        setShowDeleteConfirm(true);
                                                    }}
                                                    style={{ width: "100%", justifyContent: "flex-start" }}
                                                />
                                            )}
                                        </div>
                                    </>
                                )}
                                </div>
                            );
                        })
                    )}
                </div>
                )}
            </div>

            {/* Right Panel - Messages (채팅방 정보 서랍은 넓을 때 오른쪽에 나란히, 좁으면 대화를 덮는다) */}
            <div className="carev-chat-panel carev-chat-convpane" style={{ display: "flex", position: "relative" }}>
            <div
                style={{ flex: 1, minWidth: 0, display: "flex", flexDirection: "column", position: "relative" }}
                onDragEnter={handleDragEnter}
                onDragOver={handleDragOver}
                onDragLeave={handleDragLeave}
                onDrop={handleDrop}
                onPaste={handlePaste}
            >
                {/* 파일을 끌어온 동안만 덮는 안내 — 마우스 이벤트는 통과시켜 drop이 아래 영역에서 잡히게 둔다 */}
                {isDraggingFile && (
                    <div
                        style={{
                            position: "absolute",
                            inset: 0,
                            zIndex: 20,
                            pointerEvents: "none",
                            display: "flex",
                            alignItems: "center",
                            justifyContent: "center",
                            background: 'var(--color-background-teal)',
                            border: `2px dashed ${C.accent}`,
                            borderRadius: 'var(--radius-container)',
                        }}
                    >
                        <div style={{ background: C.card, padding: 'var(--spacing-4) var(--spacing-6)', borderRadius: 'var(--radius-container)', boxShadow: 'var(--shadow-high)' }}>
                            <HStack gap={2} vAlign="center">
                                <Icon icon={FiPaperclip} size="md" color="accent" />
                                <Text type="large" weight="semibold">여기에 놓으면 바로 보냅니다</Text>
                            </HStack>
                        </div>
                    </div>
                )}
                {selectedRoom ? (
                    <>
                        {/* Header */}
                        <div className={subheaderClass} style={{ ...subheaderStyle, padding: 'var(--spacing-4)', display: "flex", alignItems: "center", justifyContent: "space-between", gap: 'var(--spacing-2)' }}>
                            {/* 폰 폭에서만 보이는 뒤로가기 — 한 칸씩 보여 주므로 목록으로 돌아갈 길이 필요하다 */}
                            <span className="carev-chat-back">
                                <IconButton
                                    label="대화 목록으로"
                                    variant="ghost"
                                    icon={<Icon icon="chevronLeft" />}
                                    onClick={() => { setSelectedRoom(null); setShowDrawer(false); setSidePanel(null); }}
                                />
                            </span>
                            {/* 방 얼굴(2026-11-18) — 목록과 같은 원. 1:1 방이면 상대 사진이라 누구와 말하는지 바로 보인다 */}
                            <ChatRoomAvatarStack
                                roomName={rooms.find(r => r.id === selectedRoom)?.name || "채팅방"}
                                people={rooms.find(r => r.id === selectedRoom)?.avatars || []}
                                size={36}
                            />
                            <div style={{ flex: 1, minWidth: 0 }}>
                                <Text type="large" weight="semibold" maxLines={1} color="accent">
                                    {rooms.find(r => r.id === selectedRoom)?.name || "채팅방"}
                                </Text>
                                <div>
                                    <Text type="supporting">
                                        참여자 {rooms.find(r => r.id === selectedRoom)?.participantCount || 0}명
                                    </Text>
                                </div>
                            </div>
                            <HStack gap={1} style={{ flexShrink: 0 }}>
                                <IconButton
                                    label="메시지 검색"
                                    tooltip="이 방에서 검색"
                                    variant={sidePanel === 'search' ? 'secondary' : 'ghost'}
                                    icon={<Icon icon="search" />}
                                    onClick={() => setSidePanel(sidePanel === 'search' ? null : 'search')}
                                />
                                <IconButton
                                    label="파일 모아보기"
                                    tooltip="주고받은 파일"
                                    variant={sidePanel === 'files' ? 'secondary' : 'ghost'}
                                    icon={<Icon icon={FiPaperclip} />}
                                    onClick={() => setSidePanel(sidePanel === 'files' ? null : 'files')}
                                />
                                <IconButton
                                    label="채팅방 정보"
                                    variant="ghost"
                                    icon={<Icon icon="info" />}
                                    onClick={toggleDrawer}
                                />
                                {/*
                                  더보기 — 앱 채팅방 헤더의 ⋮ 메뉴와 같은 자리에 같은 항목을 둔다.
                                  검색·파일·정보는 웹에선 화면이 넓어 아이콘으로 바로 꺼내 두고,
                                  되돌릴 수 없는 삭제만 이 메뉴 안에 넣는다.
                                */}
                                <div style={{ position: "relative" }}>
                                    <IconButton
                                        label="더보기"
                                        variant={showRoomMenu ? 'secondary' : 'ghost'}
                                        icon={<Icon icon="moreHorizontal" />}
                                        onClick={() => setShowRoomMenu(!showRoomMenu)}
                                    />
                                    {showRoomMenu && (
                                        <>
                                            {/* 바깥 아무 데나 누르면 닫힌다 */}
                                            <div
                                                style={{ position: "fixed", inset: 0, zIndex: 30 }}
                                                onClick={() => setShowRoomMenu(false)}
                                            />
                                            <div
                                                style={{
                                                    position: "absolute",
                                                    zIndex: 40,
                                                    top: "100%",
                                                    right: 0,
                                                    marginTop: 'var(--spacing-1)',
                                                    minWidth: 160,
                                                    background: C.card,
                                                    border: `1px solid ${C.border}`,
                                                    borderRadius: 'var(--radius-element)',
                                                    boxShadow: 'var(--shadow-high)',
                                                    overflow: "hidden",
                                                }}
                                            >
                                                {/* 목록 ⋯ 메뉴와 같은 항목·같은 권한 조건 */}
                                                {currentRoom && (
                                                    <Button
                                                        label={currentRoom.pinned ? "고정 해제" : "상단 고정"}
                                                        variant="ghost"
                                                        size="sm"
                                                        icon={<Icon icon={currentRoom.pinned ? IconPinnedOff : IconPin} size="sm" />}
                                                        isDisabled={pinPendingRoomIds.includes(currentRoom.id)}
                                                        onClick={() => { setShowRoomMenu(false); toggleRoomPin(currentRoom); }}
                                                        style={{ width: "100%", justifyContent: "flex-start" }}
                                                    />
                                                )}
                                                {currentRoom && canRenameRoom(currentRoom) && (
                                                    <Button
                                                        label="이름 바꾸기"
                                                        variant="ghost"
                                                        size="sm"
                                                        icon={<Icon icon={FiEdit2} size="sm" />}
                                                        onClick={() => { setShowRoomMenu(false); openRename(currentRoom); }}
                                                        style={{ width: "100%", justifyContent: "flex-start" }}
                                                    />
                                                )}
                                                {/* 나가기 — 나만 방에서 빠진다. 방·메시지는 그대로 남는다 (삭제와 다르다) */}
                                                <Button
                                                    label="채팅방 나가기"
                                                    variant="ghost"
                                                    size="sm"
                                                    icon={<Icon icon={FiLogOut} size="sm" />}
                                                    onClick={() => { setShowRoomMenu(false); setShowLeaveConfirm(true); }}
                                                    style={{ width: "100%", justifyContent: "flex-start" }}
                                                />
                                                {isAdmin && (
                                                    <Button
                                                        label="채팅 삭제"
                                                        variant="ghost"
                                                        size="sm"
                                                        icon={<Icon icon={FiTrash2} size="sm" color="error" />}
                                                        onClick={() => { setShowRoomMenu(false); setShowDeleteConfirm(true); }}
                                                        style={{ width: "100%", justifyContent: "flex-start" }}
                                                    />
                                                )}
                                            </div>
                                        </>
                                    )}
                                </div>
                            </HStack>
                        </div>

                        {/* 검색 / 파일함 패널 — 대화 위에 얹지 않고 헤더 아래 한 줄로 펼친다 */}
                        {sidePanel && (
                            // 파일함은 안쪽 목록이 스스로 스크롤하고 끝에서 다음 쪽을 받는다 — 바깥은 높이를 묶지 않는다
                            <div style={{ borderBottom: `1px solid ${C.border}`, background: C.bgGray, maxHeight: sidePanel === 'search' ? 280 : undefined, overflowY: sidePanel === 'search' ? "auto" : "hidden" }}>
                                {sidePanel === 'search' ? (
                                    <div style={{ padding: 'var(--spacing-3)' }}>
                                        <VStack gap={2}>
                                            <TextInput
                                                label="메시지 검색"
                                                isLabelHidden width="100%"
                                                startIcon={FiSearch}
                                                value={searchKeyword}
                                                onChange={setSearchKeyword}
                                                onKeyDown={(e: React.KeyboardEvent) => {
                                                    // 조합 중 Enter는 글자를 확정하는 것이지 검색이 아니다
                                                    // (거르지 않으면 덜 완성된 말로 검색된다)
                                                    if (e.nativeEvent.isComposing) return;
                                                    if (e.key === 'Enter') runSearch();
                                                }}
                                                placeholder="찾을 말을 입력하고 Enter"
                                                hasClear
                                            />
                                            <div style={{ maxWidth: 200 }}>
                                                <DateInput
                                                    label="날짜로 이동"
                                                    isLabelHidden
                                                    placeholder="날짜로 이동"
                                                    value={jumpToDate ? (jumpToDate as ISODateString) : undefined}
                                                    isDisabled={isJumpingToDate}
                                                    onChange={(value) => {
                                                        setJumpToDate(value || "");
                                                        if (value) jumpToDateHandler(value);
                                                    }}
                                                />
                                            </div>
                                            {isJumpingToDate && (
                                                <Text type="supporting" color="secondary">그 날짜의 대화를 찾는 중...</Text>
                                            )}
                                            {isSearching ? (
                                                <Text type="supporting" color="secondary">검색 중...</Text>
                                            ) : searchResults === null ? (
                                                <Text type="supporting" color="secondary">이 방의 대화에서 찾습니다.</Text>
                                            ) : searchResults.length === 0 ? (
                                                <Text type="supporting" color="secondary">일치하는 메시지가 없습니다.</Text>
                                            ) : (
                                                <VStack gap={1}>
                                                    <Text type="supporting" color="secondary">{searchResults.length}건</Text>
                                                    {searchResults.map((m) => (
                                                        <button
                                                            key={m.id}
                                                            type="button"
                                                            onClick={() => handleSearchResultClick(m)}
                                                            style={{
                                                                display: "flex", alignItems: "flex-start", gap: 'var(--spacing-2)', width: "100%", textAlign: "left",
                                                                padding: 'var(--spacing-2)', background: C.card,
                                                                border: `1px solid ${C.border}`, borderRadius: 'var(--radius-inner)',
                                                                cursor: "pointer",
                                                            }}
                                                        >
                                                            {/* 누가 한 말인지 얼굴로도 — 대화 화면 말풍선 옆 사진과 같은 사람(2026-11-19) */}
                                                            <MemberAvatar
                                                                name={m.senderName || "?"}
                                                                id={m.senderId}
                                                                imageUrl={participantAvatarMap.get(m.senderId || '')}
                                                                size={24}
                                                            />
                                                            <span style={{ minWidth: 0, flex: 1 }}>
                                                                <Text type="supporting" weight="semibold" color="primary">
                                                                    {m.senderName} · {formatMessageTime(m.createdAt)}
                                                                </Text>
                                                                <Text type="supporting" color="primary" maxLines={2}>{m.content}</Text>
                                                            </span>
                                                        </button>
                                                    ))}
                                                </VStack>
                                            )}
                                        </VStack>
                                    </div>
                                ) : (
                                    <ChatFilesBrowser<ChatMessage>
                                        key={selectedRoom ?? 0}
                                        roomId={selectedRoom!}
                                        maxHeight="min(460px, 52vh)"
                                        onOpenPhoto={(photos, index) => setImagePreview({
                                            items: photos.filter(p => p.fileUrl).map(p => ({ fileUrl: p.fileUrl!, fileName: p.fileName || "이미지" })),
                                            index: Math.max(0, index),
                                        })}
                                        onOpenOther={(m) => {
                                            if (!m.fileUrl) return;
                                            // 동영상은 뷰어가 그릴 줄 모른다 — 새 탭에서 브라우저 기본 재생기로 연다
                                            if (chatMediaType(m) === "VIDEO") window.open(m.fileUrl, "_blank", "noopener");
                                            else if (isViewableDocument(m.fileName)) setViewerFile({ fileUrl: m.fileUrl, fileName: m.fileName || "문서" });
                                            else window.open(m.fileUrl, "_blank", "noopener");
                                        }}
                                    />
                                )}
                            </div>
                        )}

                        {/* 고정 공지 — 방에 들어오면 대화보다 먼저 눈에 들어와야 한다 */}
                        {(() => {
                            const room = rooms.find(r => r.id === selectedRoom);
                            if (!room?.noticeContent) return null;
                            return (
                                <div style={{
                                    display: "flex",
                                    alignItems: isNoticeExpanded ? "flex-start" : "center",
                                    gap: 'var(--spacing-2)',
                                    padding: "var(--spacing-1-5) var(--spacing-2) var(--spacing-1-5) var(--spacing-4)",
                                    background: C.card,
                                    borderBottom: `1px solid ${C.border}`,
                                    borderLeft: `2px solid ${C.accent}`,
                                }}>
                                    <span style={{ flexShrink: 0, display: 'inline-flex', alignSelf: isNoticeExpanded ? "flex-start" : "center", marginTop: isNoticeExpanded ? 'var(--spacing-1)' : 0 }}><ChatAttachmentLabel kind="NOTICE" /></span>
                                    <div style={{ flex: 1, minWidth: 0 }}>
                                        {/* 접힘: 공지 · 본문 한 줄(13/400). 등록자·첨부·내리기는 펼쳤을 때만 */}
                                        <div className="carev-keep-all" style={{ display: "flex", alignItems: "baseline", gap: 'var(--spacing-2)', whiteSpace: isNoticeExpanded ? "pre-wrap" : undefined, minWidth: 0 }}>
                                            <span style={{ flexShrink: 0 }}>
                                                <Text type="body" weight="semibold" color="primary">공지</Text>
                                            </span>
                                            <span style={{ flex: 1, minWidth: 0 }}>
                                                <Text type="body" color="primary" maxLines={isNoticeExpanded ? undefined : 1}>
                                                    {room.noticeContent}
                                                </Text>
                                            </span>
                                        </div>
                                        {isNoticeExpanded && room.noticeByName && (
                                            <Text type="supporting" color="secondary">{room.noticeByName} 등록</Text>
                                        )}
                                        {isNoticeExpanded && room.noticeFileUrl && (
                                            <button
                                                type="button"
                                                onClick={() => {
                                                    if (isViewableDocument(room.noticeFileName ?? undefined)) {
                                                        setViewerFile({ fileUrl: room.noticeFileUrl!, fileName: room.noticeFileName || "문서" });
                                                    } else {
                                                        window.open(room.noticeFileUrl!, "_blank", "noopener");
                                                    }
                                                }}
                                                style={{
                                                    fontSize: 'var(--font-size-sm)',
                                                    textDecoration: "underline",
                                                    display: "inline-flex",
                                                    alignItems: "center",
                                                    gap: 'var(--spacing-1)',
                                                    color: C.accent,
                                                    background: "none",
                                                    border: "none",
                                                    padding: 0,
                                                    cursor: "pointer",
                                                    textAlign: "left",
                                                }}
                                            >
                                                <ChatAttachmentLabel kind="FILE">{room.noticeFileName || "첨부 파일"}</ChatAttachmentLabel>
                                            </button>
                                        )}
                                    </div>
                                    <HStack gap={1}>
                                        {isNoticeExpanded && (
                                            <Button
                                                label="내리기"
                                                variant="ghost"
                                                size="sm"
                                                isLoading={isUpdatingNotice}
                                                onClick={() => changeNotice(null)}
                                            />
                                        )}
                                        <Button
                                            label={isNoticeExpanded ? "접기" : "펼치기"}
                                            variant="ghost"
                                            size="sm"
                                            onClick={() => setIsNoticeExpanded(v => !v)}
                                        />
                                    </HStack>
                                </div>
                            );
                        })()}

                        {/* Overlay for context menus */}
                        {contextMenuMessageId !== null && (
                            <div style={{ position: "fixed", inset: 0, zIndex: 30 }} onClick={() => setContextMenuMessageId(null)} />
                        )}

                        {/* Messages */}
                        <div
                            ref={messagesContainerRef}
                            {...olderScrollProps}
                            onScroll={() => { handleMessagesScroll(); olderScrollProps.onScroll(); }}
                            style={{ flex: 1, overflowY: "auto", padding: 'var(--spacing-4)', display: "flex", flexDirection: "column", background: C.bgGray, position: "relative" }}
                        >
                            {/* 위로 올리는 동안 "며칠 대화인지" 알려주는 떠 있는 배지 (멈추면 사라진다) */}
                            <ChatScrollDateBadge
                                label={dateBadgeLabel}
                                offsetTop={isJumpedToOlder ? "var(--spacing-10)" : "0px"}
                                listGap="0px"
                            />
                            {/* 검색으로 오래된 구간에 점프해 있는 동안의 안내 — 스크롤 맨 위에 붙어(sticky) 계속 보인다 */}
                            {isJumpedToOlder && (
                                <div style={{ position: "sticky", top: 0, zIndex: 10, display: "flex", justifyContent: "center", marginBottom: 'var(--spacing-1)' }}>
                                    <div style={{ background: C.card, border: `1px solid ${C.border}`, borderRadius: 'var(--radius-full)', boxShadow: 'var(--shadow-low)', padding: "var(--spacing-1) var(--spacing-1) var(--spacing-1) var(--spacing-3)", display: "flex", alignItems: "center", gap: 'var(--spacing-2)' }}>
                                        <Text type="supporting" color="secondary">지난 대화 구간을 보고 있습니다</Text>
                                        <Button label="최신 대화로 돌아가기" variant="secondary" size="sm" onClick={returnToLatestMessages} />
                                    </div>
                                </div>
                            )}
                            {/* 위로 더 올라갈 대화가 있는지 알려주는 줄 — 불러오는 중이면 로딩, 끝이면 시작 안내 */}
                            {!isLoadingMessages && messages.length > 0 && (
                                isLoadingOlder ? (
                                    <div style={{ display: "flex", justifyContent: "center", alignItems: "center", gap: 'var(--spacing-2)', padding: "var(--spacing-2) 0", flexShrink: 0 }}>
                                        <Spinner size="sm" aria-label="이전 대화를 불러오는 중" />
                                        <Text type="supporting" color="secondary">이전 대화를 불러오는 중...</Text>
                                    </div>
                                ) : !hasMoreOlder ? (
                                    <div style={{ display: "flex", justifyContent: "center", padding: "var(--spacing-2) 0", flexShrink: 0 }}>
                                        <Text type="supporting" color="disabled">대화의 시작입니다</Text>
                                    </div>
                                ) : null
                            )}
                            {isLoadingMessages ? (
                                <Loading height="100%" label="메시지를 불러오는 중..." />
                            ) : messages.length === 0 ? (
                                <div style={{ display: "flex", alignItems: "center", justifyContent: "center", height: "100%" }}>
                                    <EmptyState
                                        icon={<Icon icon={FiMessageCircle} size="lg" color="tertiary" />}
                                        title="메시지가 없습니다"
                                    />
                                </div>
                            ) : (
                                buildChatRenderItems(messages).map((item, itemIndex, allItems) => {
                                    // 연달아 온 사진은 한 말풍선(격자)으로 접힌다.
                                    // 대표 메시지는 묶음의 '마지막(가장 최신)' 장 — 시각 표시가 묶음이 끝난 시각이어야 하고,
                                    // 답장·반응·공지 등 메뉴도 이 메시지를 대상으로 삼는다.
                                    const message = item.kind === "photos" ? item.messages[item.messages.length - 1] : item.message;
                                    const photoGroup = item.kind === "photos" ? item.messages : null;
                                    const isMyMessage = message.senderId === userId;
                                    const isSystemMessage = message.type === "SYSTEM";
                                    const showDateSeparator = item.showDateSeparator;
                                    // 아바타와 이름줄은 보낸 사람이 바뀌는 지점에만 그린다(앱과 같은 규칙).
                                    const isGroupStart = item.showSenderHeader;
                                    // 묶음의 '안 읽은 사람 수'는 가장 덜 읽힌 장 기준(최댓값) — 넉넉하게 잡는 쪽이 정직하다.
                                    // 참가자를 아직 못 받아온 장이 하나라도 있으면(null = 모른다) 0으로 눌러 쓰지 않고 그대로 null을 넘긴다.
                                    const groupUnread: number | null = photoGroup
                                        ? photoGroup.reduce<number | null>((acc, m) => {
                                            if (acc === null) return null;
                                            const each = countUnreadReaders(m);
                                            return each === null ? null : Math.max(acc, each);
                                        }, 0)
                                        : countUnreadReaders(message);
                                    const mediaType = chatMediaType(message);

                                    // 간격 규칙: 같은 사람이 이어 보낸 말풍선 사이 4px, 사람이 바뀌거나 날짜·시스템 줄이 끼면 16px.
                                    // 목록 flex gap 하나(12px)로는 묶음이 안 보여서 줄마다 margin-top으로 정한다.
                                    const rowGap = itemIndex === 0 || showDateSeparator
                                        ? 0
                                        : (isGroupStart || isSystemMessage || message.isDeleted ? 'var(--spacing-4)' : 'var(--spacing-1)');
                                    // 시각·읽음 수는 같은 사람이 같은 분에 보낸 묶음의 '마지막' 말풍선에만 붙인다(앱과 같은 규칙)
                                    const nextItem = allItems[itemIndex + 1];
                                    const nextMessage = nextItem ? (nextItem.kind === "photos" ? nextItem.messages[0] : nextItem.message) : null;
                                    const showMeta = !nextItem
                                        || nextItem.showDateSeparator
                                        || nextItem.showSenderHeader
                                        || !nextMessage
                                        || nextMessage.type === "SYSTEM"
                                        || !!nextMessage.isDeleted
                                        || formatMessageTime(nextMessage.createdAt) !== formatMessageTime(message.createdAt);
                                    // 사진·동영상은 말풍선 칸 없이 사진만 둥글게 — 답장 인용이 붙은 건 일반 말풍선 모양을 쓴다
                                    const isMediaOnly = !message.replyToId && (!!photoGroup
                                        || (mediaType === "IMAGE" && !!message.fileUrl)
                                        || (mediaType === "VIDEO" && !!message.fileUrl));

                                    // 구분선에 문구를 표시로 달아 둔다 — 떠 있는 날짜 배지가 이걸 읽는다
                                    const separatorLabel = showDateSeparator ? formatDateSeparator(message.createdAt) : null;
                                    const dateSeparator = separatorLabel ? (
                                        <div style={{ margin: `${itemIndex === 0 ? 0 : 'var(--spacing-4)'} 0 var(--spacing-3)` }} {...chatDateMarkerProps(separatorLabel)}>
                                            <Divider label={separatorLabel} />
                                        </div>
                                    ) : null;

                                    if (isSystemMessage) {
                                        return (
                                            <Fragment key={message.id}>
                                                {dateSeparator}
                                                <div style={{ display: "flex", justifyContent: "center", marginTop: rowGap }}>
                                                    <Text type="supporting" color="secondary">{message.content}</Text>
                                                </div>
                                            </Fragment>
                                        );
                                    }

                                    if (message.isDeleted) {
                                        return (
                                            <Fragment key={message.id}>
                                                {dateSeparator}
                                                <div style={{ display: "flex", justifyContent: isMyMessage ? "flex-end" : "flex-start", padding: "var(--spacing-2) var(--spacing-3)", marginTop: rowGap }}>
                                                    <Text type="supporting" color="secondary">
                                                        삭제된 메시지입니다
                                                    </Text>
                                                </div>
                                            </Fragment>
                                        );
                                    }

                                    return (
                                        <Fragment key={message.id}>
                                            {dateSeparator}
                                            <div
                                                id={`chat-message-${message.id}`}
                                                style={{
                                                    display: "flex", position: "relative", justifyContent: isMyMessage ? "flex-end" : "flex-start", alignItems: "flex-start", gap: 'var(--spacing-2)',
                                                    marginTop: rowGap,
                                                    borderRadius: 'var(--radius-container)',
                                                    transition: "background-color 0.3s ease",
                                                    // 검색 결과에서 찾아온 메시지를 잠깐 배경으로 알려준다
                                                    backgroundColor: highlightedMessageId === message.id ? 'var(--color-background-yellow)' : "transparent",
                                                }}
                                            >
                                                {/* 아바타는 묶음의 첫 메시지에만 그린다. 이어지는 메시지는 같은 폭을
                                                    빈 자리로 차지해 말풍선이 세로로 가지런히 선다. */}
                                                {!isMyMessage && (
                                                    isGroupStart ? (
                                                        <ChatRoomAvatarStack
                                                            roomName={message.senderName || "?"}
                                                            people={[{ userId: message.senderId || '', userName: message.senderName || "?", profileImageUrl: participantAvatarMap.get(message.senderId || '') || undefined }]}
                                                            size={28}
                                                        />
                                                    ) : (
                                                        <div style={{ width: 28, flexShrink: 0 }} aria-hidden />
                                                    )
                                                )}
                                                {/* 넓은 화면에서 말풍선이 채팅 영역의 70%까지 늘어나면 한 줄이 1000px를 넘어
                                                    눈이 줄을 못 따라간다. 특히 답장 미리보기는 한 줄로 그려서 그 줄 길이만큼
                                                    말풍선이 통째로 늘어났다("답장할 때 가로로 너무 길게 나온다").
                                                    읽기 좋은 폭(약 560px)에서 멈춘다 — 좁은 화면에서는 지금까지처럼 70%다. */}
                                                <div style={{ maxWidth: "min(70%, 560px)", display: "flex", flexDirection: "column", alignItems: isMyMessage ? "flex-end" : "flex-start" }}>
                                                    {/* 이름과 직종은 한 문단으로 그린다 — 둘로 나누면 가로폭을 반씩
                                                        나눠 갖느라 "주간보호센터장" 같은 긴 직종이 먼저 잘린다. */}
                                                    {!isMyMessage && isGroupStart && (
                                                        <div style={{ marginBottom: 'var(--spacing-1)' }}>
                                                            <Text type="supporting" weight="medium" color="secondary">
                                                                {message.senderName}
                                                                {message.senderPosition ? ` (${message.senderPosition})` : ""}
                                                            </Text>
                                                        </div>
                                                    )}
                                                    <div
                                                        className="carev-chat-msgrow"
                                                        // 메뉴는 말풍선이 아니라 이 줄(말풍선+시간) 옆에 붙인다 — 시간·안읽음 숫자를 덮지 않게
                                                        ref={(el) => { if (message.id === contextMenuMessageId) contextMenuAnchorRef.current = el; }}
                                                        style={{ display: "flex", alignItems: "flex-end", gap: 'var(--spacing-2)', maxWidth: "100%" }}
                                                    >
                                                        {isMyMessage && isLocalOnly(message) ? (
                                                            // 서버에 아직 없는 말풍선 — 옵션 메뉴 대신 전송 상태를 보여준다.
                                                            // 실패는 아이콘만으로는 부족하다: 다시 타이핑하지 않고 그 자리에서 보낼 수 있어야 한다.
                                                            message.sendingStatus === "failed" ? (
                                                                <div style={{ display: "flex", flexDirection: "column", alignItems: "flex-end", gap: 'var(--spacing-0-5)' }}>
                                                                    <Text type="supporting" color="secondary">전송 실패</Text>
                                                                    <div style={{ display: "flex", gap: 'var(--spacing-1)' }}>
                                                                        <Button label="다시 보내기" variant="secondary" size="sm" onClick={() => retry(message.clientMessageId!)} />
                                                                        <Button label="삭제" variant="ghost" size="sm" onClick={() => discard(message.clientMessageId!)} />
                                                                    </div>
                                                                </div>
                                                            ) : (
                                                                <Text type="supporting" color="secondary">전송 중…</Text>
                                                            )
                                                        ) : isMyMessage && (
                                                            <>
                                                                {/* 롱프레스·우클릭의 유일한 대안 — 키보드로 답장/공지 메뉴에 닿을 수 있어야 한다 */}
                                                                {/* 평소엔 숨어 있다가 마우스를 올리거나 키보드 포커스가 오면 나타난다.
                                                                    아주 지워버리면 꾹 누르기·우클릭을 못 하는 키보드 사용자가
                                                                    답장·리액션·공지등록에 닿을 방법이 없어진다. */}
                                                                <span className="carev-chat-msgactions">
                                                                    <IconButton
                                                                        label="메시지 옵션"
                                                                        variant="ghost"
                                                                        size="sm"
                                                                        icon={<Icon icon="moreHorizontal" size="sm" />}
                                                                        onClick={() => setContextMenuMessageId(contextMenuMessageId === message.id ? null : message.id)}
                                                                    />
                                                                </span>
                                                                {showMeta && <MessageMeta unread={groupUnread} time={formatMessageTime(message.createdAt)} align="end" />}
                                                            </>
                                                        )}
                                                        <div
                                                            className={isMyMessage ? "carev-selection-on-accent" : undefined}
                                                            style={{
                                                                position: "relative",
                                                                // flex 항목의 min-width 기본값은 auto라, 한 줄로 그리는 답장 인용문의
                                                                // 폭이 곧 말풍선의 최소 폭이 된다 — 부모의 560px 상한을 그대로 뚫고 나갔다.
                                                                // 0으로 풀어야 인용문이 줄임표로 잘리고 말풍선은 상한 안에 머문다.
                                                                minWidth: 0,
                                                                maxWidth: "100%",
                                                                padding: isMediaOnly ? 0 : "var(--spacing-2) var(--spacing-3)",
                                                                // 전송 중은 옅게 — 서버가 받은 것과 구분된다
                                                                opacity: message.sendingStatus === "sending" ? 0.6 : 1,
                                                                ...(isMediaOnly
                                                                    // 사진·동영상: padding 0, 테두리·바탕 없음, 모서리 16 — 사진 자체가 경계다
                                                                    ? { background: "transparent", overflow: "hidden", borderRadius: 'var(--radius-container)' }
                                                                    : isMyMessage
                                                                    // 저대비로 기각된 하드코딩 색 대신 테마 accent 토큰 사용 (AA 대비 확보)
                                                                    ? { background: C.accent, color: 'var(--color-on-accent)', borderRadius: 'var(--radius-container) var(--radius-inner) var(--radius-container) var(--radius-container)' }
                                                                    : { background: C.card, border: `1px solid ${C.border}`, color: C.gray900, borderRadius: 'var(--radius-inner) var(--radius-container) var(--radius-container) var(--radius-container)' }),
                                                            }}
                                                            onTouchStart={() => {
                                                                longPressTimerRef2.current = setTimeout(() => setContextMenuMessageId(message.id), 500);
                                                            }}
                                                            onTouchEnd={() => {
                                                                if (longPressTimerRef2.current) { clearTimeout(longPressTimerRef2.current); longPressTimerRef2.current = null; }
                                                            }}
                                                            onTouchCancel={() => {
                                                                if (longPressTimerRef2.current) { clearTimeout(longPressTimerRef2.current); longPressTimerRef2.current = null; }
                                                            }}
                                                            onContextMenu={(e) => { e.preventDefault(); if (!isLocalOnly(message)) setContextMenuMessageId(message.id); }}
                                                        >
                                                            {/* 답글 원본 미리보기 — 누르면 그 원본으로 이동한다 (카톡과 같은 동작).
                                                                긴 글은 3줄에서 "..."으로 줄인다(2026-11-28 숲속 요청 — 통째로 끌려와 말풍선이 커졌다).
                                                                전체는 눌러서 원본으로 가서 본다. */}
                                                            {message.replyToId && (
                                                                <button
                                                                    type="button"
                                                                    onClick={(e) => { e.stopPropagation(); jumpToMessageId(message.replyToId!); }}
                                                                    title="원본 메시지로 이동"
                                                                    style={{
                                                                        appearance: "none",
                                                                        border: "none",
                                                                        font: "inherit",
                                                                        textAlign: "left",
                                                                        width: "100%",
                                                                        cursor: "pointer",
                                                                        fontSize: 'var(--font-size-sm)',
                                                                        padding: "var(--spacing-1) var(--spacing-2)",
                                                                        marginBottom: 'var(--spacing-1-5)',
                                                                        borderRadius: 'var(--radius-inner)',
                                                                        borderLeft: isMyMessage ? "2px solid rgba(255,255,255,0.6)" : `2px solid ${C.gray300}`,
                                                                        background: isMyMessage ? "rgba(255,255,255,0.18)" : C.bgGray,
                                                                        color: isMyMessage ? "rgba(255,255,255,0.9)" : C.gray500,
                                                                    }}
                                                                >
                                                                    <div style={{ fontWeight: 'var(--font-weight-semibold)' }}>{message.replyToSenderName}</div>
                                                                    {/* 인용은 3줄까지만 — 긴 글을 통째로 끌고 오지 않는다. 전체는 눌러서 원본으로 간다 */}
                                                                    <div className="carev-keep-all carev-reply-clamp-3" style={{ opacity: 0.8 }}>
                                                                        {/* 동영상은 저장된 type이 FILE이라 파생 필드(replyToMediaType)로만 구분된다 */}
                                                                        {message.replyToMediaType === "VIDEO" ? <ChatAttachmentLabel kind="VIDEO">동영상</ChatAttachmentLabel>
                                                                            : message.replyToType === "IMAGE" || message.replyToMediaType === "IMAGE" ? <ChatAttachmentLabel kind="IMAGE">사진</ChatAttachmentLabel>
                                                                                : message.replyToType === "FILE" ? <ChatAttachmentLabel kind="FILE">파일</ChatAttachmentLabel> : message.replyToContent}
                                                                    </div>
                                                                </button>
                                                            )}

                                                            {photoGroup ? (
                                                                // 연달아 온 사진 묶음 — 격자로 그리고, 누르면 그 묶음 안에서 좌우로 넘길 수 있다
                                                                <ChatPhotoGroup
                                                                    messages={photoGroup}
                                                                    maxWidth={360}
                                                                    onOpen={(openIndex) => setImagePreview({
                                                                        items: photoGroup.map(m => ({ fileUrl: m.fileUrl!, fileName: m.fileName || "이미지" })),
                                                                        index: openIndex,
                                                                    })}
                                                                />
                                                            ) : mediaType === "IMAGE" && message.fileUrl ? (
                                                                // img는 네이티브로 포커스를 못 받으므로 button으로 감싸 키보드로도 크게 보기를 열 수 있게 한다
                                                                <button
                                                                    type="button"
                                                                    onClick={() => setImagePreview({ items: [{ fileUrl: message.fileUrl!, fileName: message.fileName || "이미지" }], index: 0 })}
                                                                    aria-label={`${message.fileName || "이미지"} 크게 보기`}
                                                                    style={{ background: "none", border: "none", padding: 0, cursor: "pointer", display: "block" }}
                                                                >
                                                                    <ChatImage
                                                                        className="carev-chat-image"
                                                                        src={chatListImageUrl(message)}
                                                                        alt={message.fileName || "이미지"}
                                                                        style={{ display: "block", maxWidth: "100%", maxHeight: 240, borderRadius: 'var(--radius-container)' }}
                                                                    />
                                                                </button>
                                                            ) : mediaType === "VIDEO" && message.fileUrl ? (
                                                                <ChatVideoBubble
                                                                    fileUrl={message.fileUrl}
                                                                    fileName={message.fileName || message.content}
                                                                    posterUrl={message.thumbnailUrl}
                                                                    maxHeight={240}
                                                                />
                                                            ) : message.type === "FILE" && message.fileUrl ? (
                                                                // 문서는 새 탭으로 내보내지 않고 화면 안에서 바로 연다
                                                                <ChatFileCard
                                                                    name={message.fileName || message.content || "파일"}
                                                                    isMine={isMyMessage}
                                                                    onOpen={() => {
                                                                        if (isViewableDocument(message.fileName)) {
                                                                            setViewerFile({ fileUrl: message.fileUrl!, fileName: message.fileName || "문서" });
                                                                        } else {
                                                                            window.open(message.fileUrl, "_blank", "noopener");
                                                                        }
                                                                    }}
                                                                />
                                                            ) : (
                                                                <span className="carev-keep-all" style={{ fontSize: 'var(--font-size-base)', lineHeight: 'var(--text-body-leading)', whiteSpace: "pre-wrap", color: "inherit" }}>
                                                                    <ChatMessageText content={message.content} isMyMessage={isMyMessage} />
                                                                    {/* 고쳐진 대화라는 사실은 기록으로 남아야 한다 — 말풍선 색이 달라도 읽히도록
                                                                        글자색은 말풍선 글자색을 물려받고 흐리기만 한다 */}
                                                                    {message.editedAt && (
                                                                        <span style={{ marginLeft: 'var(--spacing-1)', fontSize: 'var(--font-size-sm)', opacity: 0.8, color: "inherit" }}>
                                                                            수정됨
                                                                        </span>
                                                                    )}
                                                                </span>
                                                            )}
                                                            {/* 팀 호출이 만든 업무 — 담당·완료를 말풍선 안 띠에서 바로 다룬다 */}
                                                            {message.task && !message.isDeleted && (
                                                                <ChatTaskStrip
                                                                    message={message}
                                                                    isMine={isMyMessage}
                                                                    participants={assignPeople}
                                                                    myId={userId || ""}
                                                                    onUpdated={(updated: ChatMessage) => setMessages((prev) => applyTaskUpdate(prev, updated))}
                                                                    onError={(msg) => onNotification(msg, "error")}
                                                                />
                                                            )}
                                                        </div>
                                                        {!isMyMessage && (
                                                            <>
                                                                {showMeta && <MessageMeta unread={groupUnread} time={formatMessageTime(message.createdAt)} align="start" />}
                                                                {/* 평소엔 숨어 있다가 마우스를 올리거나 키보드 포커스가 오면 나타난다.
                                                                    아주 지워버리면 꾹 누르기·우클릭을 못 하는 키보드 사용자가
                                                                    답장·리액션·공지등록에 닿을 방법이 없어진다. */}
                                                                <span className="carev-chat-msgactions">
                                                                    <IconButton
                                                                        label="메시지 옵션"
                                                                        variant="ghost"
                                                                        size="sm"
                                                                        icon={<Icon icon="moreHorizontal" size="sm" />}
                                                                        onClick={() => setContextMenuMessageId(contextMenuMessageId === message.id ? null : message.id)}
                                                                    />
                                                                </span>
                                                            </>
                                                        )}
                                                    </div>

                                                    {/* 리액션 표시 — 흰 배경 알약으로 감싸고, 내가 단 반응은 브랜드색으로 강조한다.
                                                        여러 개면 줄바꿈되도록 flexWrap을 둔다. */}
                                                    {message.reactions && message.reactions.length > 0 && (
                                                        <div style={{ display: "flex", flexWrap: "wrap", gap: 'var(--spacing-1)', marginTop: 'var(--spacing-1)' }}>
                                                            {message.reactions.map((reaction) => (
                                                                <button
                                                                    key={reaction.emoji}
                                                                    type="button"
                                                                    className="carev-reaction-badge"
                                                                    title={reaction.userNames?.join(", ")}
                                                                    onClick={() => handleToggleReaction(message.id, reaction.emoji)}
                                                                    style={{
                                                                        display: "inline-flex",
                                                                        alignItems: "center",
                                                                        gap: 'var(--spacing-1)',
                                                                        minHeight: 24,
                                                                        padding: "2px var(--spacing-2)",
                                                                        borderRadius: 'var(--radius-full)',
                                                                        fontSize: 'var(--font-size-base)',
                                                                        lineHeight: 1.4,
                                                                        cursor: "pointer",
                                                                        background: reaction.myReaction ? 'var(--color-accent-muted)' : 'var(--color-background-surface)',
                                                                        border: reaction.myReaction ? '1px solid var(--color-accent)' : '1px solid var(--color-border)',
                                                                        color: reaction.myReaction ? 'var(--color-text-accent, var(--color-accent))' : 'var(--color-text-primary)',
                                                                    }}
                                                                >
                                                                    <span>{reaction.emoji}</span>
                                                                    <Text as="span" type="supporting" weight="medium" color="inherit">{reaction.count}</Text>
                                                                </button>
                                                            ))}
                                                        </div>
                                                    )}

                                                    {/* 롱프레스 메뉴 — 말풍선 옆(내 메시지=왼쪽, 상대=오른쪽)에 뜨고,
                                                        자리가 없으면 아래, 아래도 모자라면 통째로 들어갈 때만 위. 대상 글은 덮지 않는다. [[useMessageMenuPosition]] */}
                                                    {contextMenuMessageId === message.id && (
                                                        <div ref={contextMenuElRef} style={contextMenuStyle}>
                                                            <div style={{ background: C.card, borderRadius: 'var(--radius-element)', boxShadow: 'var(--shadow-high)', border: `1px solid ${C.border}`, overflow: "hidden" }}>
                                                                <div style={{ padding: "var(--spacing-1-5) var(--spacing-2)", borderBottom: `1px solid ${C.border}` }}>
                                                                    <HStack gap={0.5}>
                                                                        {QUICK_EMOJIS.map((emoji) => (
                                                                            <IconButton
                                                                                key={emoji}
                                                                                label={`${emoji} 반응`}
                                                                                variant="ghost"
                                                                                size="sm"
                                                                                icon={<span>{emoji}</span>}
                                                                                onClick={() => handleToggleReaction(message.id, emoji)}
                                                                            />
                                                                        ))}
                                                                    </HStack>
                                                                </div>
                                                                <Button
                                                                    label="답장"
                                                                    variant="ghost"
                                                                    size="sm"
                                                                    icon={<Icon icon={FiCornerUpLeft} size="sm" />}
                                                                    onClick={() => { setReplyTo(message); setContextMenuMessageId(null); }}
                                                                    style={{ width: "100%", justifyContent: "flex-start" }}
                                                                />
                                                                <Button
                                                                    label="공지로 등록"
                                                                    variant="ghost"
                                                                    size="sm"
                                                                    icon={<Icon icon={IconPin} size="sm" />}
                                                                    isLoading={isUpdatingNotice}
                                                                    onClick={() => changeNotice(message.id)}
                                                                    style={{ width: "100%", justifyContent: "flex-start" }}
                                                                />
                                                                {/* 메시지 내용을 제목 초기값으로 넘겨 일정 등록 다이얼로그를 연다 — 제목은 그 안에서 자유롭게 수정 가능 */}
                                                                {!message.isDeleted && (
                                                                    <Button
                                                                        label="일정 등록"
                                                                        variant="ghost"
                                                                        size="sm"
                                                                        icon={<Icon icon={FiCalendar} size="sm" />}
                                                                        onClick={() => { setScheduleSourceMessage(message); setContextMenuMessageId(null); }}
                                                                        style={{ width: "100%", justifyContent: "flex-start" }}
                                                                    />
                                                                )}
                                                                {/* 팀 호출은 알림일 뿐 — 업무로 올리고 싶을 때 보낸 뒤에도 고른다 */}
                                                                {canMakeTask(message, { myId: userId, isAdmin: isAdminSession() }) && (
                                                                    <Button
                                                                        label="업무로 만들기"
                                                                        variant="ghost"
                                                                        size="sm"
                                                                        icon={<Icon icon={FiCheckSquare} size="sm" />}
                                                                        isLoading={makingTaskId === message.id}
                                                                        onClick={() => { setMakeTaskTarget(message); setContextMenuMessageId(null); }}
                                                                        style={{ width: "100%", justifyContent: "flex-start" }}
                                                                    />
                                                                )}
                                                                {/* 수정은 내가 보낸 '글' 메시지만. 사진·파일은 고칠 내용이 없고,
                                                                    지워진 메시지는 되살리는 일이 되므로 대상이 아니다. */}
                                                                {isMyMessage && !message.isDeleted && message.type === "TEXT" && (
                                                                    <Button
                                                                        label="수정"
                                                                        variant="ghost"
                                                                        size="sm"
                                                                        icon={<Icon icon={FiEdit2} size="sm" />}
                                                                        onClick={() => startEditingMessage(message)}
                                                                        style={{ width: "100%", justifyContent: "flex-start" }}
                                                                    />
                                                                )}
                                                                {/* 삭제는 내가 보낸 것만. 지우면 그 자리에 '삭제된 메시지입니다'가 남는다 */}
                                                                {isMyMessage && !message.isDeleted && (
                                                                    pendingDeleteMessageId === message.id ? (
                                                                        <div style={{ padding: 'var(--spacing-2)', borderTop: `1px solid ${C.border}` }}>
                                                                            <VStack gap={1.5} align="start">
                                                                                <Text type="supporting" color="secondary">
                                                                                    상대에게는 &lsquo;삭제된 메시지입니다&rsquo;로 남습니다
                                                                                </Text>
                                                                                <HStack gap={1}>
                                                                                    <Button
                                                                                        label="삭제할게요"
                                                                                        variant="destructive"
                                                                                        size="sm"
                                                                                        onClick={() => handleDeleteMessage(message.id)}
                                                                                    />
                                                                                    <Button
                                                                                        label="그대로 두기"
                                                                                        variant="secondary"
                                                                                        size="sm"
                                                                                        onClick={() => setPendingDeleteMessageId(null)}
                                                                                    />
                                                                                </HStack>
                                                                            </VStack>
                                                                        </div>
                                                                    ) : (
                                                                        <Button
                                                                            label="삭제"
                                                                            variant="ghost"
                                                                            size="sm"
                                                                            icon={<Icon icon={FiTrash2} size="sm" color="error" />}
                                                                            onClick={() => setPendingDeleteMessageId(message.id)}
                                                                            style={{ width: "100%", justifyContent: "flex-start" }}
                                                                        />
                                                                    )
                                                                )}
                                                            </div>
                                                        </div>
                                                    )}
                                                </div>
                                            </div>
                                        </Fragment>
                                    );
                                })
                            )}
                            <div ref={messagesEndRef} />
                            {/* 맨 아래로 돌아가는 버튼 — 스크롤 컨테이너 하단에 붙어(sticky) 늘 보이는 자리에 뜬다.
                                위쪽 대화를 읽는 중이면 늘 보이고, 그 사이 새 메시지가 왔으면 문구가 바뀐다.
                                (자동으로 따라 내려가지 않으므로 돌아갈 길은 항상 열어 둔다) */}
                            {(showNewMessageBadge || isAwayFromBottom) && (
                                <div style={{ position: "sticky", bottom: 'var(--spacing-1)', display: "flex", justifyContent: "center", pointerEvents: "none" }}>
                                    <div style={{ pointerEvents: "auto" }}>
                                        <Button
                                            label={showNewMessageBadge ? "새 메시지 ↓" : "맨 아래로 ↓"}
                                            variant={showNewMessageBadge ? "primary" : "secondary"}
                                            size="sm"
                                            onClick={scrollToBottom}
                                        />
                                    </div>
                                </div>
                            )}
                        </div>

                        {makeTaskTarget && (
                            <MakeTaskDialog
                                preview={makeTaskTarget.content}
                                busy={makingTaskId === makeTaskTarget.id}
                                onClose={() => setMakeTaskTarget(null)}
                                onSubmit={(due) => void makeTask(makeTaskTarget, due)}
                            />
                        )}

                        {/* 업무로 등록 — 초안에 이 방의 팀 호출이 있을 때만 */}
                        {draftHasTeam && !editingMessage && <ChatAsTaskChip on={asTask} onToggle={() => setAsTask((v) => !v)} due={taskDue} onDueChange={setTaskDue} />}

                        {/* 답글 미리보기 바 */}
                        {replyTo && (
                            <div style={{ padding: "var(--spacing-2) var(--spacing-4)", borderTop: `1px solid ${C.border}`, background: C.bgGray, display: "flex", alignItems: "center", gap: 'var(--spacing-2)' }}>
                                <div style={{ flex: 1, minWidth: 0, borderLeft: `2px solid ${C.accent}`, paddingLeft: 'var(--spacing-2)' }}>
                                    <div>
                                        <Text type="supporting" weight="semibold" color="accent" maxLines={1}>{replyTo.senderName}</Text>
                                    </div>
                                    <div>
                                        <Text type="supporting" maxLines={2}>
                                            {chatMediaType(replyTo) === "IMAGE" ? <ChatAttachmentLabel kind="IMAGE">사진</ChatAttachmentLabel> : chatMediaType(replyTo) === "VIDEO" ? <ChatAttachmentLabel kind="VIDEO">동영상</ChatAttachmentLabel> : replyTo.type === "FILE" ? <ChatAttachmentLabel kind="FILE">파일</ChatAttachmentLabel> : replyTo.content}
                                        </Text>
                                    </div>
                                </div>
                                <IconButton
                                    label="답장 취소"
                                    variant="ghost"
                                    size="sm"
                                    icon={<Icon icon="close" />}
                                    onClick={() => setReplyTo(null)}
                                />
                            </div>
                        )}

                        {/* 수정 중 안내 — 지금 입력창에 있는 글이 '새 메시지'가 아니라
                            '이미 보낸 메시지를 고치는 중'임을 분명히 알린다 */}
                        {editingMessage && (
                            <div style={{ padding: "var(--spacing-2) var(--spacing-4)", borderTop: `1px solid ${C.border}`, background: C.bgGray, display: "flex", alignItems: "center", gap: 'var(--spacing-2)' }}>
                                <Icon icon={FiEdit2} size="sm" color="accent" />
                                <div style={{ flex: 1, minWidth: 0, borderLeft: `2px solid ${C.accent}`, paddingLeft: 'var(--spacing-2)' }}>
                                    <div>
                                        <Text type="supporting" weight="semibold" color="accent" maxLines={1}>메시지 수정 중</Text>
                                    </div>
                                    <div>
                                        <Text type="supporting" maxLines={1}>{editingMessage.content}</Text>
                                    </div>
                                </div>
                                <Button
                                    label="취소"
                                    variant="secondary"
                                    size="sm"
                                    onClick={cancelEditingMessage}
                                />
                            </div>
                        )}

                        {/* Input Area */}
                        <div className="carev-chat-composer" style={{ padding: 'var(--spacing-4)', borderTop: `1px solid ${C.border}`, position: "relative" }}>
                            {/* @호출 추천 — 입력창 바로 위에 띄운다. 팀(N명) · 직원 · 어르신 세 묶음 */}
                            {mentionSections && mentionFlat.length > 0 && (() => {
                                let n = -1;
                                return (
                                    <div className="carev-mention-picker" role="listbox" aria-label="호출할 대상">
                                        {mentionSections.teams.length > 0 && <div className="carev-mention-picker-head">팀</div>}
                                        {mentionSections.teams.map((t) => {
                                            n += 1;
                                            return (
                                                <button key={`team-${t.name}`} type="button" role="option" aria-selected={n === mentionActive}
                                                    className="carev-mention-picker-row" data-active={n === mentionActive}
                                                    onClick={() => applyMention(t.name)}>
                                                    <span className="carev-mention" data-kind="team"><svg className="carev-mention-icon" viewBox="0 0 16 16" aria-hidden="true" fill="currentColor"><circle cx="5.5" cy="5" r="2.3" /><circle cx="11" cy="5.6" r="1.9" opacity="0.75" /><path d="M1 13c0-2.5 2-4 4.5-4S10 10.5 10 13z" /><path d="M10.6 9.3c2.4-.2 4.4 1 4.4 3.7h-3.7c0-1.5-.3-2.6-.7-3.7z" opacity="0.75" /></svg>@{t.name}</span>
                                                    <Text type="supporting" color="secondary">{t.count}명</Text>
                                                </button>
                                            );
                                        })}
                                        {mentionSections.members.length > 0 && <div className="carev-mention-picker-head">직원</div>}
                                        {mentionSections.members.map((p) => {
                                            n += 1;
                                            const full = participants.find((x) => x.userId === p.userId);
                                            return (
                                                <button key={p.userId} type="button" role="option" aria-selected={n === mentionActive}
                                                    className="carev-mention-picker-row" data-active={n === mentionActive}
                                                    onClick={() => applyMention(p.userName)}>
                                                    <Avatar name={p.userName} src={full?.profileImageUrl} size="small" />
                                                    <Text type="supporting" color="primary">{p.userName}</Text>
                                                    {p.position && <Text type="supporting" color="secondary">{p.position}</Text>}
                                                </button>
                                            );
                                        })}
                                        {mentionSections.elders.length > 0 && <div className="carev-mention-picker-head">어르신</div>}
                                        {mentionSections.elders.map((el) => {
                                            n += 1;
                                            return (
                                                <button key={`elder-${el.id}`} type="button" role="option" aria-selected={n === mentionActive}
                                                    className="carev-mention-picker-row" data-active={n === mentionActive}
                                                    onClick={() => applyMention(el.name)}>
                                                    <span className="carev-mention" data-kind="elder">@{el.name}</span>
                                                </button>
                                            );
                                        })}
                                    </div>
                                );
                            })()}
                            <div style={{ display: "flex", gap: 'var(--spacing-2)', alignItems: "flex-start" }}>
                                {/* 파일·사진 첨부 — 숨은 input을 아이콘 버튼으로 대신 연다 */}
                                <input
                                    ref={fileInputRef}
                                    type="file"
                                    multiple
                                    onChange={handleFilePick}
                                    style={{ display: "none" }}
                                />
                                <IconButton
                                    label="파일 첨부"
                                    tooltip="사진·파일 보내기"
                                    variant="ghost"
                                    icon={<Icon icon={FiPaperclip} />}
                                    isLoading={isUploadingFile}
                                    isDisabled={isUploadingFile}
                                    onClick={() => fileInputRef.current?.click()}
                                />
                                {/*
                                  Astryx TextArea는 onKeyDown을 지원하지 않아(docs.mjs 확인) 래퍼 div에 건다 —
                                  keydown은 textarea에서 이 div까지 그대로 버블링된다.
                                  줄 수(rows)는 입력된 줄바꿈 수만큼 최대 5줄까지 늘어난다.
                                */}
                                <div style={{ flex: 1 }} onKeyDown={handleKeyDown}>
                                    <TextArea
                                        label="메시지 입력"
                                        isLabelHidden
                                        value={messageInput}
                                        onChange={handleMessageInputChange}
                                        rows={Math.min(5, Math.max(1, messageInput.split("\n").length))}
                                        placeholder={
                                            editingMessage ? "메시지를 고친 뒤 저장하세요 (Shift+Enter로 줄바꿈)"
                                                : isUploadingFile ? "파일을 보내는 중..."
                                                : replyTo ? `${replyTo.senderName}에게 답장... (Shift+Enter로 줄바꿈)`
                                                : "메시지 입력"
                                        }
                                        isDisabled={isUploadingFile || isSavingEdit}
                                    />
                                </div>
                                <Button
                                    label={editingMessage ? (isSavingEdit ? "저장 중..." : "저장") : "전송"}
                                    variant="primary"
                                    onClick={sendMessage}
                                    isDisabled={!messageInput.trim() || isUploadingFile || isSavingEdit}
                                    isLoading={isSavingEdit}
                                />
                            </div>
                            <div className="carev-chat-hint" style={{ paddingTop: 'var(--spacing-1)' }}>
                                <Text type="supporting" color="secondary">
                                    Shift+Enter로 줄바꿈 · 사진은 붙여넣기·끌어놓기로도 보낼 수 있어요
                                </Text>
                            </div>
                        </div>

                    </>
                ) : (
                    <div style={{ display: "flex", alignItems: "center", justifyContent: "center", height: "100%" }}>
                        <EmptyState
                            icon={<Icon icon={FiMessageCircle} size="lg" color="secondary" />}
                            title="채팅방을 선택하세요"
                            description="왼쪽 목록에서 대화를 고르면 여기에 나타납니다."
                            actions={isAdmin ? (
                                <Button label="새 대화" variant="primary" size="sm" onClick={() => setShowCreateModal(true)} />
                            ) : undefined}
                        />
                    </div>
                )}
            </div>
            {/* Info Drawer */}
            {selectedRoom && showDrawer && (
                <div
                    ref={drawerRef}
                    role="complementary"
                    aria-label="채팅방 정보"
                    className="carev-chat-info-drawer"
                    data-chat-info-drawer
                    tabIndex={-1}
                    style={{ background: C.card, display: "flex", flexDirection: "column", outline: "none" }}
                >
                    {/* Drawer Header */}
                    <div className={subheaderClass} style={{ ...subheaderStyle, padding: 'var(--spacing-4)', display: "flex", alignItems: "center", justifyContent: "space-between" }}>
                        <Text type="large" weight="semibold" color="accent">채팅방 정보</Text>
                        <IconButton
                            label="닫기"
                            variant="ghost"
                            icon={<Icon icon="close" />}
                            onClick={() => setShowDrawer(false)}
                        />
                    </div>

                    <div style={{ flex: 1, overflowY: "auto" }}>
                        {/* 참여자 */}
                        <div style={{ padding: 'var(--spacing-4)', borderBottom: `1px solid ${C.border}` }}>
                            <div style={{ marginBottom: 'var(--spacing-3)' }}>
                                <HStack gap={2} vAlign="center" hAlign="between">
                                    <Text type="label" weight="semibold">
                                        참여자 ({participants.length}명)
                                    </Text>
                                    <Button
                                        label="초대"
                                        variant="secondary"
                                        size="sm"
                                        onClick={() => { setInviteIds([]); setShowInviteModal(true); }}
                                    />
                                </HStack>
                            </div>
                            {isLoadingParticipants ? (
                                <Loading size="inline" label="참여자를 불러오는 중..." />
                            ) : participants.length > 0 ? (
                                <VStack gap={1}>
                                    {participants.map((p, i) => (
                                        <Item
                                            key={p.userId || i}
                                            density="compact"
                                            startContent={<Avatar src={p.profileImageUrl || undefined} name={p.userName} size="small" />}
                                            label={p.userName}
                                        />
                                    ))}
                                </VStack>
                            ) : (
                                <div style={{ textAlign: "center", padding: "var(--spacing-4) 0" }}>
                                    <Text type="supporting">참여자 정보를 불러올 수 없습니다</Text>
                                </div>
                            )}
                        </div>

                        {/* 사진 */}
                        <div style={{ padding: 'var(--spacing-4)', borderBottom: `1px solid ${C.border}` }}>
                            {/* 여기는 지금 불러온 대화 안의 것만 보인다 — 방 전체는 '모두 보기'(파일 모아보기)에서 찾는다 */}
                            <div style={{ marginBottom: 'var(--spacing-3)', display: "flex", alignItems: "center", justifyContent: "space-between", gap: 'var(--spacing-2)' }}>
                                <Text type="label" weight="semibold">
                                    사진 ({drawerImageMessages.length})
                                </Text>
                                <Button size="sm" variant="ghost" label="모두 보기" onClick={() => { setShowDrawer(false); setSidePanel('files'); }} />
                            </div>
                            {drawerImageMessages.length > 0 ? (
                                <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 'var(--spacing-2)' }}>
                                    {drawerImageMessages.map(m => (
                                        <button
                                            key={m.id}
                                            type="button"
                                            onClick={() => {
                                                // 말풍선과 같은 확대 보기 — 방 안 사진 전체를 좌우로 넘긴다
                                                const items = drawerImageMessages.map(im => ({ fileUrl: im.fileUrl!, fileName: im.fileName || "이미지" }));
                                                setImagePreview({ items, index: Math.max(0, drawerImageMessages.findIndex(im => im.id === m.id)) });
                                            }}
                                            aria-label={`${m.fileName || "사진"} 크게 보기`}
                                            style={{ background: "none", border: "none", padding: 0, cursor: "pointer", display: "block", width: "100%" }}
                                        >
                                            <ChatImage
                                                src={chatListImageUrl(m)}
                                                alt={m.fileName || "사진"}
                                                className="carev-chat-photo"
                                                style={{ width: "100%", aspectRatio: "1 / 1", objectFit: "cover", borderRadius: 'var(--radius-inner)' }}
                                            />
                                        </button>
                                    ))}
                                </div>
                            ) : (
                                <div style={{ textAlign: "center", padding: "var(--spacing-4) 0" }}>
                                    <Text type="supporting">공유된 사진이 없습니다</Text>
                                </div>
                            )}
                        </div>

                        {/* 파일 */}
                        <div style={{ padding: 'var(--spacing-4)', borderBottom: `1px solid ${C.border}` }}>
                            {/* 여기는 지금 불러온 대화 안의 것만 보인다 — 방 전체는 '모두 보기'(파일 모아보기)에서 찾는다 */}
                            <div style={{ marginBottom: 'var(--spacing-3)', display: "flex", alignItems: "center", justifyContent: "space-between", gap: 'var(--spacing-2)' }}>
                                <Text type="label" weight="semibold">
                                    파일 ({drawerFileMessages.length})
                                </Text>
                                <Button size="sm" variant="ghost" label="모두 보기" onClick={() => { setShowDrawer(false); setSidePanel('files'); }} />
                            </div>
                            {drawerFileMessages.length > 0 ? (
                                <VStack gap={1}>
                                    {drawerFileMessages.map(m => (
                                        <Item
                                            key={m.id}
                                            // 보이는 문서는 뷰어로, 동영상·그 밖은 새 탭 (파일 패널과 같은 규칙)
                                            {...(isViewableDocument(m.fileName)
                                                ? { onClick: () => setViewerFile({ fileUrl: m.fileUrl!, fileName: m.fileName || "문서" }) }
                                                : { href: m.fileUrl!, target: "_blank", rel: "noopener noreferrer" })}
                                            density="compact"
                                            startContent={<Icon icon={chatMediaType(m) === "VIDEO" ? FiVideo : FiPaperclip} size="sm" color="secondary" />}
                                            label={chatAttachmentLabel(m)}
                                            labelLines={1}
                                            description={<Text type="supporting">{formatMessageTime(m.createdAt)}</Text>}
                                        />
                                    ))}
                                </VStack>
                            ) : (
                                <div style={{ textAlign: "center", padding: "var(--spacing-4) 0" }}>
                                    <Text type="supporting">공유된 파일이 없습니다</Text>
                                </div>
                            )}
                        </div>

                        {/* 삭제는 헤더 더보기(⋯) 메뉴로 옮겼다 — 앱과 같은 자리에서 찾도록 */}
                    </div>
                </div>
            )}
            </div>

            {/* Create Room Modal */}
            <Dialog
                isOpen={showCreateModal}
                onOpenChange={(open) => { if (!open) closeCreateModal(); }}
                purpose="form"
                width={480}
            >
                <Layout
                    header={
                        <DialogHeader
                            title="새 채팅방 만들기"
                            onOpenChange={(open) => { if (!open) closeCreateModal(); }}
                        />
                    }
                    content={
                        <LayoutContent>
                            <VStack gap={4}>
                                <TextInput
                                    label="채팅방 이름"
                                    type="text"
                                    value={newRoomName}
                                    onChange={(value) => setNewRoomName(value)}
                                    placeholder="채팅방 이름을 입력하세요"
                                    isRequired
                                />
                                <TextArea
                                    label="설명"
                                    value={newRoomDescription}
                                    onChange={(value) => setNewRoomDescription(value)}
                                    placeholder="채팅방 설명을 입력하세요"
                                    rows={3}
                                    isOptional
                                />
                                <ChatMemberPicker
                                    members={sortedMembers}
                                    onlineUserIds={onlineUserIds}
                                    selectedIds={newRoomParticipantIds}
                                    onToggle={toggleNewRoomParticipant}
                                />
                                <Text type="supporting">
                                    지금 고르지 않아도 방을 만든 뒤 채팅방 정보에서 부를 수 있습니다.
                                </Text>
                            </VStack>
                        </LayoutContent>
                    }
                    footer={
                        <LayoutFooter hasDivider>
                            <HStack gap={2} hAlign="end">
                                <Button
                                    label="취소"
                                    variant="ghost"
                                    onClick={closeCreateModal}
                                    isDisabled={isCreatingRoom}
                                />
                                <Button
                                    label={isCreatingRoom ? "만드는 중..." : "생성"}
                                    variant="primary"
                                    onClick={createRoom}
                                    isLoading={isCreatingRoom}
                                    isDisabled={!newRoomName.trim() || isCreatingRoom}
                                />
                            </HStack>
                        </LayoutFooter>
                    }
                />
            </Dialog>

            {/* 채팅방 이름 바꾸기 — 앱(채팅방 정보)과 같은 규칙·글자 수 */}
            <Dialog
                isOpen={renameTarget !== null}
                onOpenChange={(open) => { if (!open) closeRename(); }}
                purpose="form"
                width={440}
            >
                <Layout
                    header={<DialogHeader title="채팅방 이름 바꾸기" onOpenChange={(open) => { if (!open) closeRename(); }} />}
                    content={
                        <LayoutContent>
                            <div onKeyDown={(e) => { if (e.key === "Enter" && !e.nativeEvent.isComposing) { e.preventDefault(); saveRename(); } }}>
                                <TextInput
                                    label="채팅방 이름"
                                    value={renameValue}
                                    onChange={(value) => setRenameValue(value.slice(0, CHAT_ROOM_NAME_MAX))}
                                    placeholder="예: 요양보호사 1팀"
                                    description={`${renameValue.trim().length}/${CHAT_ROOM_NAME_MAX}자 · 방에 있는 모든 사람에게 바뀐 이름이 보입니다`}
                                    isDisabled={isRenaming}
                                />
                            </div>
                        </LayoutContent>
                    }
                    footer={
                        <LayoutFooter hasDivider>
                            <HStack gap={2} hAlign="end">
                                <Button label="취소" variant="ghost" onClick={closeRename} isDisabled={isRenaming} />
                                <Button
                                    label={isRenaming ? "바꾸는 중..." : "바꾸기"}
                                    variant="primary"
                                    onClick={saveRename}
                                    isLoading={isRenaming}
                                    isDisabled={!renameValue.trim() || renameValue.trim() === renameTarget?.name || isRenaming}
                                />
                            </HStack>
                        </LayoutFooter>
                    }
                />
            </Dialog>

            {/* 기존 방에 사람 부르기 */}
            <Dialog
                isOpen={showInviteModal}
                onOpenChange={(open) => { if (!open) { setShowInviteModal(false); setInviteIds([]); } }}
                purpose="form"
                width={480}
            >
                <Layout
                    header={
                        <DialogHeader
                            title="구성원 초대"
                            onOpenChange={(open) => { if (!open) { setShowInviteModal(false); setInviteIds([]); } }}
                        />
                    }
                    content={
                        <LayoutContent>
                            <ChatMemberPicker
                                members={sortedMembers}
                                onlineUserIds={onlineUserIds}
                                selectedIds={inviteIds}
                                onToggle={(id) => setInviteIds(prev =>
                                    prev.includes(id) ? prev.filter(x => x !== id) : [...prev, id]
                                )}
                                excludeIds={participants.map(p => p.userId)}
                                emptyLabel="이미 모두 이 방에 있습니다"
                                maxListHeight={320}
                            />
                        </LayoutContent>
                    }
                    footer={
                        <LayoutFooter hasDivider>
                            <HStack gap={2} hAlign="end">
                                <Button
                                    label="취소"
                                    variant="ghost"
                                    onClick={() => { setShowInviteModal(false); setInviteIds([]); }}
                                    isDisabled={isInviting}
                                />
                                <Button
                                    label={isInviting ? "초대 중..." : "초대"}
                                    variant="primary"
                                    onClick={inviteToRoom}
                                    isLoading={isInviting}
                                    isDisabled={inviteIds.length === 0 || isInviting}
                                />
                            </HStack>
                        </LayoutFooter>
                    }
                />
            </Dialog>

            {/* Delete Room Confirm Modal */}
            <Dialog
                isOpen={showDeleteConfirm}
                onOpenChange={(open) => { if (!open) { setShowDeleteConfirm(false); setConfirmRoomId(null); } }}
                purpose="required"
                width={400}
                {...sheetProps}
            >
                <Layout
                    header={
                        <DialogHeader
                            title="채팅방 삭제"
                            onOpenChange={(open) => { if (!open) { setShowDeleteConfirm(false); setConfirmRoomId(null); } }}
                        />
                    }
                    content={
                        <LayoutContent>
                            <VStack gap={3}>
                                <Text type="body">
                                    <strong>{rooms.find(r => r.id === (confirmRoomId ?? selectedRoom))?.name}</strong> 채팅방을 삭제하시겠습니까?
                                </Text>
                                <Banner status="warning" title="삭제된 채팅방과 메시지는 복구할 수 없습니다." />
                            </VStack>
                        </LayoutContent>
                    }
                    footer={
                        <LayoutFooter hasDivider>
                            <HStack gap={2} hAlign="end">
                                <Button
                                    label="취소"
                                    variant="ghost"
                                    onClick={() => { setShowDeleteConfirm(false); setConfirmRoomId(null); }}
                                    isDisabled={isDeletingRoom}
                                />
                                <Button
                                    label={isDeletingRoom ? "삭제 중..." : "삭제"}
                                    variant="destructive"
                                    onClick={deleteRoom}
                                    isLoading={isDeletingRoom}
                                    isDisabled={isDeletingRoom}
                                />
                            </HStack>
                        </LayoutFooter>
                    }
                />
            </Dialog>

            {/* Leave Room Confirm Modal — 삭제와 달리 방은 그대로 남고 나만 빠진다 */}
            <Dialog
                isOpen={showLeaveConfirm}
                onOpenChange={(open) => { if (!open) { setShowLeaveConfirm(false); setConfirmRoomId(null); } }}
                purpose="required"
                width={400}
                {...sheetProps}
            >
                <Layout
                    header={
                        <DialogHeader
                            title="채팅방 나가기"
                            onOpenChange={(open) => { if (!open) { setShowLeaveConfirm(false); setConfirmRoomId(null); } }}
                        />
                    }
                    content={
                        <LayoutContent>
                            <VStack gap={3}>
                                <Text type="body">
                                    <strong>{rooms.find(r => r.id === (confirmRoomId ?? selectedRoom))?.name}</strong> 채팅방에서 나가시겠습니까?
                                </Text>
                                <Banner status="warning" title="나가면 대화 내용을 더 볼 수 없고, 되돌릴 수 없습니다. (방과 메시지 자체는 삭제되지 않습니다)" />
                            </VStack>
                        </LayoutContent>
                    }
                    footer={
                        <LayoutFooter hasDivider>
                            <HStack gap={2} hAlign="end">
                                <Button
                                    label="취소"
                                    variant="ghost"
                                    onClick={() => { setShowLeaveConfirm(false); setConfirmRoomId(null); }}
                                    isDisabled={isLeavingRoom}
                                />
                                <Button
                                    label={isLeavingRoom ? "나가는 중..." : "나가기"}
                                    variant="destructive"
                                    onClick={leaveRoom}
                                    isLoading={isLeavingRoom}
                                    isDisabled={isLeavingRoom}
                                />
                            </HStack>
                        </LayoutFooter>
                    }
                />
            </Dialog>

            {/* 메시지 우클릭 → 일정 등록 — 기존 등록 다이얼로그를 그대로 재사용하고 제목만 메시지 내용으로 초기화한다 */}
            {scheduleSourceMessage && (
                <ScheduleCreateDialog
                    isOpen
                    initialDate={new Date()}
                    initialTitle={scheduleSourceMessage.content}
                    onClose={() => setScheduleSourceMessage(null)}
                    onCreated={() => {
                        setScheduleSourceMessage(null);
                        onNotification("일정이 등록되었습니다", "success");
                    }}
                />
            )}

            {/* 받은 문서 바로 보기 — 결재 첨부와 같은 뷰어를 재사용한다 */}
            {viewerFile && (
                <DocumentViewerModal
                    fileUrl={viewerFile.fileUrl}
                    fileName={viewerFile.fileName}
                    onClose={() => setViewerFile(null)}
                />
            )}

            {/* 사진 크게 보기 — 묶음에서 열면 좌우 화살표로 넘긴다 */}
            {imagePreview && (
                <ChatImageLightbox
                    items={imagePreview.items}
                    index={imagePreview.index}
                    onIndexChange={(next) => setImagePreview(prev => (prev ? { ...prev, index: next } : prev))}
                    onClose={() => setImagePreview(null)}
                    width={900}
                    showOpenInNewTab
                />
            )}
        </div>
        </ChatMentionProvider>
    );
}
