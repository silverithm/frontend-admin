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

import { Loading } from '@/components/Loading';
import { RefreshButton } from '@/components/ui/RefreshButton';
import { StatRow, StatTile } from '@/components/StatTile';
import { AttendanceEditDialog, type EditTarget } from '@/components/attendance/AttendanceEditDialog';
import { getAttendanceDaily, type AttendanceDaily, type AttendanceDailyRow } from '@/lib/apiService';
import { useVisiblePolling } from '@/lib/useVisiblePolling';
import {
  seoulToday, shiftDate, weekdayOf, toHm, distanceVerdict, methodLabel, isTransportMethod, scanResultLabel, formatDistance,
} from '@/lib/attendanceDisplay';

interface Props {
  onNotification: (message: string, type: 'success' | 'error' | 'info') => void;
}

interface Row extends AttendanceDailyRow, Record<string, unknown> {}

function TimeCell({ time, method, distanceM, radiusM }: { time?: string | null; method?: string | null; distanceM?: number | null; radiusM: number }) {
  if (!time) return <Text type="supporting" color="disabled">-</Text>;
  return (
    <VStack gap={0}>
      <HStack gap={1} vAlign="center">
        <Text weight="semibold">{toHm(time)}</Text>
        {method === 'MANUAL' && <Badge variant="yellow" label="직접 입력" />}
      </HStack>
      {method === 'QR' && distanceM != null && (
        <Text type="supporting" color="secondary">{methodLabel(method)} · {distanceVerdict(distanceM, radiusM)}</Text>
      )}
      {isTransportMethod(method) && (
        <Text type="supporting" color="secondary">송영 · {methodLabel(method)}</Text>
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

  const rows = (data?.rows ?? []) as Row[];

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
              <Table
                data={rows}
                idKey="memberId"
                hasHover
                columns={[
                  {
                    key: 'name',
                    header: '직원',
                    renderCell: (r: Row) => {
                      return (
                        <VStack gap={0}>
                          <HStack gap={2} vAlign="center" wrap="wrap">
                            <Text weight="semibold">{r.name}</Text>
                            {r.vacation && <Badge variant="blue" label={r.vacation} />}
                          </HStack>
                          <Text type="supporting" color="secondary">
                            {[r.position, r.team].filter(Boolean).filter((v, i, a) => a.indexOf(v) === i).join(' · ')}
                          </Text>
                        </VStack>
                      );
                    },
                  },
                  {
                    key: 'in',
                    header: '출근',
                    renderCell: (r: Row) => <TimeCell time={r.checkInTime} method={r.checkInMethod} distanceM={r.checkInDistanceM} radiusM={data.radiusM} />,
                  },
                  {
                    key: 'out',
                    header: '퇴근',
                    renderCell: (r: Row) => <TimeCell time={r.checkOutTime} method={r.checkOutMethod} distanceM={r.checkOutDistanceM} radiusM={data.radiusM} />,
                  },
                  {
                    key: 'state',
                    header: '상태',
                    renderCell: (r: Row) =>
                      r.checkOutTime ? <Badge variant="neutral" label="퇴근" />
                        : r.checkInTime ? <Badge variant="green" label="근무 중" />
                          : r.vacation ? <Badge variant="blue" label="휴가" />
                            : <Badge variant="yellow" label="아직" />,
                  },
                  {
                    key: 'note',
                    header: '메모',
                    renderCell: (r: Row) => r.note ? <Text type="supporting" color="secondary" maxLines={2}>{r.note}</Text> : <Text type="supporting" color="disabled">-</Text>,
                  },
                  {
                    key: 'edit',
                    header: '',
                    renderCell: (r: Row) => (
                      <Button
                        label={`${r.name} 출퇴근 시간 고치기`}
                        isIconOnly
                        variant="ghost"
                        size="sm"
                        icon={<Icon icon={FiEdit2} size="sm" />}
                        onClick={() => setEditing({ memberId: r.memberId, name: r.name, date, checkIn: r.checkInTime ?? null, checkOut: r.checkOutTime ?? null, note: r.note })}
                      />
                    ),
                  },
                ]}
              />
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
                      <Badge variant="red" label={scanResultLabel(r.result)} />
                      {r.distanceM != null && <Text type="supporting" color="secondary">{formatDistance(r.distanceM)} 떨어짐</Text>}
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
