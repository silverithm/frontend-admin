'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { Card } from '@astryxdesign/core/Card';
import { VStack, HStack } from '@astryxdesign/core/Stack';
import { Text } from '@astryxdesign/core/Text';
import { Heading } from '@astryxdesign/core/Heading';
import { Button } from '@astryxdesign/core/Button';
import { Badge } from '@astryxdesign/core/Badge';
import { Banner } from '@astryxdesign/core/Banner';
import { Divider } from '@astryxdesign/core/Divider';
import { TextInput } from '@astryxdesign/core/TextInput';
import { Selector } from '@astryxdesign/core/Selector';
import { SegmentedControlItem } from '@astryxdesign/core/SegmentedControl';
import { SegmentedControl } from '@/components/ui/SlidingSegmentedControl';
import { Icon } from '@astryxdesign/core/Icon';
import { FiMapPin, FiPrinter, FiRefreshCw, FiCopy } from 'react-icons/fi';

import { Loading } from '@/components/Loading';
import { useConfirm } from '@/components/ConfirmDialog';
import { AttendancePrintHost, type PrintLayout } from '@/components/attendance/AttendancePrint';
import { getAttendanceSite, saveAttendanceSite, reissueAttendanceQr, type AttendanceSite } from '@/lib/apiService';
import {
  RADIUS_OPTIONS, DEFAULT_RADIUS_M, formatRadius, formatDistance, formatCoord, parseCoord, haversineM,
} from '@/lib/attendanceDisplay';
import { sanitizeQrSvg } from '@/lib/qrSvg';
import { formatListDateTime } from '@/lib/formatDate';

interface Props {
  orgName?: string | null;
  onNotification: (message: string, type: 'success' | 'error' | 'info') => void;
}

interface PcFix { lat: number; lng: number; accuracyM: number }

