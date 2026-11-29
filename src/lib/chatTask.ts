/**
 * 팀 호출(@요양팀)이 만드는 채팅 '업무' — 말풍선 아래 띠와 호출 후보 목록의 순수 규칙.
 * 서버 계약: ChatMessageDTO.task, 웹소켓 TASK_UPDATED(메시지 통째로 교체).
 */
import { tokenizeMentions } from './chatMention.ts';

export type ChatTaskStatus = 'OPEN' | 'ASSIGNED' | 'DONE' | 'DISMISSED';

export interface ChatTask {
  id: number;
  teams: string[];
  status: ChatTaskStatus;
  assigneeId?: string | null;
  assigneeName?: string | null;
  assignedByName?: string | null;
  assignedAt?: string | null;
  completedById?: string | null;
  completedByName?: string | null;
  completedAt?: string | null;
}

/** 말풍선 아래 꼬리줄 왼쪽 알약 글 — OPEN "담당 대기", ASSIGNED "담당 김OO"(나면 "내가 맡음"), DONE "완료 · 김OO · 14:20". 팀 이름은 본문의 @팀 칩이 이미 보여 준다 */
export function taskPillText(task: ChatTask, formatTime: (iso: string) => string, myId?: string | null): string {
  if (task.status === 'DONE') {
    const parts = ['완료'];
    if (task.completedByName) parts.push(task.completedByName);
    if (task.completedAt) parts.push(formatTime(task.completedAt));
    return parts.join(' · ');
  }
  if (task.status === 'ASSIGNED') {
    if (myId && task.assigneeId && String(myId) === String(task.assigneeId)) return '내가 맡음';
    return `담당 ${task.assigneeName || '지정됨'}`;
  }
  return '담당 대기';
}

/** 지금 상태에서 보이는 단추 — 서버(B1 표)와 같은 규칙. 서버가 최종으로 막고, 여기서는 안 눌릴 단추를 숨긴다. */
export type TaskAction = 'take' | 'assign' | 'complete' | 'reopen' | 'dismiss';

export interface TaskViewer {
  /** 나의 채팅 id ("12" 또는 "admin_3") */
  myId?: string | null;
  isAdmin: boolean;
  /** 메시지를 보낸 사람 = 요청한 사람 */
  requesterId?: string | null;
  /** 내가 속한 팀 이름들 (mention-targets에서 구함) */
  myTeams: readonly string[];
}

export function taskActions(task: ChatTask, viewer: TaskViewer): TaskAction[] {
  if (task.status === 'DISMISSED') return [];
  const same = (a?: string | null, b?: string | null) => !!a && !!b && String(a) === String(b);
  const isRequester = same(viewer.myId, viewer.requesterId);
  const isAssignee = same(viewer.myId, task.assigneeId);
  const isCompleter = same(viewer.myId, task.completedById);
  const owner = viewer.isAdmin || isRequester || isAssignee;

  if (task.status === 'DONE') {
    return viewer.isAdmin || isRequester || isAssignee || isCompleter ? ['reopen'] : [];
  }
  if (task.status === 'ASSIGNED') {
    // 이미 누가 맡았다 — 담당·요청한 사람·관리자만 끝내거나 넘긴다
    return owner ? ['complete', 'assign'] : [];
  }
  // OPEN — 맡기·전달은 방 사람 누구나. 완료는 맡은 뒤에(앱과 같은 두 단계 — 띠가 단추로 붐비지 않게),
  // '업무 아님'은 요청한 사람·관리자만 (서버는 팀 사람의 바로 완료도 받아 준다)
  const list: TaskAction[] = ['take', 'assign'];
  if (viewer.isAdmin || isRequester) list.push('dismiss');
  return list;
}

/** TASK_UPDATED로 온 메시지를 id로 찾아 통째로 바꾼다. 없으면 그대로 돌려준다(같은 배열). */
export function applyTaskUpdate<M extends { id: number }>(messages: readonly M[], updated: M): M[] {
  let hit = false;
  const next = messages.map((m) => {
    if (m.id !== updated.id) return m;
    hit = true;
    // 서버가 안 채워 준 클라이언트 전용 값(전송 상태 등)은 기존 것을 살린다
    return { ...m, ...updated };
  });
  return hit ? next : (messages as M[]);
}

export interface AssignPerson {
  userId: string;
  userName: string;
  position?: string | null;
}

