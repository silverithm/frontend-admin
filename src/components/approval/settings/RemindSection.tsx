'use client';

import { useEffect, useState } from 'react';
import { Card } from '@astryxdesign/core/Card';
import { VStack } from '@astryxdesign/core/Stack';
import { Text } from '@astryxdesign/core/Text';
import { Banner } from '@astryxdesign/core/Banner';
import { Selector } from '@astryxdesign/core/Selector';
import SectionHeader from '@/components/SectionHeader';
import { getApprovalFlowSettings, updateApprovalFlowSettings } from '@/lib/apiService';
import { remindHoursFromValue, remindOptionsFor, remindValue } from '@/lib/approvalRemind';

/** 관리자 — 결재가 오래 멈춰 있으면 그 차례인 사람에게 다시 알려 주는 시간 */
export default function RemindSection() {
  const [hours, setHours] = useState<number | null | undefined>(undefined);
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    let cancelled = false;
    getApprovalFlowSettings()
      .then((settings) => { if (!cancelled) setHours(settings.remindHours); })
      .catch((e) => { if (!cancelled) setError(e instanceof Error ? e.message : '설정을 불러오지 못했어요'); });
    return () => { cancelled = true; };
  }, []);

  const change = async (value: string) => {
    const next = remindHoursFromValue(value);
    const before = hours;
    setHours(next);
    setIsSaving(true);
    setError('');
    try {
      await updateApprovalFlowSettings({ remindHours: next });
    } catch (e) {
      setHours(before);
      setError(e instanceof Error ? e.message : '설정을 바꾸지 못했어요');
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <Card padding={4}>
      <VStack gap={3}>
        <SectionHeader
          level={4}
          title="미결재 알림"
          description="결재가 한 사람에게서 오래 멈춰 있으면 그 사람에게 다시 알려요."
        />
        {error && <Banner status="error" container="section" title={error} />}
        <div style={{ width: 260 }}>
          <Selector
            label="오래 기다리면 알려요"
            value={hours === undefined ? '' : remindValue(hours)}
            options={remindOptionsFor(hours ?? null)}
            isDisabled={hours === undefined || isSaving}
            onChange={(value) => change(value || 'off')}
          />
        </div>
        <Text type="supporting" color="secondary">
          평일 오전 9시부터 오후 6시 사이에 알리고, 같은 결재는 최대 3번까지만 알려요.
        </Text>
      </VStack>
    </Card>
  );
}
