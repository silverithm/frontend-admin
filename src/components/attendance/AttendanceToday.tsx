'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Card } from '@astryxdesign/core/Card';
import { VStack, HStack } from '@astryxdesign/core/Stack';
import { Text } from '@astryxdesign/core/Text';
import { Button } from '@astryxdesign/core/Button';
import { Badge } from '@astryxdesign/core/Badge';
import { Banner } from '@astryxdesign/core/Banner';
import { EmptyState } from '@astryxdesign/core/EmptyState';
import { Icon } from '@astryxdesign/core/Icon';
import { FiChevronLeft, FiChevronRight, FiEdit2, FiClock, FiCalendar } from 'react-icons/fi';

import styles from './AttendanceView.module.css';
import { Loading } from '@/components/Loading';
import { RefreshButton } from '@/components/ui/RefreshButton';
import { AttendanceEditDialog, type EditTarget } from '@/components/attendance/AttendanceEditDialog';
import { FilterTiles, PersonFilters } from '@/components/attendance/AttendanceViewParts';
import { getAttendanceDaily, type AttendanceDaily, type AttendanceDailyRow } from '@/lib/apiService';
import { useVisiblePolling } from '@/lib/useVisiblePolling';
import { useSeoulToday } from '@/lib/useSeoulToday';
import { seoulToday, shiftDate, weekdayOf, toHm, isTransportMethod, methodLabel, formatWorked, periodsText } from '@/lib/attendanceDisplay';
import { attendanceRowKey, recordWho } from '@/lib/attendanceHome';
import {
  attemptCountFor, canFillTime, dayCounts, dayStateOf, filterByState, groupRejected, matchPerson, rejectedTitle,
  rowOfGroup, shortWhere, stateLabel, teamOptions, type DayFilter, type DayState,
} from '@/lib/attendanceView';

interface Props {
  onNotification: (message: string, type: 'success' | 'error' | 'info') => void;
}

/** 출근·퇴근 칸 — 시간 + 짧은 장소 한 줄. 지난 날 퇴근을 안 찍었으면 '퇴근 안 찍음' */
function TimeCell({ time, method, distanceM, place, elderName, radiusM, missing }: {
  time?: string | null; method?: string | null; distanceM?: number | null; place?: string | null; elderName?: string | null; radiusM: number; missing?: boolean;
}) {
  if (!time) return missing ? <span className={styles.missingText}>퇴근 안 찍음</span> : <span className={styles.dash}>-</span>;
  const where = shortWhere(method, distanceM, place, radiusM, elderName);
  return (
    <span className={styles.timeLine}>
      <span className={styles.timeMain}>{toHm(time)}</span>
      {method === 'MANUAL' && <Badge variant="yellow" label="직접 입력" />}
      {where && <span className={styles.timeWhere} title={where.title}>{where.text}</span>}
      {isTransportMethod(method) && <span className={styles.timeWhere}>송영 · {methodLabel(method)}</span>}
    </span>
  );
}

/** 근무 시간 칸 — 합계, 하루에 두 번 이상이면 구간 한 줄 */
function WorkedCell({ r }: { r: AttendanceDailyRow }) {
  const periods = r.periods ?? [];
  const total = formatWorked(r.workedMinutes);
  if (!total && periods.length <= 1) return <span className={styles.dash}>-</span>;
  return (
    <div>
      {total && <div className={styles.workedTotal}>{total}</div>}
      {periods.length > 1 && <div className={styles.sub}>{periods.length}번 · {periodsText(periods)}</div>}
    </div>
  );
}

const STATE_BADGE: Record<DayState, 'neutral' | 'green' | 'blue' | 'yellow' | 'orange'> = {
  done: 'neutral', working: 'green', vacation: 'blue', none: 'yellow', missing: 'orange',
};

