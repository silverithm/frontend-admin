'use client';

/** 차량 QR 보기 — 차량마다 QR 카드·인쇄·새로 만들기. 차량이 없으면 바로 추가한다(송영 일지의 차량과 같은 목록). */
import { useCallback, useState } from 'react';
import { Badge } from '@astryxdesign/core/Badge';
import { Button } from '@astryxdesign/core/Button';
import { Card } from '@astryxdesign/core/Card';
import { EmptyState } from '@astryxdesign/core/EmptyState';
import { Heading } from '@astryxdesign/core/Heading';
import { Icon } from '@astryxdesign/core/Icon';
import { Text } from '@astryxdesign/core/Text';
import { TextInput } from '@astryxdesign/core/TextInput';
import { FiPrinter, FiRefreshCw } from 'react-icons/fi';
import { ErrorBanner, LabConfirm, useNotify } from '@/components/lab/LabUi';
import { Loading } from '@/components/Loading';
import { errorText } from '@/components/lab/labFormat';
import { useRecordsLoader } from '@/components/labRecords/useRecordsLoader';
import { createTransportVehicle, listAttendVehicleQrs, reissueAttendVehicleQr } from '@/lib/lab/labApi';
import type { AttendSettings, VehicleQr } from '@/lib/lab/transportAttendTypes';
import { sanitizeQrSvg } from '@/lib/qrSvg';
import QrPrint, { type QrPrintJob } from './QrPrint';
import styles from './TransportAttend.module.css';

export default function AttendVehicleQrView({ settings }: { settings: AttendSettings }) {
  const notify = useNotify();
  const load = useCallback(() => listAttendVehicleQrs(), []);
  const qrs = useRecordsLoader(load, '차량 QR을 불러오지 못했어요', [] as VehicleQr[]);
  const [print, setPrint] = useState<QrPrintJob | null>(null);
  const [reissueFor, setReissueFor] = useState<VehicleQr | null>(null);
  const [busy, setBusy] = useState(false);
  const [vehicleNo, setVehicleNo] = useState('');
  const [label, setLabel] = useState('');

  const reissue = async () => {
    if (!reissueFor || busy) return;
    setBusy(true);
    try {
      await reissueAttendVehicleQr(reissueFor.vehicleId);
      notify('새 QR을 만들었어요. 옛 QR은 이제 쓸 수 없어요', 'success');
      setReissueFor(null);
      await qrs.reload();
    } catch (e) {
      notify(errorText(e, '차량 QR을 새로 만들지 못했어요'), 'error');
    } finally {
      setBusy(false);
    }
  };

  const addVehicle = async () => {
    const no = vehicleNo.trim();
    if (!no || busy) return;
    setBusy(true);
    try {
      // 보험 정보는 모르는 채로 둔다 — 송영 일지의 '차량·보험'에서 채운다
      await createTransportVehicle({ vehicleNo: no, label: label.trim() || null, insurer: null, policyNo: null, insuranceFrom: null, insuranceTo: null, comprehensive: false, active: true, note: null });
      notify('차량을 추가했어요', 'success');
      setVehicleNo('');
      setLabel('');
      await qrs.reload();
    } catch (e) {
      notify(errorText(e, '차량을 추가하지 못했어요'), 'error');
    } finally {
      setBusy(false);
    }
  };

  const printOne = (v: VehicleQr) =>
    setPrint({ key: Date.now(), eyebrow: settings.driveUrl.replace('https://', ''), title: v.vehicleNo, qrSvg: v.qrSvg, note: '차 안에 붙여 두세요', small: '휴대폰 카메라로 찍고 로그인하면 이 차에서 출퇴근을 눌러요' });

  return (
    <div className={styles.stack}>
      {qrs.error && <ErrorBanner message={qrs.error} onRetry={() => void qrs.reload()} />}
      <Text type="supporting" color="secondary">
        차에 붙인 QR을 찍으면 송영 구역(센터에서 {settings.areaKm}km) 안에서 출근이 인정돼요. 차량은 송영 일지의 차량·보험과 같은 목록이에요.
      </Text>

      {qrs.isLoading && qrs.data.length === 0 ? (
        <Loading size="inline" label="차량 QR을 불러오는 중..." />
      ) : qrs.data.length === 0 ? (
        <Card padding={4}>
          <div className={styles.stack}>
            <EmptyState isCompact title="등록된 송영 차량이 없어요" description="차량번호를 넣고 추가하면 바로 QR이 만들어져요." />
            <div className={styles.row}>
              <div className={styles.fill}>
                <TextInput label="차량번호" placeholder="12가3456" value={vehicleNo} onChange={(v) => setVehicleNo(v.slice(0, 20))} />
              </div>
              <div className={styles.fill}>
                <TextInput label="차종 (선택)" placeholder="카니발" value={label} onChange={(v) => setLabel(v.slice(0, 30))} />
              </div>
              <Button label="차량 추가" variant="primary" onClick={() => void addVehicle()} isLoading={busy} isDisabled={!vehicleNo.trim()} />
            </div>
          </div>
        </Card>
      ) : (
        <div className={styles.qrGrid}>
          {qrs.data.map((v) => {
            const svg = sanitizeQrSvg(v.qrSvg);
            return (
              <Card key={v.vehicleId} padding={4}>
                <div className={styles.qrCard}>
                  <div className={styles.qrBox} role="img" aria-label={`${v.vehicleNo} 차량 QR`}>
                    {svg ? <div dangerouslySetInnerHTML={{ __html: svg }} style={{ width: '100%', height: '100%' }} /> : <Text type="supporting" color="secondary">QR을 만들지 못했어요</Text>}
                  </div>
                  <div className={`${styles.stack} ${styles.fill}`}>
                    <div>
                      <div className={styles.row}>
                        <Heading level={3}>{v.vehicleNo}</Heading>
                        {!v.active && <Badge variant="neutral" label="운행 안 함" />}
                      </div>
                      {v.label && <Text type="supporting" color="secondary">{v.label}</Text>}
                    </div>
                    <div className={styles.row}>
                      <Button label="인쇄" size="sm" variant="secondary" icon={<Icon icon={FiPrinter} size="sm" />} isDisabled={!svg} onClick={() => printOne(v)} />
                      <Button label="새로 만들기" size="sm" variant="ghost" icon={<Icon icon={FiRefreshCw} size="sm" />} onClick={() => setReissueFor(v)} />
                    </div>
                  </div>
                </div>
              </Card>
            );
          })}
        </div>
      )}

      <LabConfirm
        isOpen={reissueFor !== null}
        title={`${reissueFor?.vehicleNo ?? ''} QR을 새로 만들까요?`}
        description="새로 만들면 지금 붙어 있는 옛 QR은 쓸 수 없어요. 새 QR을 인쇄해서 다시 붙여 주세요."
        actionLabel="새로 만들기"
        isLoading={busy}
        onConfirm={() => void reissue()}
        onClose={() => setReissueFor(null)}
      />
      <QrPrint job={print} onDone={() => setPrint(null)} />
    </div>
  );
}
