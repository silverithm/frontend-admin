/**
 * 대시보드 공지 칸의 줄 순서.
 *
 * 케어브이 [운영] 글이 자리를 먼저 차지해, 기관이 직접 고정·긴급으로 올린 공지가 가려지는 일이 있었다
 * (숲속 요청 2026-11-28). 지금 규칙:
 *   1. 기관 공지 중 고정이거나 긴급인 것 — 고정 먼저, 그다음 긴급, 같은 단계에서는 최신순
 *   2. 케어브이 [운영] 글은 최대 1개, 14일 안에 올라온 것만
 *   3. 나머지 기관 공지 (최신순)
 * 이 모두를 줄 수 한도(limit) 안에서 자른다.
 */
export const OFFICIAL_FRESH_DAYS = 14;

export interface CenterNoticeLike {
  priority?: string;
  isPinned?: boolean;
  createdAt?: string;
}

export interface OfficialNoticeLike {
  createdAt?: string;
}

export type DashboardNoticeRow<C, O> =
  | { source: 'center'; notice: C }
  | { source: 'official'; notice: O };

function timeOf(value?: string): number {
  if (!value) return 0;
  const t = Date.parse(value);
  return Number.isNaN(t) ? 0 : t;
}

/** 0 = 고정, 1 = 긴급, 2 = 그 밖 */
function rank(n: CenterNoticeLike): number {
  if (n.isPinned) return 0;
  if (n.priority === 'HIGH') return 1;
  return 2;
}

export function orderDashboardNotices<C extends CenterNoticeLike, O extends OfficialNoticeLike>(
  center: readonly C[],
  official: readonly O[],
  limit: number,
  now: number = Date.now(),
): DashboardNoticeRow<C, O>[] {
  // 입력 순서를 보존하는 안정 정렬 — 같은 단계·같은 시각이면 서버가 준 순서를 따른다
  const indexed = center.map((notice, index) => ({ notice, index }));
  const sorted = indexed.slice().sort((a, b) => {
    const r = rank(a.notice) - rank(b.notice);
    if (r !== 0) return r;
    const t = timeOf(b.notice.createdAt) - timeOf(a.notice.createdAt);
    return t !== 0 ? t : a.index - b.index;
  });

  const urgent = sorted.filter(({ notice }) => rank(notice) < 2).map(({ notice }) => notice);
  const rest = sorted.filter(({ notice }) => rank(notice) === 2).map(({ notice }) => notice);

  const cutoff = now - OFFICIAL_FRESH_DAYS * 24 * 60 * 60 * 1000;
  const fresh = official
    .filter((o) => timeOf(o.createdAt) >= cutoff && timeOf(o.createdAt) > 0)
    .sort((a, b) => timeOf(b.createdAt) - timeOf(a.createdAt))[0];

  const rows: DashboardNoticeRow<C, O>[] = [
    ...urgent.map((notice) => ({ source: 'center' as const, notice })),
    ...(fresh ? [{ source: 'official' as const, notice: fresh }] : []),
    ...rest.map((notice) => ({ source: 'center' as const, notice })),
  ];
  return rows.slice(0, Math.max(0, limit));
}
