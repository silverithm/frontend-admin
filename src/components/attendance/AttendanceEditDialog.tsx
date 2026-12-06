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
import { saveAttendanceRecord } from '@/lib/apiService';
import { parseHm, toHm, weekdayOf } from '@/lib/attendanceDisplay';

export interface EditTarget {
  /** 직원은 memberId, 관리자는 personId("admin_3") */
  memberId?: number;
  personId?: string;
  name: string;
  date: string;
  checkIn: string | null;
  checkOut: string | null;
  note?: string | null;
}

interface Props {
  target: EditTarget | null;
  onClose: () => void;
  onSaved: () => void;
  onNotification: (message: string, type: 'success' | 'error' | 'info') => void;
}

/** 출퇴근 시간 직접 고치기 — 못 찍었거나 잘못 찍힌 날을 메모와 함께 바로잡는다. 고친 기록은 '직접 입력'으로 표시된다 */
export function AttendanceEditDialog({ target, onClose, onSaved, onNotification }: Props) {
  const sheetProps = useBottomSheetDialog();
  const [inValue, setInValue] = useState('');
  const [outValue, setOutValue] = useState('');
  const [note, setNote] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!target) return;
    setInValue(toHm(target.checkIn));
    setOutValue(toHm(target.checkOut));
    setNote(target.note ?? '');
  }, [target]);

  if (!target) return null;
  const inParsed = parseHm(inValue);
  const outParsed = parseHm(outValue);
  const inBad = !inParsed.ok;
  const outBad = !outParsed.ok;
  const reversed = inParsed.ok && outParsed.ok && inParsed.value && outParsed.value && outParsed.value < inParsed.value;

  const save = async () => {
    if (!inParsed.ok || !outParsed.ok) return;
    setSaving(true);
    try {
      await saveAttendanceRecord({
        ...(target.personId ? { personId: target.personId } : { memberId: target.memberId }),
        date: target.date,
        checkInTime: inParsed.value,
        checkOutTime: outParsed.value,
        note: note.trim() || undefined,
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

  return (
    <Dialog isOpen onOpenChange={(o) => { if (!o) onClose(); }} purpose="form" width={440} {...sheetProps}>
      <Layout
        header={<DialogHeader title="출퇴근 시간 고치기" onOpenChange={(o) => { if (!o) onClose(); }} />}
        content={
          <LayoutContent>
            <VStack gap={3}>
              <Text type="body" color="secondary">
                <Text as="span" weight="bold" color="primary">{target.name}</Text>님 · {target.date} ({weekdayOf(target.date)})
              </Text>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 'var(--spacing-3)' }}>
                <TextInput label="출근" value={inValue} onChange={setInValue} placeholder="09:00"
                  status={inBad ? { type: 'error', message: '09:00처럼 적어 주세요' } : undefined} />
                <TextInput label="퇴근" value={outValue} onChange={setOutValue} placeholder="18:00"
                  status={outBad ? { type: 'error', message: '18:00처럼 적어 주세요' } : undefined} />
              </div>
              <Text type="supporting" color="secondary">
                24시간 형식(예: 09:00)으로 적어 주세요. 비우면 그 시간은 없는 것으로 해요.
              </Text>
              {reversed && <Text type="supporting" style={{ color: 'var(--color-text-yellow)' }}>퇴근이 출근보다 빨라요. 맞는지 확인해 주세요</Text>}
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
              <Button label="저장" variant="primary" onClick={save} isLoading={saving} isDisabled={inBad || outBad || saving} />
            </HStack>
          </LayoutFooter>
        }
      />
    </Dialog>
  );
}