/** QR·위치 설정 — 센터 위치(반경)를 정하고, 벽에 붙일 QR을 인쇄한다 */
export function AttendanceSiteSettings({ orgName, onNotification }: Props) {
  const { confirm, ConfirmContainer } = useConfirm();
  const [site, setSite] = useState<AttendanceSite | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [label, setLabel] = useState('');
  const [lat, setLat] = useState('');
  const [lng, setLng] = useState('');
  const [radius, setRadius] = useState<number>(DEFAULT_RADIUS_M);
  const [saving, setSaving] = useState(false);
  const [reissuing, setReissuing] = useState(false);
  const [locating, setLocating] = useState(false);
  const [pcFix, setPcFix] = useState<PcFix | null>(null);
  const [layout, setLayout] = useState<PrintLayout>('POSTER');
  const [printing, setPrinting] = useState<PrintLayout | null>(null);

  const apply = useCallback((s: AttendanceSite) => {
    setSite(s);
    setLabel(s.addressLabel ?? '');
    setLat(formatCoord(s.latitude));
    setLng(formatCoord(s.longitude));
    setRadius(s.radiusM || DEFAULT_RADIUS_M);
  }, []);

  useEffect(() => {
    let alive = true;
    getAttendanceSite()
      .then((s) => { if (alive) apply(s); })
      .catch((e) => { if (alive) setLoadError(e instanceof Error ? e.message : '설정을 불러오지 못했어요'); });
    return () => { alive = false; };
  }, [apply]);

  const latNum = parseCoord(lat, 'lat');
  const lngNum = parseCoord(lng, 'lng');
  const coordsValid = latNum != null && lngNum != null;
  const dirty = !!site && (
    label !== (site.addressLabel ?? '') ||
    lat !== formatCoord(site.latitude) ||
    lng !== formatCoord(site.longitude) ||
    radius !== (site.radiusM || DEFAULT_RADIUS_M)
  );

  const pcGap = useMemo(() => {
    if (!pcFix || !coordsValid) return null;
    return haversineM(pcFix.lat, pcFix.lng, latNum!, lngNum!);
  }, [pcFix, coordsValid, latNum, lngNum]);

  const useThisComputer = () => {
    if (!('geolocation' in navigator)) {
      onNotification('이 브라우저는 위치를 알 수 없어요. 좌표를 직접 입력해 주세요', 'error');
      return;
    }
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const fix = { lat: pos.coords.latitude, lng: pos.coords.longitude, accuracyM: pos.coords.accuracy };
        setPcFix(fix);
        setLat(formatCoord(fix.lat));
        setLng(formatCoord(fix.lng));
        setLocating(false);
        onNotification('이 컴퓨터의 위치를 넣었어요. 저장을 눌러야 적용돼요', 'info');
      },
      (err) => {
        setLocating(false);
        onNotification(
          err.code === err.PERMISSION_DENIED
            ? '위치 사용이 막혀 있어요. 브라우저 주소창에서 위치를 허용하거나 좌표를 직접 입력해 주세요'
            : '위치를 가져오지 못했어요. 좌표를 직접 입력해 주세요',
          'error',
        );
      },
      { enableHighAccuracy: true, timeout: 15000, maximumAge: 0 },
    );
  };

  const save = async () => {
    if (!coordsValid) {
      onNotification('위도·경도를 확인해 주세요 (위도 -90~90, 경도 -180~180)', 'error');
      return;
    }
    setSaving(true);
    try {
      const s = await saveAttendanceSite({ latitude: latNum!, longitude: lngNum!, radiusM: radius, addressLabel: label.trim() });
      apply(s);
      onNotification('출퇴근 장소를 저장했어요', 'success');
    } catch (e) {
      onNotification(e instanceof Error ? e.message : '저장하지 못했어요', 'error');
    } finally {
      setSaving(false);
    }
  };

  const reissue = async () => {
    const ok = await confirm({
      title: 'QR을 새로 만들까요?',
      message: '새 QR을 만들면 벽에 붙여 둔 지금 QR은 바로 쓸 수 없게 돼요.\n새 QR을 다시 인쇄해서 붙여야 해요.',
      confirmText: 'QR 새로 만들기',
      type: 'warning',
    });
    if (!ok) return;
    setReissuing(true);
    try {
      const s = await reissueAttendanceQr();
      apply({ ...s });
      onNotification('QR을 새로 만들었어요. 새 QR을 인쇄해 붙여 주세요', 'success');
    } catch (e) {
      onNotification(e instanceof Error ? e.message : 'QR을 새로 만들지 못했어요', 'error');
    } finally {
      setReissuing(false);
    }
  };

  const copyUrl = async () => {
    if (!site?.qrUrl) return;
    try {
      await navigator.clipboard.writeText(site.qrUrl);
      onNotification('QR 주소를 복사했어요', 'success');
    } catch {
      onNotification('복사하지 못했어요', 'error');
    }
  };

  if (loadError) {
    return <Banner status="error" title="출퇴근 설정을 불러오지 못했어요" description={loadError} container="section" />;
  }
  if (!site) return <Loading size="section" label="설정을 불러오는 중…" />;

  const svg = sanitizeQrSvg(site.qrSvg);
  const canPrint = site.configured && !!svg && !dirty;

  return (
    <VStack gap={4}>
      {!site.configured && (
        <Banner
          status="warning"
          title="센터 위치를 먼저 정해 주세요"
          description="위치가 없으면 직원이 QR을 찍어도 기록되지 않아요. 아래에서 위치를 저장하면 QR을 인쇄할 수 있어요."
          container="section"
        />
      )}

      <div className="carev-attend-settings">
        {/* 위치 */}
        <Card padding={4}>
          <VStack gap={4}>
            <VStack gap={1}>
              <Heading level={3}>센터 위치</Heading>
              <Text type="supporting" color="secondary">직원 휴대폰이 이 위치에서 반경 안에 있을 때만 출퇴근이 기록돼요</Text>
            </VStack>

            <TextInput
              label="주소 이름"
              value={label}
              onChange={setLabel}
              placeholder="예: 진주시 주약동 721"
            />

            <div className="carev-attend-coords">
              <TextInput label="위도" value={lat} onChange={setLat} placeholder="35.1709043"
                status={lat && latNum == null ? { type: 'error', message: '-90 ~ 90 사이 숫자' } : undefined} />
              <TextInput label="경도" value={lng} onChange={setLng} placeholder="128.0820769"
                status={lng && lngNum == null ? { type: 'error', message: '-180 ~ 180 사이 숫자' } : undefined} />
            </div>

            <VStack gap={2} align="start">
              <Button
                label="지금 이 컴퓨터 위치로 맞추기"
                variant="secondary"
                size="sm"
                icon={<Icon icon={FiMapPin} size="sm" />}
                onClick={useThisComputer}
                isLoading={locating}
              />
              <Text type="supporting" color="secondary">
                컴퓨터 위치는 실제와 수백 m 이상 다를 수 있어요(와이파이·인터넷 주소로 추정해요). 센터 안에서 휴대폰 지도의 좌표를 보고 직접 넣는 쪽이 더 정확해요.
              </Text>
              {pcFix && (
                <Text type="supporting" color="secondary">
                  이 컴퓨터가 알려준 위치 정확도는 약 {formatDistance(pcFix.accuracyM)}이에요
                  {pcGap != null && pcGap > 0 ? ` · 입력된 좌표와 ${formatDistance(pcGap)} 떨어져 있어요` : ''}
                </Text>
              )}
            </VStack>

            <Selector
              label="허용 반경"
              value={String(radius)}
              onChange={(v) => setRadius(Number(v) || DEFAULT_RADIUS_M)}
              options={RADIUS_OPTIONS.map((r) => ({ value: String(r), label: `${formatRadius(r)} 안` }))}
            />

            <HStack gap={2} vAlign="center" wrap="wrap">
              <Button label="저장" variant="primary" onClick={save} isLoading={saving} isDisabled={!dirty || !coordsValid} />
              {site.updatedAt && (
                <Text type="supporting" color="secondary">마지막 저장 {formatListDateTime(site.updatedAt)}</Text>
              )}
            </HStack>
          </VStack>
        </Card>

        {/* QR */}
        <Card padding={4}>
          <VStack gap={4}>
            <HStack hAlign="between" vAlign="center" wrap="wrap" gap={2}>
              <VStack gap={1}>
                <Heading level={3}>출퇴근 QR</Heading>
                <Text type="supporting" color="secondary">인쇄해서 센터 입구에 붙여 주세요</Text>
              </VStack>
              <Badge variant={site.configured ? 'green' : 'yellow'} label={site.configured ? '사용 중' : '위치 필요'} />
            </HStack>

            <div className="carev-attend-qrbox" role="img" aria-label="출퇴근 QR 미리보기">
              {svg ? <div dangerouslySetInnerHTML={{ __html: svg }} /> : <Text type="supporting" color="secondary">QR을 만들지 못했어요</Text>}
            </div>

            <HStack gap={2} vAlign="center" wrap="wrap">
              <Text type="supporting" color="secondary" maxLines={1} style={{ flex: 1, minWidth: 0 }}>{site.qrUrl}</Text>
              <Button label="주소 복사" size="sm" variant="ghost" icon={<Icon icon={FiCopy} size="sm" />} onClick={copyUrl} />
            </HStack>

            <Divider />

            <VStack gap={2}>
              <Text type="body" weight="semibold">인쇄 모양</Text>
              <SegmentedControl label="인쇄 모양" value={layout} onChange={(v) => setLayout(v as PrintLayout)}>
                <SegmentedControlItem value="POSTER" label="A4 포스터" />
                <SegmentedControlItem value="CARD" label="작은 카드 (A4에 2장)" />
              </SegmentedControl>
              <Text type="supporting" color="secondary">
                {layout === 'POSTER'
                  ? '큰 QR과 3단계 안내가 A4 한 장에 들어가요. 벽이나 문에 붙이기 좋아요.'
                  : '카드 2장이 A4 한 장에 나와요. 잘라서 책상·카운터에 두기 좋아요.'}
              </Text>
              <HStack gap={2} wrap="wrap">
                <Button
                  label="인쇄하기"
                  variant="primary"
                  icon={<Icon icon={FiPrinter} size="sm" />}
                  onClick={() => setPrinting(layout)}
                  isDisabled={!canPrint}
                />
                <Button
                  label="QR 새로 만들기"
                  variant="secondary"
                  icon={<Icon icon={FiRefreshCw} size="sm" />}
                  onClick={reissue}
                  isLoading={reissuing}
                />
              </HStack>
              {dirty && site.configured && (
                <Text type="supporting" color="secondary">바꾼 위치를 저장한 뒤에 인쇄할 수 있어요</Text>
              )}
            </VStack>
          </VStack>
        </Card>
      </div>

      <AttendancePrintHost
        layout={printing}
        onDone={() => setPrinting(null)}
        qrSvg={site.qrSvg}
        orgName={orgName}
        siteLabel={site.addressLabel}
        radiusLabel={formatRadius(site.radiusM)}
      />
      <ConfirmContainer />
    </VStack>
  );
}
