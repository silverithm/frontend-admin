'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { VStack, HStack } from '@astryxdesign/core/Stack';
import { Text } from '@astryxdesign/core/Text';
import { Button } from '@astryxdesign/core/Button';
import { Banner } from '@astryxdesign/core/Banner';
import { EmptyState } from '@astryxdesign/core/EmptyState';
import { Icon } from '@astryxdesign/core/Icon';
import { FiChevronLeft, FiChevronRight, FiCalendar } from 'react-icons/fi';

import styles from './AttendanceView.module.css';
import { Loading } from '@/components/Loading';
import { RefreshButton } from '@/components/ui/RefreshButton';
import { AttendanceEditDialog, type EditTarget } from '@/components/attendance/AttendanceEditDialog';
import { AttendancePersonPanel } from '@/components/attendance/AttendancePersonPanel';
import { AttendanceViewPrintHost, type ViewPrintMode } from '@/components/attendance/AttendanceViewPrint';
import { PersonFilters } from '@/components/attendance/AttendanceViewParts';
import { getAttendanceMonthly, type AttendanceMonthly as MonthlyData, type AttendanceMonthlyMember } from '@/lib/apiService';
import { useSeoulToday } from '@/lib/useSeoulToday';
import { attendanceRowKey, elderNameOf, recordWho } from '@/lib/attendanceHome';
import { monthDayKeys, shiftMonth, seoulMonth, weekdayOf, dayNumber, toHm, formatWorked, periodsText } from '@/lib/attendanceDisplay';
import {
  attendeeCount, excelFileName, matchPerson, memberSummary, monthCell, teamOptions, type MonthCell, type PersonDayLine,
} from '@/lib/attendanceView';

interface Props {
  orgName?: string | null;
  onNotification: (message: string, type: 'success' | 'error' | 'info') => void;
}

const CELL_CLASS: Record<MonthCell['kind'], string> = {
  empty: styles.cellEmpty,
  normal: '',
  manual: styles.cellManual,
  missing: styles.cellMissing,
  working: styles.cellWorking,
  vacation: styles.cellVacation,
};

