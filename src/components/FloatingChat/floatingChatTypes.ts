import type { ChatRoomAvatarPerson } from '@/components/chat/ChatRoomAvatarStack';
import type { ChatTask } from '@/lib/chatTask';

export interface ChatRoom {
    id: number;
    name: string;
    description?: string;
    /** 서버는 메시지 전체를 준다 — 미리보기에는 displayContent("사진"/"동영상"/파일명)를 쓴다 */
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
    /** 방 아이콘에 겹쳐 그릴 참여자 — 채팅 화면과 같은 목록 응답에 들어 있다 */
    avatars?: ChatRoomAvatarPerson[];
    pinned?: boolean;
}

export interface ReactionSummary {
    emoji: string;
    count: number;
    userNames: string[];
    myReaction: boolean;
}

export interface ChatMessage {
    id: number;
    chatRoomId: number;
    senderId: string;
    senderName: string;
    senderPosition?: string;
    type: "TEXT" | "IMAGE" | "FILE" | "SYSTEM";
    content: string;
    fileUrl?: string;
    /** 목록에 그릴 축소본 — 기존 메시지엔 없을 수 있어 옵셔널 (그럴 땐 원본으로 대체) */
    thumbnailUrl?: string;
    fileName?: string;
    /** 서버가 판단한 첨부 종류 — 저장된 type은 그대로 두고 파생만 내려온다 (동영상도 type은 FILE) */
    mediaType?: "IMAGE" | "VIDEO" | "FILE";
    /** 대화 밖에서 이 메시지를 가리키는 한 줄 — 서버가 정리해 준 "사진"/"동영상"/파일명 */
    displayContent?: string;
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
    // 답글 관련
    replyToId?: number;
    replyToSenderName?: string;
    replyToContent?: string;
    replyToType?: string;
    /** 답글 미리보기용 — 원본이 동영상인지 사진인지 (없으면 replyToType으로 대체 판단) */
    replyToMediaType?: string;
    /** 팀 호출(@요양팀)이 만든 업무 — 없으면 null */
    task?: ChatTask | null;
}

export interface WebSocketMessage {
    type: "MESSAGE" | "TYPING" | "READ" | "JOIN" | "LEAVE" | "DELETE" | "EDIT" | "TASK_UPDATED";
    roomId: number;
    senderId?: string;
    senderName?: string;
    message?: ChatMessage;
    isTyping?: boolean;
}
