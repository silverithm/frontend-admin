'use client';

import { useEffect, useState } from 'react';
import { Card } from '@astryxdesign/core/Card';
import { VStack, HStack } from '@astryxdesign/core/Stack';
import { Text } from '@astryxdesign/core/Text';
import { Heading } from '@astryxdesign/core/Heading';
import { Button } from '@astryxdesign/core/Button';
import { Badge } from '@astryxdesign/core/Badge';
import { Banner } from '@astryxdesign/core/Banner';
import { Switch } from '@astryxdesign/core/Switch';
import { SegmentedControlItem } from '@astryxdesign/core/SegmentedControl';
import { SegmentedControl } from '@/components/ui/SlidingSegmentedControl';

import { Loading } from '@/components/Loading';
import { getHomeSettings, saveHomeSettings, type HomeSettings } from '@/lib/apiService';
import { HOME_RADIUS_OPTIONS, DEFAULT_HOME_RADIUS_M, sameSettings, homeSettingsSummary, homeSettingsDefaultOpen } from '@/lib/attendanceHome';
import styles from './AttendanceHome.module.css';

interface Props {
  onNotification: (message: string, type: 'success' | 'error' | 'info') => void;
}

const toDraft = (s: HomeSettings): HomeSettings => ({
  homeCheckOn: !!s.homeCheckOn,
  homeRadiusM: s.homeRadiusM || DEFAULT_HOME_RADIUS_M,
  homeRegisterOn: !!s.homeRegisterOn,
});

const OPEN_KEY = 'attend-home-settings-open';

function readStored(): string | null {
  try { return window.localStorage.getItem(OPEN_KEY); } catch { return null; }
}
function writeStored(open: boolean) {
  try { window.localStorage.setItem(OPEN_KEY, open ? '1' : '0'); } catch { /* 저장소를 못 써도 화면은 그대로 동작 */ }
}

/** 어르신 댁 출퇴근 설정 — 켜기·허용 거리·댁 앞 위치 등록 허용. 켜면 모든 직원 앱에 '어르신 댁에서'가 생긴다 */
export function AttendanceHomeSettings({ onNotification }: Props) {
  const [saved, setSaved] = useState<HomeSettings | null>(null);
  const [draft, setDraft] = useState<HomeSettings | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  // 사용자가 직접 고른 값(없으면 켜져 있을 때 접고 꺼져 있을 때 펼침)
  const [chosen, setChosen] = useState<boolean | null>(null);

  useEffect(() => {
    let alive = true;
    getHomeSettings()
      .then((s) => { if (alive) { const d = toDraft(s); setSaved(d); setDraft(d); } })
      .catch((e) => { if (alive) setLoadError(e instanceof Error ? e.message : '설정을 불러오지 못했어요'); });
    return () => { alive = false; };
  }, []);

  if (loadError) return <Banner status="error" title="어르신 댁 출퇴근 설정을 불러오지 못했어요" description={loadError} container="section" />;
  if (!saved || !draft) return <Loading size="section" label="설정을 불러오는 중…" />;

  const open = chosen ?? homeSettingsDefaultOpen(saved.homeCheckOn, readStored());
  const toggle = () => {
    writeStored(!open);
    setChosen(!open);
  };
  const dirty = !sameSettings(draft, saved);
  const patch = (p: Partial<HomeSettings>) => setDraft((d) => (d ? { ...d, ...p } : d));

  const save = async () => {
    setSaving(true);
    try {
      const next = toDraft(await saveHomeSettings(draft));
      setSaved(next);
      setDraft(next);
      onNotification('어르신 댁 출퇴근 설정을 저장했어요', 'success');
    } catch (e) {
      onNotification(e instanceof Error ? e.message : '저장하지 못했어요', 'error');
    } finally {
      setSaving(false);
    }
  };

  if (!open) {
    return (
      <Card padding={3}>
        <HStack hAlign="between" vAlign="center" gap={3} wrap="wrap">
          <HStack gap={2} vAlign="center" wrap="wrap">
            <Badge variant={saved.homeCheckOn ? 'green' : 'neutral'} label={saved.homeCheckOn ? '켜짐' : '꺼짐'} />
            <Text type="label">{homeSettingsSummary(saved)}</Text>
            {dirty && <Text type="supporting" color="secondary">저장하지 않은 변경이 있어요</Text>}
          </HStack>
          <Button label="설정 바꾸기" variant="secondary" size="sm" onClick={toggle} aria-expanded={false} />
        </HStack>
      </Card>
    );
  }

  return (
    <Card padding={4}>
      <VStack gap={4}>
        <HStack hAlign="between" vAlign="start" wrap="wrap" gap={2}>
          <VStack gap={1}>
            <Heading level={3}>어르신 댁 출퇴근</Heading>
            <Text type="supporting" color="secondary">
              켜면 직원이 앱에서 어르신 댁 근처 휴대폰 위치로 출퇴근을 찍어요. 결석 때문에 날마다 첫 집이 달라지는 송영에 맞춘 방법이에요.
            </Text>
          </VStack>
          <HStack gap={2} vAlign="center">
            <Badge variant={draft.homeCheckOn ? 'green' : 'neutral'} label={draft.homeCheckOn ? '켜짐' : '꺼짐'} />
            <Button label="접기" variant="secondary" size="sm" onClick={toggle} aria-expanded />
          </HStack>
        </HStack>

        <div className={styles.settingsRow}>
          <Switch
            label="어르신 댁 출퇴근 켜기"
            description="켜면 모든 직원 앱에 ‘어르신 댁에서’ 출퇴근이 생겨요"
            value={draft.homeCheckOn}
            onChange={(v) => patch({ homeCheckOn: v })}
          />
          <VStack gap={2}>
            <Text type="label" weight="semibold">댁에서 허용하는 거리</Text>
            <SegmentedControl label="허용 반경" value={String(draft.homeRadiusM)} onChange={(v) => patch({ homeRadiusM: Number(v) || DEFAULT_HOME_RADIUS_M })}>
              {HOME_RADIUS_OPTIONS.map((r) => (
                <SegmentedControlItem key={r} value={String(r)} label={`${r}m`} />
              ))}
            </SegmentedControl>
            <Text type="supporting" color="secondary">어르신 댁 위치에서 이 거리 안에 있을 때만 기록돼요</Text>
          </VStack>
          <Switch
            label="댁 앞에서 위치 등록"
            description="위치가 없는 어르신 댁은 직원이 댁 앞에서 직접 등록할 수 있어요"
            value={draft.homeRegisterOn}
            onChange={(v) => patch({ homeRegisterOn: v })}
          />
        </div>

        <HStack gap={2} vAlign="center" wrap="wrap">
          <Button label="저장" variant="primary" onClick={save} isLoading={saving} isDisabled={!dirty || saving} />
          {dirty && <Text type="supporting" color="secondary">바꾼 내용을 저장해야 적용돼요</Text>}
        </HStack>
      </VStack>
    </Card>
  );
}

export default AttendanceHomeSettings;
