/**
 * 결재선의 병렬·합의 규칙 — 화면(결재선 편집·결재칸·차례 판단)과 서버 검증이 같은 기준을 쓰도록 한곳에 둔다.
 *
 * 쓰지 않으면 지금과 똑같다: 합의·묶음이 하나도 없는 결재선은 어느 함수를 거쳐도 그대로이고,
 * 요청에도 role·parallelGroup 키가 실리지 않는다(서버 응답이 NON_NULL이라 키가 없는 것과 같은 모양).
 */

export type FlowRole = 'REVIEWER' | 'AGREE' | 'FINAL';

/** 결재선 한 사람 — 후보 정보에 역할·묶음이 더해진 모양 (양식의 기본 결재선 JSON에 그대로 저장된다) */
export interface FlowApprover {
  approverType: string;
  approverId: number | string;
  role?: FlowRole;
  parallelGroup?: number;
}

/** 결재선 최대 단계 수 — 합의자도 여기 포함한다 */
export const MAX_FLOW_STEPS = 5;

/** 단계 이름 — 마지막은 결재, 합의는 합의, 나머지는 검토 */
export function roleText(role: string | undefined): '결재' | '합의' | '검토' {
  return role === 'FINAL' ? '결재' : role === 'AGREE' ? '합의' : '검토';
}

/** 순서대로 이어진 같은 묶음(또는 홀로 선 단계) */
export interface FlowGroup<T> {
  members: T[];
  /** 두 명 이상이 함께 결재하는 묶음인지 */
  parallel: boolean;
  /** 원본 배열에서 첫 사람의 위치 */
  startIndex: number;
}

export function groupLine<T extends { parallelGroup?: number }>(line: T[]): FlowGroup<T>[] {
  const groups: FlowGroup<T>[] = [];
  line.forEach((item, index) => {
    const last = groups[groups.length - 1];
    const lastMember = last?.members[last.members.length - 1];
    if (last && item.parallelGroup != null && lastMember?.parallelGroup === item.parallelGroup) {
      last.members.push(item);
      last.parallel = true;
    } else {
      groups.push({ members: [item], parallel: false, startIndex: index });
    }
  });
  return groups;
}

/** 결재선에 합의·묶음이 하나라도 있는지 */
export function hasFlowFeatures(line: FlowApprover[]): boolean {
  return line.some((item) => item.role === 'AGREE' || item.parallelGroup != null);
}

/**
 * 결재선을 서버 규칙에 맞게 바로잡는다.
 * ① 마지막 사람은 늘 단독 결재(FINAL) ② 두 명 미만인 묶음은 풀기 ③ 묶음 번호는 1부터 다시 매기기
 * ④ 합의가 아니면 role을 비운다(검토는 서버 기본값이므로 키를 보내지 않는다)
 * 합의·묶음이 없는 결재선은 같은 배열을 그대로 돌려준다.
 */
export function normalizeFlowLine<T extends FlowApprover>(line: T[]): T[] {
  if (!hasFlowFeatures(line) && !line.some((item) => item.role != null)) return line;

  const lastIndex = line.length - 1;
  // 묶음 번호는 "이어진 같은 번호"끼리만 한 묶음으로 본다
  const draft: T[] = line.map((item, index) => {
    const next = { ...item } as T;
    if (index === lastIndex) {
      delete next.parallelGroup;
      delete next.role;
    } else if (next.role !== 'AGREE') {
      delete next.role;
    }
    return next;
  });

  const groups = groupLine(draft);
  let groupNo = 0;
  for (const group of groups) {
    if (group.parallel) {
      groupNo += 1;
      group.members.forEach((member) => { member.parallelGroup = groupNo; });
    } else {
      delete group.members[0].parallelGroup;
    }
  }
  return draft;
}

/** 서버로 보낼 결재선 — 합의·묶음이 있는 사람에게만 role·parallelGroup을 붙인다 */
export function toLinePayload<T extends FlowApprover>(line: T[]): { approverType: string; approverId: number | string; role?: FlowRole; parallelGroup?: number }[] {
  const normalized = normalizeFlowLine(line);
  return normalized.map((item) => ({
    approverType: item.approverType,
    approverId: item.approverId,
    ...(item.role === 'AGREE' ? { role: 'AGREE' as const } : {}),
    ...(item.parallelGroup != null ? { parallelGroup: item.parallelGroup } : {}),
  }));
}