/** 전달 대상 — 그 업무의 팀 사람을 먼저, 나머지는 이름순. 나는 뺀다. */
export function orderAssignCandidates(
  participants: readonly AssignPerson[],
  teamMemberIds: ReadonlySet<string>,
  myId?: string | null,
): { person: AssignPerson; inTeam: boolean }[] {
  return participants
    .filter((p) => p.userId !== myId)
    .map((person) => ({ person, inTeam: teamMemberIds.has(person.userId) }))
    .sort((a, b) => Number(b.inTeam) - Number(a.inTeam) || a.person.userName.localeCompare(b.person.userName, 'ko'));
}

// ── 호출 후보(@) ─────────────────────────────────────────

export interface MentionTargets {
  teams: { name: string; members: { userId: string; name: string; position?: string | null }[] }[];
  elders: { id: number | string; name: string }[];
}

export const ELDER_SUGGESTION_LIMIT = 8;

export interface MentionSections {
  teams: { name: string; count: number }[];
  members: AssignPerson[];
  elders: { id: number | string; name: string }[];
}

/** '@' 뒤에 친 글자로 세 묶음(팀·직원·어르신)을 거른다. 직원은 최대 6명, 어르신은 최대 8명. */
export function buildMentionSections(
  query: string,
  participants: readonly AssignPerson[],
  targets: MentionTargets | null,
  myId?: string | null,
  memberLimit = 6,
): MentionSections {
  const q = query.trim().toLowerCase();
  const match = (s: string) => !q || s.toLowerCase().includes(q);
  return {
    teams: (targets?.teams ?? []).filter((t) => match(t.name)).map((t) => ({ name: t.name, count: t.members.length })),
    members: participants.filter((p) => p.userId !== myId).filter((p) => match(p.userName)).slice(0, memberLimit),
    // 어르신은 82명처럼 많다 — 아무것도 안 쳤을 때는 보이지 않고 한 글자라도 치면 8명까지
    elders: q ? (targets?.elders ?? []).filter((e) => match(e.name)).slice(0, ELDER_SUGGESTION_LIMIT) : [],
  };
}

/** 호출 후보(mention-targets)에서 내가 들어 있는 팀 이름들 */
export function myTeamNames(targets: MentionTargets | null | undefined, myId?: string | null): string[] {
  if (!targets || !myId) return [];
  return targets.teams.filter((t) => t.members.some((m) => String(m.userId) === String(myId))).map((t) => t.name);
}

/** 서버가 막았을 때 돌려주는 문구를 그대로 쓰되, 비어 있으면 기본 문구 */
export function taskErrorText(e: unknown): string {
  const m = e instanceof Error ? e.message.trim() : '';
  return m || '업무를 바꾸지 못했어요';
}

// ── 업무로 등록 / 업무로 만들기 (팀 호출은 알림, 업무는 고른 때만) ──────────────

/** 초안에 방의 호출 후보 팀 중 하나를 부르는 '@팀' 토큰이 있는가 — 칩을 보일지 가른다 */
export function draftHasTeamMention(draft: string, teamNames: readonly string[] | null | undefined): boolean {
  const names = (teamNames ?? []).filter(Boolean);
  if (!draft || names.length === 0) return false;
  return tokenizeMentions(draft, { teams: names }).some((s) => s.kind === 'team' && names.includes(s.text.slice(1)));
}

export interface MakeTaskTarget {
  type?: string;
  isDeleted?: boolean;
  senderId?: string | null;
  task?: { status: ChatTaskStatus } | null;
}

/** 메시지 메뉴의 '업무로 만들기' — 보낸 사람·관리자, 지워지지 않은 글 메시지, 업무가 없거나 업무 아님으로 뺀 것 */
export function canMakeTask(
  message: MakeTaskTarget,
  viewer: { myId?: string | null; isAdmin: boolean },
): boolean {
  if (message.isDeleted || message.type !== 'TEXT') return false;
  if (message.task && message.task.status !== 'DISMISSED') return false;
  const mine = !!viewer.myId && !!message.senderId && String(viewer.myId) === String(message.senderId);
  return viewer.isAdmin || mine;
}

/** 칩이 켜져 있어도 초안에 팀 호출이 없어졌으면 업무로 보내지 않는다 */
export function effectiveAsTask(chipOn: boolean, draft: string, teamNames: readonly string[] | null | undefined): boolean {
  return chipOn && draftHasTeamMention(draft, teamNames);
}

export const AS_TASK_HINT = '보내면 업무 띠가 붙어 팀원 누구나 맡을 수 있어요';