/** 월별 기록 — 직원 × 날짜 표. 칸을 누르면 그날 시간을, 이름을 누르면 그 사람 한 달 기록을 연다 */
export function AttendanceMonthly({ orgName, onNotification }: Props) {
  const [month, setMonth] = useState(() => seoulMonth());
  const [data, setData] = useState<MonthlyData | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [editing, setEditing] = useState<EditTarget | null>(null);
  const [query, setQuery] = useState('');
  const [team, setTeam] = useState('');
  const [panelKey, setPanelKey] = useState<string | null>(null);
  const [printMode, setPrintMode] = useState<ViewPrintMode | null>(null);
  const today = useSeoulToday();
  const thisMonth = today.slice(0, 7);
  const seq = useRef(0);
  const [exporting, setExporting] = useState(false);
  const days = useMemo(() => monthDayKeys(month), [month]);

  const load = useCallback(async () => {
    const mine = ++seq.current;
    try {
      const d = await getAttendanceMonthly(month);
      if (mine !== seq.current) return; // 그사이 달을 바꿨다 — 늦게 온 옛 응답은 버린다
      setData(d);
      setError(null);
    } catch (e) {
      if (mine !== seq.current) return;
      setError(e instanceof Error ? e.message : '기록을 불러오지 못했어요');
    } finally {
      if (mine === seq.current) setLoading(false);
    }
  }, [month]);

  useEffect(() => { setLoading(true); void load(); }, [load]);
  // 달을 바꾸면 열려 있던 사람 창은 닫는다(다른 달 기록이라 헷갈린다)
  useEffect(() => { setPanelKey(null); }, [month]);

  // 다른 달의 자료는 새 응답이 올 때까지 보이지 않는다(섞이면 잘못된 인쇄·엑셀·고치기가 된다)
  const shown = data && data.month === month ? data : null;
  const all = useMemo(() => shown?.members ?? [], [shown]);
  const teams = useMemo(() => teamOptions(all), [all]);
  const members = useMemo(() => all.filter((m) => matchPerson(m, query, team)), [all, query, team]);
  const panelMember = panelKey ? all.find((m) => attendanceRowKey(m) === panelKey) ?? null : null;

  const editDay = (m: AttendanceMonthlyMember, date: string): EditTarget => {
    const rec = m.days?.[date];
    return { ...recordWho(m), name: m.name, date, checkIn: rec?.in ?? null, checkOut: rec?.out ?? null, periods: rec?.periods, note: rec?.note };
  };

  const exportExcel = async (list: AttendanceMonthlyMember[], personName?: string) => {
    if (exporting || !shown) return;
    setExporting(true);
    try {
      const { downloadAttendanceExcel } = await import('@/lib/attendanceExcel');
      await downloadAttendanceExcel(month, list, today, excelFileName(orgName, month, personName));
    } catch (e) {
      onNotification(e instanceof Error ? e.message : '엑셀을 만들지 못했어요', 'error');
    } finally {
      setExporting(false);
    }
  };

  const monthText = `${month.slice(0, 4)}년 ${Number(month.slice(5, 7))}월`;

  return (
    <VStack gap={3}>
      <div className={styles.bar}>
        <div className={styles.barGroup}>
          <Button label="이전 달" isIconOnly variant="ghost" size="sm" icon={<Icon icon={FiChevronLeft} size="sm" />} onClick={() => setMonth(shiftMonth(month, -1))} />
          <Text type="body" weight="semibold" className={styles.dateText}>{monthText}</Text>
          <Button label="다음 달" isIconOnly variant="ghost" size="sm" icon={<Icon icon={FiChevronRight} size="sm" />} onClick={() => setMonth(shiftMonth(month, 1))} isDisabled={month >= thisMonth} />
          {month !== thisMonth && <Button label="이번 달" variant="secondary" size="sm" onClick={() => setMonth(thisMonth)} />}
        </div>
        <div className={styles.barTools}>
          <PersonFilters query={query} onQuery={setQuery} team={team} onTeam={setTeam} teams={teams} />
          <Button label="인쇄" variant="secondary" size="sm" isDisabled={!shown || members.length === 0} onClick={() => setPrintMode('month')} />
          <Button label="엑셀 받기" variant="primary" size="sm" isDisabled={!shown || members.length === 0 || exporting} onClick={() => void exportExcel(members)} />
          <RefreshButton onRefresh={load} />
        </div>
      </div>

      <div className={styles.legend}>
        <span>위: 첫 출근 · 아래: 마지막 퇴근</span>
        <span className={styles.legendItem}><span className={`${styles.swatch} ${styles.swatchMissing}`} />퇴근 안 찍음</span>
        <span className={styles.legendItem}><span className={`${styles.swatch} ${styles.swatchVacation}`} />휴가</span>
        <span className={styles.legendItem}><span className={`${styles.swatch} ${styles.swatchManual}`} />직접 입력</span>
        <span>×2 하루 두 번</span>
        <span>이름을 누르면 한 달 기록</span>
      </div>

      {error && <Banner status="error" title="기록을 불러오지 못했어요" description={error} container="section" />}

      {!shown ? (
        error ? null : <Loading size="section" />
      ) : all.length === 0 ? (
        <EmptyState isCompact icon={<Icon icon={FiCalendar} size="lg" />} title="이 달 기록이 없어요" description="직원이 QR을 찍으면 여기에 쌓여요" />
      ) : members.length === 0 ? (
        <HStack hAlign="center"><Text type="body" color="secondary">이 조건에 맞는 직원이 없어요</Text></HStack>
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
                  const cls = [wd === '일' || wd === '토' ? 'is-weekend' : '', d === today ? styles.todayHead : ''].filter(Boolean).join(' ');
                  return (
                    <th key={d} scope="col" className={cls || undefined}>
                      <div>{dayNumber(d)}</div>
                      <div style={{ fontWeight: 'var(--font-weight-regular)' }}>{wd}</div>
                    </th>
                  );
                })}
              </tr>
            </thead>
            <tbody>
              {members.map((m) => {
                const s = memberSummary(m, today);
                return (
                  <tr key={attendanceRowKey(m)}>
                    <th className="carev-attend-namecell" scope="row">
                      <button type="button" className={styles.nameButton} onClick={() => setPanelKey(attendanceRowKey(m))} aria-label={`${m.name} 한 달 기록 보기`}>{m.name}</button>
                      {(m.admin || m.position) && (
                        <div style={{ color: 'var(--color-text-secondary)', fontSize: 'var(--font-size-xs, 11px)' }}>
                          {m.admin ? '관리자' : m.position}
                        </div>
                      )}
                    </th>
                    <td style={{ padding: 'var(--spacing-1) var(--spacing-2)', fontWeight: 'var(--font-weight-semibold)' }}>{s.workedDays}</td>
                    <td style={{ padding: 'var(--spacing-1) var(--spacing-2)', whiteSpace: 'nowrap' }}>{formatWorked(s.workedMinutes) || '-'}</td>
                    {days.map((d) => {
                      const rec = m.days?.[d];
                      const c = monthCell(rec, d, today);
                      const inWhere = rec?.inMethod === 'HOME' ? ` 어르신 댁 ${elderNameOf(rec?.inElderName, rec?.inPlace)}`.trimEnd() : '';
                      const outWhere = rec?.outMethod === 'HOME' ? ` 어르신 댁 ${elderNameOf(rec?.outElderName, rec?.outPlace)}`.trimEnd() : '';
                      const periodCount = rec?.periods?.length ?? 0;
                      const worked = formatWorked(rec?.workedMinutes);
                      const what = c.kind === 'empty' ? '기록 없음'
                        : c.kind === 'vacation' ? `${c.top}`
                          : periodCount > 1
                            ? `${periodCount}번 근무 ${periodsText(rec?.periods)}${worked ? ` 합계 ${worked}` : ''}`
                            : `출근 ${toHm(rec?.in) || '없음'}${inWhere} 퇴근 ${toHm(rec?.out) || (c.kind === 'missing' ? '안 찍음' : '없음')}${outWhere}${worked ? ` ${worked}` : ''}`;
                      const breakNote = rec?.breakMinutes ? ` (휴게 ${formatWorked(rec.breakMinutes)} 뺌${rec.breakNote ? ` — ${rec.breakNote}` : ''})` : '';
                      const label = `${m.name} ${d} ${what}${breakNote} — 시간 고치기`;
                      return (
                        <td key={d} className={d === today ? styles.todayTd : undefined}>
                          <button
                            type="button"
                            className={[styles.cell, CELL_CLASS[c.kind]].filter(Boolean).join(' ')}
                            aria-label={label}
                            title={rec?.note ? `${label} · 메모: ${rec.note}` : label}
                            onClick={() => setEditing(editDay(m, d))}
                          >
                            {c.kind === 'empty' ? (
                              <span aria-hidden="true">·</span>
                            ) : c.kind === 'vacation' ? (
                              <span>{c.top}</span>
                            ) : (
                              <>
                                <span>{c.top}</span>
                                {c.bottom && <span>{c.bottom}</span>}
                                {c.multi > 1 && <span className={styles.cellMulti}>×{c.multi}</span>}
                              </>
                            )}
                          </button>
                        </td>
                      );
                    })}
                  </tr>
                );
              })}
            </tbody>
            <tfoot>
              <tr className={styles.footRow}>
                <th className="carev-attend-namecell" scope="row" colSpan={3}>출근 인원</th>
                {days.map((d) => {
                  const n = attendeeCount(members, d, today);
                  return <td key={d}>{n == null ? '' : n}</td>;
                })}
              </tr>
            </tfoot>
          </table>
        </div>
      )}

      <AttendancePersonPanel
        member={panelMember}
        month={month}
        today={today}
        onClose={() => setPanelKey(null)}
        onEditDay={(l: PersonDayLine) => panelMember && setEditing(editDay(panelMember, l.date))}
        onPrint={() => setPrintMode('person')}
        onExcel={() => panelMember && void exportExcel([panelMember], panelMember.name)}
      />
      <AttendanceEditDialog target={editing} onClose={() => setEditing(null)} onSaved={() => void load()} onNotification={onNotification} />
      <AttendanceViewPrintHost
        mode={printMode}
        orgName={orgName}
        month={month}
        today={today}
        members={members}
        person={printMode === 'person' ? panelMember : null}
        onDone={() => setPrintMode(null)}
      />
    </VStack>
  );
}
