'use client';

/** 어르신 댁 목록 — 찾기·위치 상태 거르기·위치 없는 분 알림 + 줄마다 이름·주소·배지. 고른 줄이 안 보이면 그 줄로 스크롤한다. */
import { useEffect, useRef } from 'react';
import { Card } from '@astryxdesign/core/Card';
import { Text } from '@astryxdesign/core/Text';
import { Badge } from '@astryxdesign/core/Badge';
import { EmptyState } from '@astryxdesign/core/EmptyState';
import { TextInput } from '@astryxdesign/core/TextInput';
import { SegmentedControlItem } from '@astryxdesign/core/SegmentedControl';
import { SegmentedControl } from '@/components/ui/SlidingSegmentedControl';

import type { HomeLocationRow } from '@/lib/apiService';
import { hasHomeLocation, homeAddressText, homeSourceLabel, homeSourceVariant, type HomeFilter } from '@/lib/attendanceHome';
import styles from './AttendanceHome.module.css';

interface Props {
  rows: HomeLocationRow[];
  total: number;
  located: number;
  query: string;
  onQuery: (q: string) => void;
  filter: HomeFilter;
  onFilter: (f: HomeFilter) => void;
  selected: number | null;
  onChoose: (r: HomeLocationRow) => void;
}

export function HomeLocationList({ rows, total, located, query, onQuery, filter, onFilter, selected, onChoose }: Props) {
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const missing = total - located;

  // 지도 점을 눌러 고른 어르신이 목록 밖에 있으면 그 줄로 옮긴다
  useEffect(() => {
    if (selected === null) return;
    const box = scrollRef.current;
    const row = box?.querySelector<HTMLElement>(`[data-elderly-id="${selected}"]`);
    if (!box || !row) return;
    const b = box.getBoundingClientRect();
    const r = row.getBoundingClientRect();
    if (r.top < b.top || r.bottom > b.bottom) box.scrollTop += r.top - b.top - (b.height - r.height) / 2;
  }, [selected]);

  return (
    <Card padding={0} height="100%">
      <div className={styles.listCol}>
        <div className={styles.listHead}>
          {/* 위치 없는 분이 남아 있으면 눈에 띄게 — 누르면 그 분들만 보인다 */}
          {missing > 0 && (
            <button
              type="button"
              className={styles.missingNote}
              aria-pressed={filter === 'NONE'}
              onClick={() => onFilter(filter === 'NONE' ? 'ALL' : 'NONE')}
            >
              <Text type="label">위치 없는 어르신 {missing}명</Text>
              <Text type="supporting">{filter === 'NONE' ? '전체 보기' : '눌러서 보기'}</Text>
            </button>
          )}
          {/* 찾기 칸은 줄을 꽉 채운다 */}
          <TextInput label="어르신 찾기" isLabelHidden placeholder="이름이나 주소로 찾기" value={query} onChange={onQuery} />
          <SegmentedControl label="위치 상태" value={filter} onChange={(v) => v && onFilter(v as HomeFilter)}>
            <SegmentedControlItem value="ALL" label="전체" />
            <SegmentedControlItem value="NONE" label={`위치 없음 ${missing}`} />
            <SegmentedControlItem value="HAS" label={`위치 있음 ${located}`} />
          </SegmentedControl>
        </div>
        {rows.length === 0 ? (
          <div style={{ padding: 'var(--spacing-4)' }}>
            <EmptyState isCompact title="맞는 어르신이 없어요" description="이름이나 위치 상태를 바꿔 보세요." />
          </div>
        ) : (
          <div className={styles.listScroll} ref={scrollRef}>
            {rows.map((r) => {
              const has = hasHomeLocation(r);
              return (
                <button
                  key={r.elderlyId}
                  type="button"
                  className={styles.homeRow}
                  data-elderly-id={r.elderlyId}
                  aria-pressed={selected === r.elderlyId}
                  onClick={() => onChoose(r)}
                >
                  <span className={styles.homeMain}>
                    <Text type="label">{r.name}</Text>
                    <Text type="supporting" color="secondary" maxLines={1}>{homeAddressText(r)}</Text>
                  </span>
                  <Badge variant={homeSourceVariant(r.source, has)} label={homeSourceLabel(r.source, has)} />
                </button>
              );
            })}
          </div>
        )}
      </div>
    </Card>
  );
}

export default HomeLocationList;