/** 서버가 400으로 돌려줄 것을 미리 알려 주는 검사. 문제가 없으면 null */
export function validateFlowLine(line: FlowApprover[]): string | null {
  const seen = new Set<string>();
  for (const item of line) {
    const key = `${item.approverType}:${item.approverId}`;
    if (seen.has(key)) return '같은 사람을 결재선에 두 번 넣을 수 없어요';
    seen.add(key);
  }
  if (line.length > 0) {
    const last = line[line.length - 1];
    if (last.role === 'AGREE' || last.parallelGroup != null) return '마지막 단계는 혼자 결재하는 사람이어야 해요';
  }
  const groups = groupLine(line);
  const numbers = new Set<number>();
  for (const group of groups) {
    const number = group.members[0].parallelGroup;
    if (number == null) continue;
    if (!group.parallel) return '함께 결재하는 묶음은 두 명 이상이어야 해요';
    if (numbers.has(number)) return '같은 묶음의 사람은 이어서 놓아야 해요';
    numbers.add(number);
  }
  if (line.length > MAX_FLOW_STEPS) return `결재선은 최대 ${MAX_FLOW_STEPS}명까지 지정할 수 있어요`;
  return null;
}

// ── 결재선 편집 ──

/** 합의 ↔ 검토 바꾸기. 마지막(결재) 단계는 바꿀 수 없다 */
export function toggleAgree<T extends FlowApprover>(line: T[], index: number): T[] {
  if (index < 0 || index >= line.length - 1) return line;
  const next = line.map((item, i) => (i === index ? { ...item, role: item.role === 'AGREE' ? 'REVIEWER' as const : 'AGREE' as const } : item));
  return normalizeFlowLine(next);
}

/** 이 사람이 바로 앞 단계와 한 묶음으로 일하는 중인지 */
export function isJoinedWithPrevious(line: FlowApprover[], index: number): boolean {
  const current = line[index];
  const prev = line[index - 1];
  return !!current && !!prev && current.parallelGroup != null && current.parallelGroup === prev.parallelGroup;
}

/** 앞 단계와 "함께 결재"로 묶기 / 풀기 — 마지막(결재) 단계와 첫 단계는 묶을 수 없다 */
export function toggleJoinPrevious<T extends FlowApprover>(line: T[], index: number): T[] {
  if (index <= 0 || index >= line.length - 1) return line;
  const own = line[index].parallelGroup;
  const fresh = Math.max(0, ...line.map((item) => item.parallelGroup ?? 0)) + 1;
  if (isJoinedWithPrevious(line, index)) {
    // 풀기: 묶음을 이 사람 앞에서 둘로 나눈다 — 이 사람부터 뒤로 이어진 사람들은 새 묶음(혼자면 순차)이 된다
    let end = index;
    while (end < line.length && line[end].parallelGroup === own) end += 1;
    const lone = end - index < 2;
    return normalizeFlowLine(line.map((item, i) => (
      i >= index && i < end ? { ...item, parallelGroup: lone ? undefined : fresh } as T : item
    )));
  }
  // 묶기: 앞 사람과 합친다. 이 사람이 이미 뒤 사람들과 묶음의 맨 앞이었다면 그 묶음 전체가 함께 합쳐진다
  const prev = line[index - 1];
  const number = prev.parallelGroup ?? own ?? fresh;
  return normalizeFlowLine(line.map((item, i) => (
    i === index - 1 || i === index || (own != null && item.parallelGroup === own) ? { ...item, parallelGroup: number } as T : item
  )));
}

/**
 * 순차 단계끼리 자리를 바꾸거나 묶음 안에서 사람을 옮긴다.
 * 마지막(결재) 자리와는 못 바꾸고, 묶음 경계를 넘나드는 이동은 묶음이 깨지므로 하지 않는다.
 * 혼자인 단계가 이웃한 묶음을 넘어 갈 때는 그 묶음 전체를 한 덩어리로 건너뛴다.
 */
