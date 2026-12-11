'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { VStack, HStack } from '@astryxdesign/core/Stack';
import { Text } from '@astryxdesign/core/Text';
import { Button } from '@astryxdesign/core/Button';
import { Banner } from '@astryxdesign/core/Banner';
import { EmptyState } from '@astryxdesign/core/EmptyState';
import { Icon } from '@astryxdesign/core/Icon';
import { FiChevronLeft, FiChevronRight, FiCalendar } from 'react-icons/fi';

import { Loading } from '@/components/Loading';
import { RefreshButton } from '@/components/ui/RefreshButton';
import { AttendanceEditDialog, type EditTarget } from '@/components/attendance/AttendanceEditDialog';
import { getAttendanceMonthly, type AttendanceMonthly as MonthlyData } from '@/lib/apiService';
import { attendanceRowKey, elderNameOf, recordWho } from '@/lib/attendanceHome';
import { monthDayKeys, shiftMonth, seoulMonth, weekdayOf, dayNumber, toHm, formatWorked, periodsText } from '@/lib/attendanceDisplay';

interface Props {
  onNotification: (message: string, type: 'success' | 'error' | 'info') => void;
}

/** 월별 기록 — 직원 × 날짜 표. 칸을 누르면 그날 시간을 고칠 수 있다 */
export function AttendanceMonthly({ onNotification }: Props) {
  const [month, setMonth] = useState(() => seoulMonth());
  const [data, setData] = useState<MonthlyData | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [editing, setEditing] = useState<EditTarget | null>(null);
  const thisMonth = seoulMonth();
  const days = useMemo(() => monthDayKeys(month), [month]);

  const load = useCallback(async () => {
    try {
      setData(await getAttendanceMonthly(month));
      setError(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : '기록을 불러오지 못했어요');
    } finally {
      setLoading(false);
    }
  }, [month]);

  useEffect(() => { setLoading(true); void load(); }, [load]);

  const members = data?.members ?? [];

  return (
    <VStack gap={3}>
      <HStack hAlign="between" vAlign="center" wrap="wrap" gap={2}>
        <HStack gap={1} vAlign="center">
          <Button label="이전 달" isIconOnly variant="ghost" size="sm" icon={<Icon icon={FiChevronLeft} size="sm" />} onClick={() => setMonth(shiftMonth(month, -1))} />
          <Text type="body" weight="semibold" style={{ minWidth: 110, textAlign: 'center' }}>{month.replace('-', '년 ')}월</Text>
          <Button label="다음 달" isIconOnly variant="ghost" size="sm" icon={<Icon icon={FiChevronRight} size="sm" />} onClick={() => setMonth(shiftMonth(month, 1))} isDisabled={month >= thisMonth} />
          {month !== thisMonth && <Button label="이번 달" variant="secondary" size="sm" onClick={() => setMonth(thisMonth)} />}
        </HStack>
        <HStack gap={3} vAlign="center">
          <Text type="supporting" color="secondary">위 시간은 첫 출근, 아래 시간은 마지막 퇴근 · ×2는 하루 두 번 출퇴근 · 노란 글씨는 직접 입력</Text>
          <RefreshButton onRefresh={load} />
        </HStack>
      </HStack>

      {error && <Banner status="error" title="기록을 불러오지 못했어요" description={error} container="section" />}

      {loading && !data ? (
        <Loading size="section" />
      ) : members.length === 0 ? (
        <EmptyState isCompact icon={<Icon icon={FiCalendar} size="lg" />} title="이 달 기록이 없어요" description="직원이 QR을 찍으면 여기에 쌓여요" />
      ) : (
        <div className="carev-attend-matrix-wrap">
          <table className="carev-attend-matrix">
            <thead>
              <tr>
                <th className="carev-attend-namecell" scope="col">직원</th>
                <th scope="col" style={{ minWidth: 48 }}>일수</th>
                <th scope="col" style={{ minWidth: 64 }}>시간</th>
                {days.map((d) => {
                  const wd = weekdayOf(d);
                  return (
                    <th key={d} scope="col" className={wd === '일' || wd === '토' ? 'is-weekend' : undefined}>
                      <div>{dayNumber(d)}</div>
                      <div style={{ fontWeight: 'var(--font-weight-regular)' }}>{wd}</div>
                    </th>
                  );
                })}
              </tr>
            </thead>
            <tbody>
              {members.map((m) => (
                <tr key={attendanceRowKey(m)}>
                  <th className="carev-attend-namecell" scope="row">
                    <div style={{ fontWeight: 'var(--font-weight-semibold)' }}>{m.name}</div>
                    {(m.admin || m.position) && (
                      <div style={{ color: 'var(--color-text-secondary)', fontSize: 'var(--font-size-xs, 11px)' }}>
                        {m.admin ? '관리자' : m.position}
                      </div>
                    )}
                  </th>
                  <td style={{ padding: 'var(--spacing-1) var(--spacing-2)', fontWeight: 'var(--font-weight-semibold)' }}>{m.workedDays}</td>
                  <td style={{ padding: 'var(--spacing-1) var(--spacing-2)', whiteSpace: 'nowrap' }}>{formatWorked(m.workedMinutes) || '-'}</td>
                  {days.map((d) => {
                    const rec = m.days?.[d];
                    const has = !!(rec && (rec.in || rec.out));
                    const inWhere = rec?.inMethod === 'HOME' ? ` 어르신 댁 ${elderNameOf(rec?.inElderName, rec?.inPlace)}`.trimEnd() : '';
                    const outWhere = rec?.outMethod === 'HOME' ? ` 어르신 댁 ${elderNameOf(rec?.outElderName, rec?.outPlace)}`.trimEnd() : '';
                    const periodCount = rec?.periods?.length ?? 0;
                    const worked = formatWorked(rec?.workedMinutes);
                    const label = `${m.name} ${d} ${has
                      ? (periodCount > 1
                        ? `${periodCount}번 근무 ${periodsText(rec?.periods)}${worked ? ` 합계 ${worked}` : ''}`
                        : `출근 ${toHm(rec?.in) || '없음'}${inWhere} 퇴근 ${toHm(rec?.out) || '없음'}${outWhere}${worked ? ` ${worked}` : ''}`)
                      : '기록 없음'} — 시간 고치기`;
                    return (
                      <td key={d}>
                        <button
                          type="button"
                          className="carev-attend-cell"
                          aria-label={label}
                          title={label}
                          onClick={() => setEditing({ ...recordWho(m), name: m.name, date: d, checkIn: rec?.in ?? null, checkOut: rec?.out ?? null, periods: rec?.periods })}
                        >
                          {has ? (
                            <>
                              <span className={rec?.inMethod === 'MANUAL' ? 'is-manual' : undefined}>{toHm(rec?.in) || '–'}</span>
                              <span className={rec?.outMethod === 'MANUAL' ? 'is-manual' : rec?.out ? undefined : 'is-empty'}>{toHm(rec?.out) || '–'}</span>
                              {periodCount > 1 && <span className="is-multi">×{periodCount}</span>}
                            </>
                          ) : (
                            <span className="is-empty" aria-hidden="true">·</span>
                          )}
                        </button>
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <AttendanceEditDialog target={editing} onClose={() => setEditing(null)} onSaved={() => void load()} onNotification={onNotification} />
    </VStack>
  );
}
