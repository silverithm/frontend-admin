/**
 * 팀 — 기관이 직접 만들고 사람을 넣는다(서버 company_team).
 * 이 파일은 화면이 쓰는 순수 규칙만 둔다: 이름 검사·순서 바꾸기·사람 고르기 목록·표의 팀 줄.
 */
export const TEAM_NAME_MAX = 20;

export interface TeamPerson {
  memberId: number;
  /** 채팅 id 문자열 (예: "12") */
  userId: string;
  name: string;
  position?: string | null;
}

export interface Team {
  id: number;
  name: string;
  sortOrder: number;
  members: TeamPerson[];
}

export interface TeamsOverview {
  teams: Team[];
  unassigned: TeamPerson[];
}

/** 서버 규칙과 같다 — 앞뒤 공백을 떼고 1~20자, 공백·@·쉼표 금지. 통과하면 null, 아니면 안내 문구. */
export function validateTeamName(raw: string): string | null {
  const name = raw.trim();
  if (!name) return '팀 이름을 적어 주세요';
  if (name.length > TEAM_NAME_MAX) return `팀 이름은 ${TEAM_NAME_MAX}자까지예요`;
  if (/\s/.test(name)) return '팀 이름에는 띄어쓰기를 쓸 수 없어요';
  if (name.includes('@')) return '팀 이름에는 @를 쓸 수 없어요';
  if (name.includes(',')) return '팀 이름에는 쉼표를 쓸 수 없어요';
  return null;
}

/** 이미 있는 이름인지 (자기 자신은 제외) */
export function isDuplicateTeamName(teams: readonly Team[], raw: string, exceptId?: number): boolean {
  const name = raw.trim();
  return teams.some((t) => t.id !== exceptId && t.name === name);
}

/** 팀을 위(-1)/아래(+1)로 한 칸 옮긴 id 순서. 끝에서 더 못 가면 null. */
export function moveTeamId(teams: readonly Team[], id: number, dir: -1 | 1): number[] | null {
  const ids = teams.map((t) => t.id);
  const i = ids.indexOf(id);
  const j = i + dir;
  if (i < 0 || j < 0 || j >= ids.length) return null;
  [ids[i], ids[j]] = [ids[j], ids[i]];
  return ids;
}

export interface PickerRow {
  person: TeamPerson;
  /** 이 팀이 아닌 다른 팀들 — 회색으로 보여 준다 */
  otherTeams: string[];
}

/** 사람 고르기 목록 — 이름·직책 검색, 이름순. 각자 속한 다른 팀을 붙인다. */
export function buildPickerRows(
  teams: readonly Team[],
  unassigned: readonly TeamPerson[],
  thisTeamId: number | null,
  query: string,
): PickerRow[] {
  const byId = new Map<number, { person: TeamPerson; others: string[] }>();
  const touch = (p: TeamPerson) => {
    let e = byId.get(p.memberId);
    if (!e) { e = { person: p, others: [] }; byId.set(p.memberId, e); }
    return e;
  };
  for (const t of teams) for (const p of t.members) {
    const e = touch(p);
    if (t.id !== thisTeamId) e.others.push(t.name);
  }
  for (const p of unassigned) touch(p);
  const q = query.trim().toLowerCase();
  return [...byId.values()]
    .filter(({ person }) => !q || person.name.toLowerCase().includes(q) || (person.position ?? '').toLowerCase().includes(q))
    .sort((a, b) => a.person.name.localeCompare(b.person.name, 'ko'))
    .map(({ person, others }) => ({ person, otherTeams: others }));
}

/** 직원이 들어 있는 팀 이름들 — 종사자 표용. 없으면 빈 배열. */
export function teamNamesOfMember(teams: readonly Team[], memberId: number | string): string[] {
  const id = Number(memberId);
  return teams.filter((t) => t.members.some((m) => m.memberId === id)).map((t) => t.name);
}

/** 표의 팀 줄 글 — "요양팀 · 간호팀", 없으면 null(화면이 회색 "팀 없음"을 그린다) */
export function formatTeamNames(names: readonly string[]): string | null {
  const list = names.filter(Boolean);
  return list.length ? list.join(' · ') : null;
}

/** 삭제 확인 문구 */
export const TEAM_DELETE_NOTE = '팀만 지워요. 직원과 지난 업무는 그대로예요';
