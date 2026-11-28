/**
 * 채팅방 목록 검색 — `node --test src/lib/chatRoomSearch.test.ts`
 */
import test from "node:test";
import assert from "node:assert/strict";

import { filterRoomsBySearch, roomMatchesSearch } from "./chatRoomSearch.ts";

const rooms = [
    { id: 1, name: "김철수", avatars: [{ userName: "김철수" }] },
    { id: 2, name: "간호팀 Alpha", avatars: [{ userName: "박영희" }, { userName: "이민수" }] },
    { id: 3, name: "전체 공지", avatars: [] },
    { id: 4, name: "이름 없음" },
];

test("방 이름으로 거른다 (대소문자 무시)", () => {
    assert.deepEqual(filterRoomsBySearch(rooms, "alpha").map((r) => r.id), [2]);
    assert.deepEqual(filterRoomsBySearch(rooms, "ALPHA").map((r) => r.id), [2]);
});

test("앞뒤 공백은 무시한다", () => {
    assert.deepEqual(filterRoomsBySearch(rooms, "  공지 ").map((r) => r.id), [3]);
});

test("참여자 이름으로도 찾는다", () => {
    assert.deepEqual(filterRoomsBySearch(rooms, "박영희").map((r) => r.id), [2]);
});

test("검색어가 비면 그대로 돌려준다", () => {
    assert.equal(filterRoomsBySearch(rooms, "   "), rooms);
    assert.equal(roomMatchesSearch(rooms[0], ""), true);
});

test("맞는 방이 없으면 빈 배열, 원래 순서는 유지한다", () => {
    assert.deepEqual(filterRoomsBySearch(rooms, "없는사람"), []);
    assert.deepEqual(filterRoomsBySearch(rooms, "이").map((r) => r.id), [2, 4]);
});
