'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { addYears, format, subYears } from 'date-fns';
import { VStack } from '@astryxdesign/core/Stack';
import { Button } from '@astryxdesign/core/Button';
import { Text } from '@astryxdesign/core/Text';
import { Icon } from '@astryxdesign/core/Icon';
import { Skeleton } from '@astryxdesign/core/Skeleton';
import { EmptyState } from '@astryxdesign/core/EmptyState';
import { FiSearch } from 'react-icons/fi';
import { searchSchedules } from '@/lib/apiService';
import { getScheduleColor, type Schedule } from '@/types/schedule';

const DEBOUNCE_MS = 300;

/** 일정을 시작 날짜의 달('yyyy-MM')별로 묶는다. 달은 최신부터, 달 안은 날짜·시간 순. */
export function groupSchedulesByMonth(schedules: Schedule[]): { month: string; items: Schedule[] }[] {
  const map = new Map<string, Schedule[]>();
  for (const s of schedules) {
    const key = (s.startDate || '').slice(0, 7);
    if (!key) continue;
    const list = map.get(key);
    if (list) list.push(s);
    else map.set(key, [s]);
  }
  return Array.from(map.entries())
    .sort((a, b) => b[0].localeCompare(a[0]))
    .map(([month, items]) => ({
      month,
      items: items.sort((a, b) =>
        `${a.startDate}${a.startTime || ''}`.localeCompare(`${b.startDate}${b.startTime || ''}`)
      ),
    }));
}

interface Props {
  /** 검색칸에 입력된 그대로의 검색어 — 디바운스는 여기서 한다 */
  keyword: string;
  /** 구분 표시 이름 */
  categoryText: (schedule: Schedule) => string;
  onSelect: (schedule: Schedule) => void;
}

/** 일정 검색 결과 — 오늘 기준 2년 전~1년 뒤를 달별로 묶어 보여 준다 */
export default function ScheduleSearchResults({ keyword, categoryText, onSelect }: Props) {
  const [results, setResults] = useState<Schedule[]>([]);
  const [status, setStatus] = useState<'loading' | 'done' | 'error'>('loading');
  const [retryTick, setRetryTick] = useState(0);
  const requestRef = useRef(0);
  const query = keyword.trim();

  useEffect(() => {
    if (!query) return;
    setStatus('loading');
    const requestId = ++requestRef.current;
    const timer = setTimeout(async () => {
      try {
        const today = new Date();
        const data = await searchSchedules(
          format(subYears(today, 2), 'yyyy-MM-dd'),
          format(addYears(today, 1), 'yyyy-MM-dd'),
          query
        );
        if (requestId !== requestRef.current) return;
        setResults(Array.isArray(data) ? data : data?.schedules || []);
        setStatus('done');
      } catch (error) {
        if (requestId !== requestRef.current) return;
        console.error('일정 검색 실패:', error);
        setStatus('error');
      }
    }, DEBOUNCE_MS);
    return () => clearTimeout(timer);
  }, [query, retryTick]);

  const groups = useMemo(() => groupSchedulesByMonth(results), [results]);

  if (status === 'loading') {
    return (
      <VStack gap={3} style={{ padding: 'var(--spacing-6)' }} role="status" aria-label="일정을 찾는 중">
        {[0, 1, 2, 3].map((i) => (
          <Skeleton key={i} width="100%" height={40} radius={2} index={i} />
        ))}
      </VStack>
    );
  }
  if (status === 'error') {
    return (
      <div style={{ padding: 'var(--spacing-6)' }}>
        <EmptyState
          icon={<Icon icon={FiSearch} size="lg" color="tertiary" />}
          title="일정을 찾지 못했습니다"
          description="잠시 뒤 다시 시도해 주세요."
          actions={<Button label="다시 시도" variant="ghost" size="sm" onClick={() => setRetryTick((n) => n + 1)} />}
        />
      </div>
    );
  }
  if (groups.length === 0) {
    return (
      <div style={{ padding: 'var(--spacing-6)' }}>
        <EmptyState
          icon={<Icon icon={FiSearch} size="lg" color="tertiary" />}
          title="검색 결과가 없습니다"
          description="일정 제목·내용으로 찾습니다. 오늘 기준 2년 전부터 1년 뒤까지 살펴봅니다."
        />
      </div>
    );
  }

  return (
    <div className="carev-schedsearch-list" aria-live="polite">
      {groups.map((group) => (
        <section key={group.month}>
          <div className="carev-schedsearch-month">
            <Text type="label" weight="semibold" color="secondary">
              {group.month.slice(0, 4)}년 {Number(group.month.slice(5, 7))}월 · {group.items.length}건
            </Text>
          </div>
          {group.items.map((s) => {
            const d = s.startDate.slice(0, 10);
            const multi = s.endDate && s.endDate.slice(0, 10) !== d;
            return (
              <button key={s.id} type="button" className="carev-schedsearch-item" onClick={() => onSelect(s)}>
                <span className="carev-schedsearch-date">
                  <Text type="supporting" color="secondary" hasTabularNumbers>
                    {d.slice(5, 7)}.{d.slice(8, 10)}{multi ? ` ~ ${s.endDate.slice(5, 7)}.${s.endDate.slice(8, 10)}` : ''}
                  </Text>
                </span>
                <span
                  aria-hidden
                  style={{ width: 10, height: 10, borderRadius: 'var(--radius-full)', flexShrink: 0, background: getScheduleColor(s) }}
                />
                <span className="carev-schedsearch-title">
                  <Text type="body" weight="medium" color="primary">{s.title}</Text>
                </span>
                <Text type="supporting" color="secondary">{categoryText(s)}</Text>
              </button>
            );
          })}
        </section>
      ))}
    </div>
  );
}
