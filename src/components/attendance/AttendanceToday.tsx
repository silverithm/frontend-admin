'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { Card } from '@astryxdesign/core/Card';
import { VStack, HStack } from '@astryxdesign/core/Stack';
import { Text } from '@astryxdesign/core/Text';
import { Button } from '@astryxdesign/core/Button';
import { Badge } from '@astryxdesign/core/Badge';
import { Banner } from '@astryxdesign/core/Banner';
import { EmptyState } from '@astryxdesign/core/EmptyState';
import { Table } from '@astryxdesign/core/Table';
import { Icon } from '@astryxdesign/core/Icon';
import { FiChevronLeft, FiChevronRight, FiEdit2, FiClock } from 'react-icons/fi';

import styles from './AttendanceHome.module.css';
import { Loading } from '@/components/Loading';
import { RefreshButton } from '@/components/ui/RefreshButton';
import { StatRow, StatTile } from '@/components/StatTile';
import { AttendanceEditDialog, type EditTarget } from '@/components/attendance/AttendanceEditDialog';
import { getAttendanceDaily, type AttendanceDaily, type AttendanceDailyRow } from '@/lib/apiService';
import { useVisiblePolling } from '@/lib/useVisiblePolling';
import {
  seoulToday, shiftDate, weekdayOf, toHm, distanceVerdict, methodLabel, isTransportMethod, scanResultLabel,
  formatWorked, periodsText,
} from '@/lib/attendanceDisplay';
import { attendanceRowKey, attendanceWhereText, recordWho, rejectedWhereText, rejectedBadgeLabel } from '@/lib/attendanceHome';

interface Props {
  onNotification: (message: string, type: 'success' | 'error' | 'info') => void;
}

/** rowKey — 표가 줄을 가르는 키(관리자 줄은 memberId가 없어 personId) */
interface Row extends AttendanceDailyRow, Record<string, unknown> { rowKey: string }

function TimeCell({ time, method, distanceM, place, elderName, radiusM }: { time?: string | null; method?: string | null; distanceM?: number | null; place?: string | null; elderName?: string | null; radiusM: number }) {
  if (!time) return <Text type="supporting" color="disabled">-</Text>;
  const where = attendanceWhereText(method, distanceM, place, radiusM, distanceVerdict, elderName);
  return (
    <VStack gap={0}>
      <HStack gap={1} vAlign="center">
        <Text weight="semibold">{toHm(time)}</Text>
        {method === 'MANUAL' && <Badge variant="yellow" label="직접 입력" />}
      </HStack>
      {where && <Text type="supporting" color="secondary">{where}</Text>}
      {isTransportMethod(method) && (
        <Text type="supporting" color="secondary">송영 · {methodLabel(method)}</Text>
      )}
    </VStack>
  );
}

/** 근무 시간 칸 — 합계, 그리고 하루에 두 번 이상 출퇴근했으면 구간("08:00~10:00 · 16:00~") */
function WorkedCell({ r }: { r: AttendanceDailyRow }) {
  const periods = r.periods ?? [];
  const total = formatWorked(r.workedMinutes);
  if (!total && periods.length <= 1) return <Text type="supporting" color="disabled">-</Text>;
  return (
    <VStack gap={0}>
      {total && <Text weight="semibold">{total}</Text>}
      {periods.length > 1 && (
        <Text type="supporting" color="secondary">{periods.length}번 · {periodsText(periods)}</Text>
      )}
    </VStack>
  );
}

