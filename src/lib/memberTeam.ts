/**
 * 직원의 '팀' — 서버(@팀 호출·업무)와 같은 기본값 규칙.
 *
 * members.department가 있으면 그 값이 팀이고, 없으면 직책 이름으로 정한다.
 * 숲속은 department가 모두 비어 있어서 직책 기준 기본값이 그대로 쓰인다.
 */
export const TEAM_PRESETS = ['사무팀', '간호팀', '요양팀', '지원팀'] as const;

const POSITION_TEAM: Record<string, string> = {
  사무원: '사무팀',
  사무국장: '사무팀',
  사무팀장: '사무팀',
  사회복지사: '사무팀',
  간호사: '간호팀',
  간호조무사: '간호팀',
  물리치료사: '간호팀',
  요양팀장: '요양팀',
  요양보호사: '요양팀',
  조리원: '지원팀',
  운전원: '지원팀',
};

export interface TeamSource {
  /** 관리자가 직접 정한 팀 (없으면 직책 기준) */
  department?: string | null;
  position?: string | null;
  /** 서버가 이미 계산해 내려준 유효 팀이 있으면 그것을 우선한다 */
  team?: string | null;
}

export interface EffectiveTeam {
  name: string | null;
  /** 직책에서 따온 값이면 true — 화면에 "(직책 기준)"을 붙인다 */
  derived: boolean;
}

export function teamFromPosition(position?: string | null): string | null {
  const key = (position ?? '').trim();
  return POSITION_TEAM[key] ?? null;
}

export function effectiveTeam(src: TeamSource): EffectiveTeam {
  const dept = (src.department ?? '').trim();
  if (dept) return { name: dept, derived: false };
  const byPosition = teamFromPosition(src.position);
  // 서버의 team은 이미 department → 직책 순으로 정한 값이다(MemberTeams.teamOf).
  // 직책 기본값보다 앞에 둬야 관리자가 직접 정한 팀(예: 사회복지사 → 지원팀)이 지워지지 않는다
  const server = (src.team ?? '').trim();
  if (server) return { name: server, derived: server === byPosition };
  if (byPosition) return { name: byPosition, derived: true };
  return { name: null, derived: false };
}

/** 목록 칸에 쓰는 글 — 직책에서 따온 팀은 "(직책 기준)"을 붙인다 */
export function formatTeamLabel(src: TeamSource): string {
  const t = effectiveTeam(src);
  if (!t.name) return '-';
  return t.derived ? `${t.name} (직책 기준)` : t.name;
}

/** 저장할 값 — 직책 기준(자동)은 빈 문자열로 보내 서버가 직접 지정값을 지우게 한다 */
export function departmentPayload(value: string | null): string {
  return (value ?? '').trim();
}
