/**
 * 채팅방 목록 검색 — 화면에 보이는 방 이름과 참여자 이름으로 거른다.
 * 채팅 화면과 떠 있는 채팅 목록이 같은 함수를 쓴다.
 */

export interface SearchableRoom {
    name?: string | null;
    /** 방 아이콘에 겹쳐 그리는 참여자(서버가 목록에 실어 준다) */
    avatars?: { userName?: string | null }[] | null;
}

/** 대소문자·앞뒤 공백을 무시하기 위한 정규화 */
function normalize(text: string | null | undefined): string {
    return (text ?? "").trim().toLocaleLowerCase();
}

/** 방이 검색어와 맞는지 — 검색어가 비면 모두 맞는다 */
export function roomMatchesSearch(room: SearchableRoom, keyword: string): boolean {
    const q = normalize(keyword);
    if (!q) return true;
    if (normalize(room.name).includes(q)) return true;
    return (room.avatars ?? []).some((person) => normalize(person?.userName).includes(q));
}

/** 검색어에 맞는 방만 남긴다 — 원래 순서(고정·최근순)는 그대로 둔다 */
export function filterRoomsBySearch<T extends SearchableRoom>(rooms: T[], keyword: string): T[] {
    if (!normalize(keyword)) return rooms;
    return rooms.filter((room) => roomMatchesSearch(room, keyword));
}