/** 오늘 현황 — 누가 출근·퇴근했고 누가 아직인지, 거절된 시도까지 */
export function AttendanceToday({ onNotification }: Props) {
  const [date, setDate] = useState(() => seoulToday());
  const [data, setData] = useState<AttendanceDaily | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [editing, setEditing] = useState<EditTarget | null>(null);
  const today = seoulToday();

  const load = useCallback(async () => {
    try {
      const d = await getAttendanceDaily(date);
      setData(d);
      setError(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : '현황을 불러오지 못했어요');
    } finally {
      setLoading(false);
    }
  }, [date]);

  useEffect(() => { setLoading(true); void load(); }, [load]);
  // 오늘을 보고 있는 동안만 1분마다 새로 불러온다
  const firstTick = useRef(true);
  useVisiblePolling(() => {
    // 훅이 마운트 때 한 번 바로 부르므로 그 첫 호출은 건너뛴다(위 useEffect가 이미 불렀다)
    if (firstTick.current) { firstTick.current = false; return; }
    if (date === today) void load();
  }, 60000);

  const rows = (data?.rows ?? []).map((r) => ({ ...r, rowKey: attendanceRowKey(r) })) as Row[];


  const nameCell = (r: Row) => (
                        <VStack gap={0}>
                          <HStack gap={2} vAlign="center" wrap="wrap">
                            <Text weight="semibold">{r.name}</Text>
                            {r.admin && <Badge variant="neutral" label="관리자" />}
                            {r.vacation && <Badge variant="blue" label={r.vacation} />}
                          </HStack>
                          <Text type="supporting" color="secondary">
                            {[r.position, r.team].filter(Boolean).filter((v, i, a) => a.indexOf(v) === i).join(' · ')}
                          </Text>
                        </VStack>
  );
  const stateBadge = (r: Row) =>
    r.checkOutTime ? <Badge variant="neutral" label="퇴근" />
      : r.checkInTime ? <Badge variant="green" label="근무 중" />
        : r.vacation ? <Badge variant="blue" label="휴가" />
          : <Badge variant="yellow" label="아직" />;
  const editButton = (r: Row) => (
                      <Button
                        label={`${r.name} 출퇴근 시간 고치기`}
                        isIconOnly
                        variant="ghost"
                        size="sm"
                        icon={<Icon icon={FiEdit2} size="sm" />}
                        onClick={() => setEditing({ ...recordWho(r), name: r.name, date, checkIn: r.checkInTime ?? null, checkOut: r.checkOutTime ?? null, periods: r.periods, note: r.note })}
                      />
  );

  return (
    <VStack gap={3}>
      <HStack hAlign="between" vAlign="center" wrap="wrap" gap={2}>
        <HStack gap={1} vAlign="center">
          <Button label="이전 날" isIconOnly variant="ghost" size="sm" icon={<Icon icon={FiChevronLeft} size="sm" />} onClick={() => setDate(shiftDate(date, -1))} />
          <Text type="body" weight="semibold" style={{ minWidth: 140, textAlign: 'center' }}>{date} ({weekdayOf(date)})</Text>
          <Button label="다음 날" isIconOnly variant="ghost" size="sm" icon={<Icon icon={FiChevronRight} size="sm" />} onClick={() => setDate(shiftDate(date, 1))} isDisabled={date >= today} />
          {date !== today && <Button label="오늘" variant="secondary" size="sm" onClick={() => setDate(today)} />}
        </HStack>
        <RefreshButton onRefresh={load} />
      </HStack>

      {error && <Banner status="error" title="현황을 불러오지 못했어요" description={error} container="section" />}

      {loading && !data ? (
        <Loading size="section" />
      ) : data ? (
        <>
          <StatRow>
            <StatTile value={data.counts.total} label="전체" />
            <StatTile value={data.counts.checkedIn} label="출근" tone="success" />
            <StatTile value={data.counts.checkedOut} label="퇴근" />
            <StatTile value={data.counts.notYet} label="아직" tone="warning" />
            <StatTile value={data.counts.onVacation} label="휴가" />
          </StatRow>

          {rows.length === 0 ? (
            <EmptyState isCompact icon={<Icon icon={FiClock} size="lg" />} title="표시할 직원이 없어요" />
          ) : (
            <Card padding={0}>
              <div className={styles.todayTable}>
              <Table
                data={rows}
                idKey="rowKey"
                hasHover
                columns={[
                  {
                    key: 'name',
                    header: '직원',
                    renderCell: nameCell,
                  },
                  {
                    key: 'in',
                    header: '출근',
                    renderCell: (r: Row) => <TimeCell time={r.checkInTime} method={r.checkInMethod} distanceM={r.checkInDistanceM} place={r.checkInPlace} elderName={r.checkInElderName} radiusM={data.radiusM} />,
                  },
                  {
                    key: 'out',
                    header: '퇴근',
                    renderCell: (r: Row) => <TimeCell time={r.checkOutTime} method={r.checkOutMethod} distanceM={r.checkOutDistanceM} place={r.checkOutPlace} elderName={r.checkOutElderName} radiusM={data.radiusM} />,
                  },
                  {
                    key: 'worked',
                    header: '근무 시간',
                    renderCell: (r: Row) => <WorkedCell r={r} />,
                  },
                  {
                    key: 'state',
                    header: '상태',
                    renderCell: stateBadge,
                  },
                  {
                    key: 'note',
                    header: '메모',
                    renderCell: (r: Row) => r.note ? <Text type="supporting" color="secondary" maxLines={2}>{r.note}</Text> : <Text type="supporting" color="disabled">-</Text>,
                  },
                  {
                    key: 'edit',
                    header: '',
                    renderCell: editButton,
                  },
                ]}
              />
              </div>
              {/* 좁은 화면 — 줄마다 쌓는 카드(옆으로 밀지 않아도 다 보인다) */}
              <div className={styles.todayCards}>
                {rows.map((r) => (
                  <div key={r.rowKey} className={styles.todayCard}>
                    <div className={styles.todayCardHead}>
                      <div style={{ flex: 1, minWidth: 0 }}>{nameCell(r)}</div>
                      {stateBadge(r)}
                      {editButton(r)}
                    </div>
                    <div className={styles.todayCardTimes}>
                      <VStack gap={0}>
                        <Text type="supporting" color="secondary">출근</Text>
                        <TimeCell time={r.checkInTime} method={r.checkInMethod} distanceM={r.checkInDistanceM} place={r.checkInPlace} elderName={r.checkInElderName} radiusM={data.radiusM} />
                      </VStack>
                      <VStack gap={0}>
                        <Text type="supporting" color="secondary">퇴근</Text>
                        <TimeCell time={r.checkOutTime} method={r.checkOutMethod} distanceM={r.checkOutDistanceM} place={r.checkOutPlace} elderName={r.checkOutElderName} radiusM={data.radiusM} />
                      </VStack>
                    </div>
                    {(r.workedMinutes != null || (r.periods?.length ?? 0) > 1) && (
                      <VStack gap={0}>
                        <Text type="supporting" color="secondary">근무 시간</Text>
                        <WorkedCell r={r} />
                      </VStack>
                    )}
                    {r.note && <Text type="supporting" color="secondary" maxLines={2}>{r.note}</Text>}
                  </div>
                ))}
              </div>
            </Card>
          )}

          {data.rejected.length > 0 && (
            <Card padding={4}>
              <VStack gap={2}>
                <Text type="body" weight="semibold">기록되지 않은 시도 {data.rejected.length}건</Text>
                <Text type="supporting" color="secondary">장소 밖이거나 위치가 부정확해서 거절된 시도예요. 필요하면 위에서 시간을 직접 고칠 수 있어요.</Text>
                <VStack gap={1}>
                  {data.rejected.map((r, i) => (
                    <HStack key={`${r.memberName}-${r.time}-${i}`} gap={2} vAlign="center" wrap="wrap">
                      <Text type="supporting" color="secondary" style={{ minWidth: 44 }}>{toHm(r.time)}</Text>
                      <Text weight="semibold">{r.memberName}</Text>
                      <Badge variant="red" label={rejectedBadgeLabel(r.method, r.result, scanResultLabel)} />
                      {rejectedWhereText(r.method, r.place, r.distanceM, r.elderName) && (
                        <Text type="supporting" color="secondary">{rejectedWhereText(r.method, r.place, r.distanceM, r.elderName)}</Text>
                      )}
                    </HStack>
                  ))}
                </VStack>
              </VStack>
            </Card>
          )}
        </>
      ) : null}

      <AttendanceEditDialog target={editing} onClose={() => setEditing(null)} onSaved={() => void load()} onNotification={onNotification} />
    </VStack>
  );
}
