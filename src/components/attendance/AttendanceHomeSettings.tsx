'use client';

import { useEffect, useMemo, useState } from 'react';
import { Card } from '@astryxdesign/core/Card';
import { VStack, HStack } from '@astryxdesign/core/Stack';
import { Text } from '@astryxdesign/core/Text';
import { Heading } from '@astryxdesign/core/Heading';
import { Button } from '@astryxdesign/core/Button';
import { Badge } from '@astryxdesign/core/Badge';
import { Banner } from '@astryxdesign/core/Banner';
import { Switch } from '@astryxdesign/core/Switch';
import { TextInput } from '@astryxdesign/core/TextInput';
import { CheckboxInput } from '@astryxdesign/core/CheckboxInput';
import { SegmentedControlItem } from '@astryxdesign/core/SegmentedControl';
import { SegmentedControl } from '@/components/ui/SlidingSegmentedControl';

import { Loading } from '@/components/Loading';
import { getHomeSettings, saveHomeSettings, type HomeSettings } from '@/lib/apiService';
import {
  HOME_RADIUS_OPTIONS, DEFAULT_HOME_RADIUS_M, filterStaffCandidates, toggleStaff, homeSettingsWarning, sameSettings,
} from '@/lib/attendanceHome';
import styles from './AttendanceHome.module.css';

interface Props {
  onNotification: (message: string, type: 'success' | 'error' | 'info') => void;
}

type Draft = Omit<HomeSettings, 'people'>;

const toDraft = (s: HomeSettings): Draft => ({
  homeCheckOn: !!s.homeCheckOn,
  homeRadiusM: s.homeRadiusM || DEFAULT_HOME_RADIUS_M,
  homeRegisterOn: s.homeRegisterOn !== false,
  staff: Array.isArray(s.staff) ? s.staff : [],
});

/** 송영 담당 설정 — 어르신 댁 출퇴근 켜기·반경·송영 담당 고르기·댁 앞 위치 등록 허용 */
export function AttendanceHomeSettings({ onNotification }: Props) {
  const [saved, setSaved] = useState<HomeSettings | null>(null);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [query, setQuery] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    let alive = true;
    getHomeSettings()
      .then((s) => { if (alive) { setSaved(s); setDraft(toDraft(s)); } })
      .catch((e) => { if (alive) setLoadError(e instanceof Error ? e.message : '설정을 불러오지 못했어요'); });
    return () => { alive = false; };
  }, []);

  const people = saved?.people ?? [];
  const shown = useMemo(() => filterStaffCandidates(people, query), [people, query]);

  if (loadError) return <Banner status="error" title="송영 담당 설정을 불러오지 못했어요" description={loadError} container="section" />;
  if (!saved || !draft) return <Loading size="section" label="설정을 불러오는 중…" />;

  const dirty = !sameSettings(draft, toDraft(saved));
  const warning = homeSettingsWarning(draft);
  const patch = (p: Partial<Draft>) => setDraft((d) => (d ? { ...d, ...p } : d));

  const save = async () => {
    setSaving(true);
    try {
      const next = await saveHomeSettings(draft);
      const merged = { ...next, people: next.people?.length ? next.people : saved.people };
      setSaved(merged);
      setDraft(toDraft(merged));
      onNotification('송영 담당 설정을 저장했어요', 'success');
    } catch (e) {
      onNotification(e instanceof Error ? e.message : '저장하지 못했어요', 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Card padding={4}>
      <VStack gap={4}>
        <HStack hAlign="between" vAlign="center" wrap="wrap" gap={2}>
          <VStack gap={1}>
            <Heading level={3}>송영 담당</Heading>
            <Text type="supporting" color="secondary">
              어르신 댁 근처에서 휴대폰 위치로 출퇴근을 찍는 사람을 정해요. 차량 코스가 매일 같아도 출근 위치가 달라지는 분들을 위한 방법이에요.
            </Text>
          </VStack>
          <Badge variant={draft.homeCheckOn ? 'green' : 'neutral'} label={draft.homeCheckOn ? '켜짐' : '꺼짐'} />
        </HStack>

        <div className={styles.settingsGrid}>
          <VStack gap={4}>
            <Switch
              label="어르신 댁 출퇴근 켜기"
              description="켜면 송영 담당이 앱에서 ‘어르신 댁에서’ 출퇴근을 찍을 수 있어요"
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
              label="송영 담당이 댁 앞에서 위치 등록"
              description="위치가 없는 어르신 댁은 송영 담당이 댁 앞에서 직접 등록할 수 있어요"
              value={draft.homeRegisterOn}
              onChange={(v) => patch({ homeRegisterOn: v })}
            />
          </VStack>

          <VStack gap={2}>
            <HStack hAlign="between" vAlign="center" gap={2}>
              <Text type="label" weight="semibold">송영 담당 고르기</Text>
              <Text type="supporting" color="secondary">{draft.staff.length}명 골랐어요</Text>
            </HStack>
            {/* 찾기 칸은 줄을 꽉 채운다 */}
            <TextInput label="이름·직책으로 찾기" isLabelHidden placeholder="이름이나 직책으로 찾기" value={query} onChange={setQuery} />
            <div className={styles.peopleBox}>
              <div className={styles.peopleScroll}>
                {shown.length === 0 ? (
                  <div style={{ padding: 'var(--spacing-4)' }}>
                    <Text type="supporting" color="secondary">맞는 사람이 없어요</Text>
                  </div>
                ) : shown.map((p) => {
                  const on = draft.staff.includes(p.personId);
                  return (
                    /* 줄 전체가 눌리는 자리 — 체크박스 클릭도 줄로 올라와 한 번만 바뀐다.
                       이름(label)을 누르면 브라우저가 체크박스 클릭을 한 번 더 보내므로 label 클릭은 건너뛴다 */
                    <div
                      key={p.personId}
                      className={styles.personRow}
                      data-on={on}
                      onClick={(e) => {
                        const t = e.target as HTMLElement;
                        if (t.tagName !== 'INPUT' && t.closest('label')) return;
                        patch({ staff: toggleStaff(draft.staff, p.personId) });
                      }}
                    >
                      <CheckboxInput label={p.name} value={on} onChange={() => undefined} />
                      <span className={styles.personMain}>
                        {p.position && <Text type="supporting" color="secondary">{p.position}</Text>}
                      </span>
                      {p.admin && <Badge variant="neutral" label="관리자" />}
                    </div>
                  );
                })}
              </div>
            </div>
          </VStack>
        </div>

        {warning && <Banner status="warning" title={warning} container="section" />}

        <HStack gap={2} vAlign="center" wrap="wrap">
          <Button label="저장" variant="primary" onClick={save} isLoading={saving} isDisabled={!dirty || saving} />
          {dirty && <Text type="supporting" color="secondary">바꾼 내용을 저장해야 적용돼요</Text>}
        </HStack>
      </VStack>
    </Card>
  );
}

export default AttendanceHomeSettings;
