/**
 * 대결·위임전결 입력 검사와 표시 — 서버 규칙(§2.1)과 같은 기준으로 미리 알려 준다.
 * ① 맡길 사람 필수·본인 아님 ② 기간 시작 ≤ 끝, 최대 1년 ③ 위임전결은 양식 필수
 */
export type DelegationFormScope = 'ALL' | 'TEMPLATE';

export interface DelegationFormValue {
  scope: DelegationFormScope;
  /** `ADMIN:3` / `MEMBER:7` 형태 — 선택기의 값 */
  toKey: string;
  startDate: string; // yyyy-MM-dd
  endDate: string;
  templateId: string;
  reason: string;
}

export const MAX_DELEGATION_DAYS = 366;
export const MAX_REASON_LENGTH = 200;

const DAY_MS = 24 * 60 * 60 * 1000;

function parseDay(value: string): number | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  const time = Date.parse(`${value}T00:00:00Z`);
  return Number.isFinite(time) ? time : null;
}

/** 오류 문구(해요체). 문제가 없으면 null. selfKey는 나 자신의 `TYPE:id` */
export function validateDelegation(form: DelegationFormValue, selfKey: string): string | null {
  if (!form.toKey) return '대신 결재할 사람을 골라 주세요';
  if (form.toKey === selfKey) return '나에게는 맡길 수 없어요';
  if (form.scope === 'TEMPLATE' && !form.templateId) return '위임할 양식을 골라 주세요';
  const start = parseDay(form.startDate);
  const end = parseDay(form.endDate);
  if (start == null || end == null) return '시작일과 종료일을 입력해 주세요';
  if (start > end) return '종료일은 시작일보다 늦어야 해요';
  if ((end - start) / DAY_MS + 1 > MAX_DELEGATION_DAYS) return '기간은 최대 1년까지 정할 수 있어요';
  if (form.reason.length > MAX_REASON_LENGTH) return `사유는 ${MAX_REASON_LENGTH}자까지 쓸 수 있어요`;
  return null;
}

/** 서버로 보낼 기간 — 시작은 그날 0시, 끝은 그날 끝까지 */
export function delegationRange(startDate: string, endDate: string): { startAt: string; endAt: string } {
  return { startAt: `${startDate}T00:00:00`, endAt: `${endDate}T23:59:59` };
}

/** 선택기 값 `TYPE:id` 나누기 */
export function splitKey(key: string): { type: 'ADMIN' | 'MEMBER'; id: number } | null {
  const [type, id] = key.split(':');
  if ((type !== 'ADMIN' && type !== 'MEMBER') || !/^\d+$/.test(id ?? '')) return null;
  return { type, id: Number(id) };
}

/** 목록에 보일 기간 — 같은 해면 "12.15 ~ 12.20", 해가 다르면 연도를 붙인다 */
export function formatDelegationPeriod(startAt: string, endAt: string, now: Date = new Date()): string {
  const fmt = (value: string) => {
    const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(value);
    if (!match) return value;
    return match[1] === String(now.getFullYear()) ? `${match[2]}.${match[3]}` : `${match[1]}.${match[2]}.${match[3]}`;
  };
  const a = fmt(startAt);
  const b = fmt(endAt);
  return a === b ? a : `${a} ~ ${b}`;
}

/** 철회할 수 있는 상태인지 — 끝났거나 이미 철회된 위임은 철회 단추를 보이지 않는다 */
export function canRevoke(status: string): boolean {
  return status === '예정' || status === '진행 중';
}
