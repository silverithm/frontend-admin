'use client';

import { useEffect, useState } from 'react';
import { Card } from '@astryxdesign/core/Card';
import { Button } from '@astryxdesign/core/Button';
import { Text } from '@astryxdesign/core/Text';
import { VStack, HStack } from '@astryxdesign/core/Stack';
import { Badge } from '@astryxdesign/core/Badge';
import { getApprovalSettings, updateApprovalSettings, type ApprovalSettings } from '@/lib/apiService';

const YEAR_CHOICES: Array<{ value: number | null; label: string }> = [
  { value: null, label: '정하지 않음' },
  { value: 3, label: '3년' },
  { value: 5, label: '5년' },
  { value: 10, label: '10년' },
];

/**
 * 결재 문서 보존 — 삭제 잠금과 보존 기간 (관리자). 처음 값은 둘 다 꺼짐이라 지금 동작과 같다.
 * 문서형(시험용)을 켠 회사에서만 보인다.
 */
export default function ApprovalRetentionSettings() {
  const [settings, setSettings] = useState<ApprovalSettings | null>(null);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    getApprovalSettings().then((s) => { if (alive) setSettings(s); });
    return () => { alive = false; };
  }, []);

  if (!settings || !settings.docEnabled) return null;

  const save = async (patch: Partial<Pick<ApprovalSettings, 'deleteLock' | 'retentionYears'>>) => {
    setSaving(true);
    setMessage(null);
    try {
      await updateApprovalSettings(patch);
      setSettings({ ...settings, ...patch });
      setMessage('저장했어요.');
    } catch (error) {
      setMessage(error instanceof Error ? error.message : '저장하지 못했어요. 잠시 뒤 다시 해 주세요.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Card padding={4}>
      <VStack gap={3}>
        <HStack gap={2} vAlign="center">
          <Text weight="semibold">결재 문서 보존</Text>
          <Badge variant="orange" label="시험용" />
        </HStack>
        <HStack gap={3} vAlign="center" wrap="wrap">
          <Text>문서 삭제 잠금</Text>
          <Button
            aria-pressed={settings.deleteLock}
            aria-label={`문서 삭제 잠금 ${settings.deleteLock ? '켜짐, 누르면 꺼요' : '꺼짐, 누르면 켜요'}`}
            label={settings.deleteLock ? '켜짐 — 끄기' : '꺼짐 — 켜기'}
            variant={settings.deleteLock ? 'primary' : 'secondary'}
            size="sm"
            isLoading={saving}
            onClick={() => save({ deleteLock: !settings.deleteLock })}
          />
          <Text type="supporting" color="secondary">켜면 승인·반려가 끝난 문서는 지울 수 없어요.</Text>
        </HStack>
        <HStack gap={3} vAlign="center" wrap="wrap">
          <Text>보존 기간</Text>
          {YEAR_CHOICES.map((c) => (
            <Button
              key={String(c.value)}
              label={c.label}
              size="sm"
              variant={settings.retentionYears === c.value ? 'primary' : 'secondary'}
              isDisabled={saving}
              onClick={() => save({ retentionYears: c.value })}
            />
          ))}
          <Text type="supporting" color="secondary">정한 기간 안의 문서는 지울 수 없어요.</Text>
        </HStack>
        {message && <div role="status" aria-live="polite"><Text type="supporting" color="secondary">{message}</Text></div>}
      </VStack>
    </Card>
  );
}