export function moveInLine<T extends FlowApprover>(line: T[], index: number, direction: -1 | 1): T[] {
  const last = line.length - 1;
  const target = index + direction;
  if (index < 0 || index >= last || target < 0 || target >= last) return line;
  const groups = groupLine(line);
  const at = groups.findIndex((g) => g.startIndex <= index && index < g.startIndex + g.members.length);
  const mine = groups[at];
  const neighbor = groups[at + direction];
  if (mine.parallel) {
    // 묶음 안에서는 같은 묶음 사람끼리만 자리를 바꾼다
    if (!(target >= mine.startIndex && target < mine.startIndex + mine.members.length)) return line;
    const next = [...line];
    [next[index], next[target]] = [next[target], next[index]];
    return normalizeFlowLine(next);
  }
  if (!neighbor) return line;
  if (groups.indexOf(neighbor) === groups.length - 1) return line;
  const flat = groups.map((g) => g.members);
  [flat[at], flat[at + direction]] = [flat[at + direction], flat[at]];
  return normalizeFlowLine(flat.flat());
}

/** 사람을 빼면 남은 묶음이 두 명 미만이 될 수 있어 같이 바로잡는다 */
export function removeFromLine<T extends FlowApprover>(line: T[], index: number): T[] {
  return normalizeFlowLine(line.filter((_, i) => i !== index));
}

// ── 지금 누구 차례인가 ──

/** 단계(응답)에서 차례 판단에 필요한 만큼 */
export interface FlowStepLike {
  stepOrder: number;
  status: string;
  approverId: string;
  parallelGroup?: number;
}

/**
 * 지금 열려 있는 단계들 — 대기 중인 가장 앞 단계, 그 단계가 묶음이면 묶음 전체의 대기 단계.
 * 묶음이 없으면 지금처럼 대기 단계 하나(또는 없음)다.
 */
export function openSteps<T extends FlowStepLike>(steps: T[] | undefined): T[] {
  if (!steps || steps.length === 0) return [];
  const sorted = [...steps].sort((a, b) => a.stepOrder - b.stepOrder);
  // 반려된 단계가 있으면 문서는 끝났으므로 열려 있는 차례가 없다
  if (sorted.some((step) => step.status === 'REJECTED')) return [];
  const first = sorted.find((step) => step.status === 'PENDING');
  if (!first) return [];
  if (first.parallelGroup == null) return [first];
  return sorted.filter((step) => step.status === 'PENDING' && step.parallelGroup === first.parallelGroup);
}

/** 이름을 이어 보여 주기: "김하나 · 이둘" */
export function joinNames(names: string[]): string {
  return names.join(' · ');
}

// ── 대결 ──

/** 내가 받은 위임 중 지금 유효한 것만 골라 쓰기 위한 최소 모양 */
export interface DelegationLike {
  fromType: string;
  fromId: number | string;
  startAt: string;
  endAt: string;
  scope: 'ALL' | 'TEMPLATE';
  templateId?: number | string | null;
  status?: string;
}

/** 위임이 지금 유효한지 — 철회·끝남·예정은 아니다 (서버 상태 문구가 있으면 그것을 따르고, 없으면 기간으로 본다) */
export function isDelegationActive(delegation: DelegationLike, now: number): boolean {
  if (delegation.status) return delegation.status === '진행 중';
  const start = Date.parse(delegation.startAt);
  const end = Date.parse(delegation.endAt);
  return Number.isFinite(start) && Number.isFinite(end) && start <= now && now <= end;
}

/**
 * 내가 이 단계를 대신 결재할 수 있는 위임이 있는지.
 * 서버가 다시 검증하므로 여기서는 버튼을 보일지만 정한다. 재위임은 서버가 막는다.
 */
export function delegationForStep(
  step: { approverId: string; approverType?: string },
  templateId: string | number | undefined,
  delegations: DelegationLike[],
  now: number,
): DelegationLike | undefined {
  // 단계의 approverId는 "admin_<id>" 또는 직원 id 문자열
  const fromAdmin = step.approverId.startsWith('admin_');
  const fromId = fromAdmin ? step.approverId.slice('admin_'.length) : step.approverId;
  return delegations.find((delegation) => {
    if (!isDelegationActive(delegation, now)) return false;
    if (String(delegation.fromId) !== fromId) return false;
    if ((delegation.fromType === 'ADMIN') !== fromAdmin) return false;
    return delegation.scope === 'ALL' || (templateId != null && String(delegation.templateId) === String(templateId));
  });
}
