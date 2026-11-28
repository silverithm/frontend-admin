/**
 * 팀 호출(@요양팀)이 만드는 채팅 '업무' — 말풍선 아래 띠와 호출 후보 목록의 순수 규칙.
 * 서버 계약: ChatMessageDTO.task, 웹소켓 TASK_UPDATED(메시지 통째로 교체).
 */
export type ChatTaskStatus = 'OPEN' | 'ASSIGNED' | 'DONE';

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

/** 띠 왼쪽 글 — OPEN "요양팀 업무", ASSIGNED "담당 김OO", DONE "완료 · 김OO · 14:20" */
export function taskStripText(task: ChatTask, formatTime: (iso: string) => string): string {
  if (task.status === 'DONE') {
    const parts = ['완료'];
    if (task.completedByName) parts.push(task.completedByName);
    if (task.completedAt) parts.push(formatTime(task.completedAt));
    return parts.join(' · ');
  }
  if (task.status === 'ASSIGNED') return `담당 ${task.assigneeName || '지정됨'}`;
  const teams = (task.teams ?? []).filter(Boolean).join('·');
  return `${teams || '팀'} 업무`;
}

/** 지금 상태에서 보이는 단추 — OPEN [내가 할게요][전달] / ASSIGNED [완료][전달] / DONE [되돌리기] */
export type TaskAction = 'take' | 'assign' | 'complete' | 'reopen';
export function taskActions(task: ChatTask): TaskAction[] {
  if (task.status === 'DONE') return ['reopen'];
  if (task.status === 'ASSIGNED') return ['complete', 'assign'];
  return ['take', 'assign'];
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
