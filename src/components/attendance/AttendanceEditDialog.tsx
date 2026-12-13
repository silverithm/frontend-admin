'use client';

import { useEffect, useState } from 'react';
import { Dialog, DialogHeader } from '@astryxdesign/core/Dialog';
import { Layout, LayoutContent, LayoutFooter } from '@astryxdesign/core/Layout';
import { VStack, HStack } from '@astryxdesign/core/Stack';
import { Text } from '@astryxdesign/core/Text';
import { Button } from '@astryxdesign/core/Button';
import { TextInput } from '@astryxdesign/core/TextInput';
import { TextArea } from '@astryxdesign/core/TextArea';

import { useBottomSheetDialog } from '@/hooks/useBottomSheetDialog';
import { saveAttendanceRecord, type AttendancePeriod } from '@/lib/apiService';
import { checkPeriods, editablePeriods, parseHm, weekdayOf } from '@/lib/attendanceDisplay';

export interface EditTarget {
  /** 직원은 memberId, 관리자는 personId("admin_3") */
  memberId?: number;
  personId?: string;
  name: string;
  date: string;
  checkIn: string | null;
  checkOut: string | null;
  /** 그날 근무 구간 — 하루에 출퇴근을 두 번 이상 했으면 여러 개(옛 서버는 없음) */
  periods?: AttendancePeriod[] | null;
  note?: string | null;
}

/** 하루에 넣을 수 있는 구간 수 — 서버와 같다 */
const MAX_PERIODS = 10;

interface Props {
  target: EditTarget | null;
  onClose: () => void;
  onSaved: () => void;
  onNotification: (message: string, type: 'success' | 'error' | 'info') => void;
}

/**
 * 출퇴근 시간 직접 고치기 — 못 찍었거나 잘못 찍힌 날을 메모와 함께 바로잡는다. 고친 기록은 '직접 입력'으로 표시된다.
 * 오전·오후로 나눠 일하는 날은 근무 구간(출근~퇴근)을 여러 줄 넣을 수 있다.
 */
export function AttendanceEditDialog({ target, onClose, onSaved, onNotification }: Props) {
  const sheetProps = useBottomSheetDialog();
  const [rows, setRows] = useState<{ in: string; out: string }[]>([{ in: '', out: '' }]);
  const [note, setNote] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!target) return;
    setRows(editablePeriods(target.periods, target.checkIn, target.checkOut));
    setNote(target.note ?? '');
  }, [target]);

  if (!target) return null;
  const checked = checkPeriods(rows);
  const badRows = checked.ok ? [] : checked.badRows;

  const setCell = (i: number, key: 'in' | 'out', value: string) =>
    setRows((prev) => prev.map((r, j) => (j === i ? { ...r, [key]: value } : r)));
  const addRow = () => setRows((prev) => (prev.length >= MAX_PERIODS ? prev : [...prev, { in: '', out: '' }]));
  const removeRow = (i: number) => setRows((prev) => (prev.length <= 1 ? [{ in: '', out: '' }] : prev.filter((_, j) => j !== i)));

  const save = async () => {
    if (!checked.ok) return;
    const periods = checked.value;
    setSaving(true);
    try {
      await saveAttendanceRecord({
        ...(target.personId ? { personId: target.personId } : { memberId: target.memberId }),
        date: target.date,
        // 구간을 모르는 옛 서버는 첫 출근·마지막 퇴근만 읽는다
        checkInTime: periods[0]?.checkInTime ?? null,
        checkOutTime: periods[periods.length - 1]?.checkOutTime ?? null,
        periods,
        // 메모: 그대로 두면 서버가 유지하고, 있던 메모를 다 지우면 빈 문자열로 지운다
        note: note.trim() || ((target.note ?? '').trim() ? '' : undefined),
      });
      onNotification(`${target.name}님의 기록을 고쳤어요`, 'success');
      onSaved();
      onClose();
    } catch (e) {
      onNotification(e instanceof Error ? e.message : '고치지 못했어요', 'error');
    } finally {
      setSaving(false);
    }
  };

  const multi = rows.length > 1;

  return (
    <Dialog isOpen onOpenChange={(o) => { if (!o) onClose(); }} purpose="form" width={460} {...sheetProps}>
      <Layout
        header={<DialogHeader title="출퇴근 시간 고치기" onOpenChange={(o) => { if (!o) onClose(); }} />}
        content={
          <LayoutContent>
            <VStack gap={3}>
              <Text type="body" color="secondary">
                <Text as="span" weight="bold" color="primary">{target.name}</Text>님 · {target.date} ({weekdayOf(target.date)})
              </Text>
              {rows.map((r, i) => {
                const inBad = !parseHm(r.in).ok;
                const outBad = !parseHm(r.out).ok;
                return (
                  <VStack key={i} gap={1}>
                    {multi && (
                      <HStack hAlign="between" vAlign="center">
                        <Text type="supporting" weight="semibold">{i + 1}번째 근무</Text>
                        <Button label="이 근무 빼기" variant="ghost" size="sm" onClick={() => removeRow(i)} />
                      </HStack>
                    )}
                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 'var(--spacing-3)' }}>
                      <TextInput label="출근" value={r.in} onChange={(v) => setCell(i, 'in', v)} placeholder="09:00"
                        status={inBad ? { type: 'error', message: '09:00처럼 적어 주세요' } : undefined} />
                      <TextInput label="퇴근" value={r.out} onChange={(v) => setCell(i, 'out', v)} placeholder="18:00"
                        status={outBad ? { type: 'error', message: '18:00처럼 적어 주세요' } : undefined} />
                    </div>
                  </VStack>
                );
              })}
              {rows.length < MAX_PERIODS && (
                <HStack>
                  <Button label="근무 시간 추가 (오전·오후 따로)" variant="secondary" size="sm" onClick={addRow} />
                </HStack>
              )}
              <Text type="supporting" color="secondary">
                24시간 형식(예: 09:00)으로 적어 주세요. 비우면 그 시간은 없는 것으로 해요.
              </Text>
              {checked.ok && checked.reversed.length > 0 && (
                <Text type="supporting" style={{ color: 'var(--color-text-yellow)' }}>퇴근이 출근보다 빠른 근무가 있어요. 밤을 넘긴 근무가 아니면 확인해 주세요</Text>
              )}
              {checked.ok && checked.overlap.length > 0 && (
                <Text type="supporting" style={{ color: 'var(--color-text-yellow)' }}>앞 근무의 퇴근보다 다음 근무의 출근이 빨라요. 맞는지 확인해 주세요</Text>
              )}
              <TextArea
                label="고친 이유 (메모)"
                value={note}
                onChange={setNote}
                rows={2}
                placeholder="예: 휴대폰 배터리가 꺼져 QR을 못 찍음"
              />
              <Text type="supporting" color="secondary">고친 기록은 ‘직접 입력’으로 표시돼요.</Text>
            </VStack>
          </LayoutContent>
        }
        footer={
          <LayoutFooter hasDivider>
            <HStack gap={2} hAlign="end">
              <Button label="취소" variant="ghost" onClick={onClose} />
              <Button label="저장" variant="primary" onClick={save} isLoading={saving} isDisabled={badRows.length > 0 || saving} />
            </HStack>
          </LayoutFooter>
        }
      />
    </Dialog>
  );
}