/** 하루 현황 — 누가 출근·퇴근했고 누가 아직인지, 인정 안 된 시도까지. 날짜는 지난 날도 볼 수 있다 */
export function AttendanceToday({ onNotification }: Props) {
  const [date, setDate] = useState(() => seoulToday());
  const [data, setData] = useState<AttendanceDaily | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [editing, setEditing] = useState<EditTarget | null>(null);
  const [filter, setFilter] = useState<DayFilter>('all');
  const [query, setQuery] = useState('');
  const [team, setTeam] = useState('');
  const dateInput = useRef<HTMLInputElement>(null);
  const today = useSeoulToday();
  const seq = useRef(0);
  const isPast = date < today;

  const load = useCallback(async () => {
    const mine = ++seq.current;
    try {
      const d = await getAttendanceDaily(date);
      if (mine !== seq.current) return; // 그사이 날짜를 바꿨다 — 늦게 온 옛 응답은 버린다
      setData(d);
      setError(null);
    } catch (e) {
      if (mine !== seq.current) return;
      setError(e instanceof Error ? e.message : '현황을 불러오지 못했어요');
    } finally {
      if (mine === seq.current) setLoading(false);
    }
  }, [date]);

  // 오늘을 보던 중 자정이 지나면 새 오늘로 따라간다
  const prevToday = useRef(today);
  useEffect(() => {
    const was = prevToday.current;
    prevToday.current = today;
    if (was !== today) setDate((d) => (d === was ? today : d));
  }, [today]);

  useEffect(() => { setLoading(true); void load(); }, [load]);
  // 오늘을 보고 있는 동안만 1분마다 새로 불러온다
  const firstTick = useRef(true);
  useVisiblePolling(() => {
    // 훅이 마운트 때 한 번 바로 부르므로 그 첫 호출은 건너뛴다(위 useEffect가 이미 불렀다)
    if (firstTick.current) { firstTick.current = false; return; }
    if (date === today) void load();
  }, 60000);

  // 새 날짜의 응답이 오기 전에는 이전 날짜 자료를 보이지 않는다(섞이면 다른 날에 고쳐 저장될 수 있다)
  const shown = data && data.date === date ? data : null;
  const goDate = (d: string) => { setDate(d); setFilter('all'); };

  const allRows = useMemo(() => shown?.rows ?? [], [shown]);
  const teams = useMemo(() => teamOptions(allRows), [allRows]);
  // 숫자 칸은 이름·팀으로 좁힌 사람들 기준
  const scoped = useMemo(() => allRows.filter((r) => matchPerson(r, query, team)), [allRows, query, team]);
  const counts = useMemo(() => dayCounts(date, today, scoped), [date, today, scoped]);
  const rows = useMemo(() => filterByState(date, today, scoped, filter), [date, today, scoped, filter]);
  const groups = useMemo(() => groupRejected(shown?.rejected ?? []), [shown]);

  const openEdit = (r: AttendanceDailyRow) =>
    setEditing({ ...recordWho(r), name: r.name, date, checkIn: r.checkInTime ?? null, checkOut: r.checkOutTime ?? null, periods: r.periods, note: r.note });

  const nameCell = (r: AttendanceDailyRow) => (
    <div>
      <div className={styles.nameLine}>
        <span className={styles.nameMain}>{r.name}</span>
        {r.admin && <Badge variant="neutral" label="관리자" />}
        {r.vacation && <Badge variant="blue" label={r.vacation} />}
      </div>
      <div className={styles.sub}>{[r.position, ...(r.teams && r.teams.length ? r.teams : [r.team])].filter(Boolean).filter((v, i, a) => a.indexOf(v) === i).join(' · ')}</div>
    </div>
  );
  const stateBadge = (r: AttendanceDailyRow) => {
    const st = dayStateOf(date, today, r);
    return <Badge variant={STATE_BADGE[st]} label={stateLabel(st, isPast, r.vacation)} />;
  };
  const actionButton = (r: AttendanceDailyRow) => dayStateOf(date, today, r) === 'missing' ? (
    <Button label="고치기" aria-label={`${r.name} 퇴근 시간 고치기`} variant="secondary" size="sm" onClick={() => openEdit(r)} />
  ) : (
    <Button
      label={`${r.name} 출퇴근 시간 고치기`}
      isIconOnly
      variant="ghost"
      size="sm"
      icon={<Icon icon={FiEdit2} size="sm" />}
      onClick={() => openEdit(r)}
    />
  );
  const noteCell = (r: AttendanceDailyRow) => {
    if (r.note) return <div className={styles.cellNote}>{r.note}</div>;
    const n = attemptCountFor(r, groups);
    if (n > 0 && !r.checkInTime) return <div className={`${styles.cellNote} ${styles.attemptNote}`}>인정 안 된 시도 {n}번</div>;
    return <span className={styles.dash}>-</span>;
  };
  const inCell = (r: AttendanceDailyRow) => (
    <TimeCell time={r.checkInTime} method={r.checkInMethod} distanceM={r.checkInDistanceM} place={r.checkInPlace} elderName={r.checkInElderName} radiusM={shown?.radiusM ?? 100} />
  );
  const outCell = (r: AttendanceDailyRow) => (
    <TimeCell
      time={r.checkOutTime} method={r.checkOutMethod} distanceM={r.checkOutDistanceM} place={r.checkOutPlace} elderName={r.checkOutElderName} radiusM={shown?.radiusM ?? 100}
      missing={dayStateOf(date, today, r) === 'missing'}
    />
  );

  const pickDate = () => {
    const el = dateInput.current;
    if (!el) return;
    try { el.showPicker(); } catch { el.click(); }
  };

  return (
    <VStack gap={3}>
      <div className={styles.bar}>
        <div className={styles.barGroup}>
          <Button label="이전 날" isIconOnly variant="ghost" size="sm" icon={<Icon icon={FiChevronLeft} size="sm" />} onClick={() => goDate(shiftDate(date, -1))} />
          <Text type="body" weight="semibold" className={styles.dateText}>{date} ({weekdayOf(date)})</Text>
          <Button label="다음 날" isIconOnly variant="ghost" size="sm" icon={<Icon icon={FiChevronRight} size="sm" />} onClick={() => goDate(shiftDate(date, 1))} isDisabled={date >= today} />
          {date !== today && <Button label="오늘" variant="secondary" size="sm" onClick={() => goDate(today)} />}
          <span className={styles.dateWrap}>
            <Button label="날짜 고르기" variant="secondary" size="sm" icon={<Icon icon={FiCalendar} size="sm" />} onClick={pickDate} />
            <input
              ref={dateInput}
              type="date"
              className={styles.hiddenDate}
              aria-label="날짜 고르기"
              max={today}
              onClick={pickDate}
              value={date}
              onChange={(e) => { if (e.target.value && e.target.value <= today) goDate(e.target.value); }}
            />
          </span>
        </div>
        <div className={styles.barTools}>
          <PersonFilters query={query} onQuery={setQuery} team={team} onTeam={setTeam} teams={teams} />
          <RefreshButton onRefresh={load} />
        </div>
      </div>

      {error && <Banner status="error" title="현황을 불러오지 못했어요" description={error} container="section" />}

      {!shown ? (
        error ? null : <Loading size="section" />
      ) : (
        <>
          <FilterTiles counts={counts} value={filter} onChange={setFilter} isPast={isPast} />

          {allRows.length === 0 ? (
            <EmptyState isCompact icon={<Icon icon={FiClock} size="lg" />} title="표시할 직원이 없어요" />
          ) : rows.length === 0 ? (
            <Card padding={0}><div className={styles.emptyBox}>이 조건에 맞는 직원이 없어요</div></Card>
          ) : (
            <Card padding={0}>
              <div className={styles.dayTableWrap}>
                <table className={styles.dayTable}>
                  <thead>
                    <tr>
                      <th scope="col">직원</th>
                      <th scope="col">출근</th>
                      <th scope="col">퇴근</th>
                      <th scope="col">근무 시간</th>
                      <th scope="col">상태</th>
                      <th scope="col">메모</th>
                      <th scope="col" aria-label="고치기" />
                    </tr>
                  </thead>
                  <tbody>
                    {rows.map((r) => (
                      <tr key={attendanceRowKey(r)} className={dayStateOf(date, today, r) === 'missing' ? styles.rowMissing : undefined}>
                        <td className={styles.cellName}>{nameCell(r)}</td>
                        <td>{inCell(r)}</td>
                        <td>{outCell(r)}</td>
                        <td><WorkedCell r={r} /></td>
                        <td>{stateBadge(r)}</td>
                        <td>{noteCell(r)}</td>
                        <td className={styles.cellAct}>{actionButton(r)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              {/* 좁은 화면 — 줄마다 쌓는 카드(옆으로 밀지 않아도 다 보인다) */}
              <div className={styles.dayCards}>
                {rows.map((r) => (
                  <div key={attendanceRowKey(r)} className={`${styles.dayCard} ${dayStateOf(date, today, r) === 'missing' ? styles.dayCardMissing : ''}`}>
                    <div className={styles.dayCardHead}>
                      <div style={{ flex: 1, minWidth: 0 }}>{nameCell(r)}</div>
                      {stateBadge(r)}
                      {actionButton(r)}
                    </div>
                    <div className={styles.dayCardTimes}>
                      <div><div className={styles.sub}>출근</div>{inCell(r)}</div>
                      <div><div className={styles.sub}>퇴근</div>{outCell(r)}</div>
                    </div>
                    {(r.workedMinutes != null || (r.periods?.length ?? 0) > 1) && (
                      <div className={styles.workedInline}><span className={styles.sub}>근무 시간</span><WorkedCell r={r} /></div>
                    )}
                    {(r.note || (attemptCountFor(r, groups) > 0 && !r.checkInTime)) && noteCell(r)}
                  </div>
                ))}
              </div>
            </Card>
          )}

          {groups.length > 0 && (
            <Card padding={4}>
              <VStack gap={2}>
                <div className={styles.cardTitle}>
                  <Text type="body" weight="semibold">{rejectedTitle(groups)}</Text>
                  <Text type="supporting" color="secondary">장소 밖이거나 위치가 부정확해서 거절된 시도예요. 사람마다 한 줄로 묶었어요.</Text>
                </div>
                <div className={styles.attempts}>
                  {groups.map((g) => {
                    const target = rowOfGroup(g, allRows);
                    return (
                      <div key={g.key} className={styles.attemptRow}>
                        <span className={styles.attemptWho}>{g.name}</span>
                        <Badge variant="red" label={`${g.count}번`} />
                        <span className={styles.attemptWhat}>{[g.timeText, g.reasonText].filter(Boolean).join(' · ')}</span>
                        {target && canFillTime(g, allRows) ? (
                          <Button label="시간 넣기" aria-label={`${g.name} 출퇴근 시간 넣기`} variant="secondary" size="sm" onClick={() => openEdit(target)} />
                        ) : <span />}
                      </div>
                    );
                  })}
                </div>
              </VStack>
            </Card>
          )}
        </>
      )}

      <AttendanceEditDialog target={editing} onClose={() => setEditing(null)} onSaved={() => void load()} onNotification={onNotification} />
    </VStack>
  );
}
