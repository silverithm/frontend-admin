'use client';

/** 운행을 기존 송영 운행일지로 옮긴다. 차량이 없던 운행은 차량을 먼저 고르게 한다. 같은 날·방향·차량의 일지가 있으면 덮어쓴다는 것을 알려 준다. */
import { useEffect, useState } from 'react';
import { Button } from '@astryxdesign/core/Button';
import { Dialog, DialogHeader } from '@astryxdesign/core/Dialog';
import { Layout, LayoutContent, LayoutFooter } from '@astryxdesign/core/Layout';
import { HStack, VStack } from '@astryxdesign/core/Stack';
import { Selector } from '@astryxdesign/core/Selector';
import { Text } from '@astryxdesign/core/Text';
import { Loading } from '@/components/Loading';
import { useNotify } from '@/components/lab/LabUi';
import { errorText } from '@/components/lab/labFormat';
import { getAttendTrip, listTransportVehicles, saveTransportLog } from '@/lib/lab/labApi';
import type { TransportVehicle } from '@/lib/lab/labTypes';
import { directionLabel } from '@/lib/lab/transportAttendText';
import type { TripDetail, TripSummary } from '@/lib/lab/transportAttendTypes';
import { convertBlock, tripToLogInput } from '@/lib/lab/transportTripLog';

export default function AttendTripConvertDialog({ trip, detail, onClose }: { trip: TripSummary; detail: TripDetail | null; onClose: () => void }) {
  const notify = useNotify();
  const [full, setFull] = useState<TripDetail | null>(detail);
  const [vehicles, setVehicles] = useState<TransportVehicle[]>([]);
  const [picked, setPicked] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    if (!detail) getAttendTrip(trip.id).then((d) => alive && setFull(d)).catch((e) => alive && setError(errorText(e, '운행 기록을 불러오지 못했어요')));
    if (!trip.vehicleNo) listTransportVehicles().then((v) => alive && setVehicles(v.filter((x) => x.active))).catch((e) => alive && setError(errorText(e, '차량 목록을 불러오지 못했어요')));
    return () => {
      alive = false;
    };
  }, [detail, trip.id, trip.vehicleNo]);

  const block = full ? convertBlock(full, picked) : null;
  const save = async () => {
    if (!full || saving) return;
    const input = tripToLogInput(full, picked);
    if (!input) return;
    setSaving(true);
    try {
      await saveTransportLog(input);
      notify('송영 운행일지로 옮겼어요', 'success');
      onClose();
    } catch (e) {
      setError(errorText(e, '운행일지로 옮기지 못했어요'));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog isOpen onOpenChange={(open) => !open && !saving && onClose()} purpose="info" width="min(520px, calc(100vw - 24px))" maxHeight="90vh">
      <Layout
        header={<DialogHeader title="운행일지로 옮기기" onOpenChange={(open) => !open && !saving && onClose()} />}
        content={
          <LayoutContent>
            {!full && !error ? (
              <Loading size="inline" label="불러오는 중..." />
            ) : (
              <VStack gap={3}>
                <Text type="body">
                  {trip.runDate} {directionLabel(trip.direction)} · {trip.memberName} · {trip.startedAt}
                  {trip.endedAt ? ` ~ ${trip.endedAt}` : ''}
                </Text>
                <Text type="supporting" color="secondary">
                  출발·도착 시각과 태움·내림 시각이 송영 일지의 운행일지로 들어가요. 같은 날 같은 방향·같은 차량의 운행일지가 이미 있으면 이 내용으로 바뀌어요.
                </Text>
                {!trip.vehicleNo && (
                  <Selector
                    label="차량"
                    placeholder="차량 고르기"
                    options={vehicles.map((v) => ({ value: v.vehicleNo, label: v.label ? `${v.vehicleNo} · ${v.label}` : v.vehicleNo }))}
                    value={picked ?? ''}
                    onChange={(v) => setPicked(v || null)}
                  />
                )}
                {error && <Text type="supporting" color="secondary">{error}</Text>}
              </VStack>
            )}
          </LayoutContent>
        }
        footer={
          <LayoutFooter>
            <HStack gap={2} hAlign="end">
              <Button label="닫기" variant="ghost" onClick={onClose} isDisabled={saving} />
              <Button label="옮기기" variant="primary" onClick={() => void save()} isLoading={saving} isDisabled={!full || block !== null} />
            </HStack>
          </LayoutFooter>
        }
      />
    </Dialog>
  );
}
