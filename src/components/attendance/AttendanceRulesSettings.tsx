'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { Card } from '@astryxdesign/core/Card';
import { VStack, HStack } from '@astryxdesign/core/Stack';
import { Text } from '@astryxdesign/core/Text';
import { Heading } from '@astryxdesign/core/Heading';
import { Button } from '@astryxdesign/core/Button';
import { Badge } from '@astryxdesign/core/Badge';
import { Banner } from '@astryxdesign/core/Banner';
import { Switch } from '@astryxdesign/core/Switch';
import { TextInput } from '@astryxdesign/core/TextInput';
import { SegmentedControlItem } from '@astryxdesign/core/SegmentedControl';
import { SegmentedControl } from '@/components/ui/SlidingSegmentedControl';

import styles from './AttendanceView.module.css';
import { Loading } from '@/components/Loading';
import {
  getBreakSettings, saveBreakSettings, getAttendanceExclusions, setAttendanceExcluded, setAttendanceExcludedBulk,
  type BreakSettings, type BreakRule, type BreakWindow, type BreakMode, type AttendanceExclusion,
} from '@/lib/apiService';
import {
  sameBreak, breakProblem, hoursText, hoursToMin, windowsTotalMin, rosterFilter, MAX_WINDOWS, type RosterView,
} from '@/lib/attendanceBreak';
import { formatWorked } from '@/lib/attendanceDisplay';

interface Props {
  onNotification: (message: string, type: 'success' | 'error' | 'info') => void;
}

const MODE_HELP: Record<BreakMode, string> = {
  OFF: '꺼 두면 지금처럼 머문 시간 그대로예요.',
  WINDOW: '정해 둔 휴게시간대(예: 점심 12:00~13:00)와 근무 시간이 겹친 만큼만 빼요. 12:30에 퇴근하면 30분만 빠져요.',
  HOURS: '하루 근무가 기준 이상이면 가장 큰 기준 하나만큼 빼요(근로기준법 제54조와 같은 기본값). 구간 사이에 이미 쉰 시간(30분 이상 틈)은 던 만큼만 빼요.',
};

/** 휴게시간 관리 — 방식(끄기·휴게시간대·근무 시간 기준)을 고르고 그 기준을 더하고 고치고 지운다 */
function BreakSettingsCard({ onNotification }: Props) {
  const [saved, setSaved] = useState<BreakSettings | null>(null);
  const [draft, setDraft] = useState<BreakSettings | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    let alive = true;
    getBreakSettings()
      .then((s) => { if (alive) { setSaved(s); setDraft(s); } })
      .catch((e) => { if (alive) setError(e instanceof Error ? e.message : '설정을 불러오지 못했어요'); });
    return () => { alive = false; };
  }, []);

  if (error) return <Banner status="error" title="휴게시간 설정을 불러오지 못했어요" description={error} container="section" />;
  if (!saved || !draft) return <Loading size="section" label="설정을 불러오는 중…" />;

  const dirty = !sameBreak(draft, saved);
  const problem = breakProblem(draft);
  const setRule = (i: number, p: Partial<BreakRule>) =>
    setDraft((d) => d && { ...d, rules: d.rules.map((r, k) => (k === i ? { ...r, ...p } : r)) });
  const setWin = (i: number, p: Partial<BreakWindow>) =>
    setDraft((d) => d && { ...d, windows: d.windows.map((w, k) => (k === i ? { ...w, ...p } : w)) });
  const num = (v: string) => Math.max(0, Math.min(1440, Math.floor(Number(v.replace(/\D/g, '')) || 0)));

  const save = async () => {
    setSaving(true);
    try {
      const next = await saveBreakSettings(draft);
      setSaved(next);
      setDraft(next);
      onNotification('휴게시간 설정을 저장했어요', 'success');
    } catch (e) {
      onNotification(e instanceof Error ? e.message : '저장하지 못했어요', 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Card padding={4}>
      <div className={styles.rulesCard}>
        <HStack hAlign="between" vAlign="start" wrap="wrap" gap={2}>
          <VStack gap={1}>
            <Heading level={3}>휴게시간 관리</Heading>
            <Text type="supporting" color="secondary">
              근무 시간에서 휴게를 자동으로 빼요. 방식을 고르고 기준을 정해 두면 하루 현황·월별 기록·인쇄·엑셀·앱이 모두 같은 값으로 보여요.
            </Text>
          </VStack>
          <Badge variant={draft.mode === 'OFF' ? 'neutral' : 'green'} label={draft.mode === 'OFF' ? '꺼짐' : '켜짐'} />
        </HStack>
        <Text type="supporting" color="secondary">켜거나 기준을 바꾸면 지난 날짜(마감한 날 포함) 근무 시간도 새 기준으로 다시 계산돼 보여요.</Text>

        <SegmentedControl label="휴게 방식" value={draft.mode} onChange={(v) => setDraft((d) => d && { ...d, mode: v as BreakMode })}>
          <SegmentedControlItem value="WINDOW" label="휴게시간대" />
          <SegmentedControlItem value="HOURS" label="근무 시간 기준" />
          <SegmentedControlItem value="OFF" label="끄기" />
        </SegmentedControl>
        <Text type="supporting" color="secondary">{MODE_HELP[draft.mode]}</Text>

        {draft.mode === 'WINDOW' && (
          <VStack gap={2}>
            <HStack gap={2} vAlign="center">
              <Text type="label" weight="semibold">휴게시간대</Text>
              <Badge variant="neutral" label={`하루 ${formatWorked(windowsTotalMin(draft.windows)) || '0분'}`} />
            </HStack>
            {draft.windows.map((w, i) => (
              <div key={i} className={styles.breakRow}>
                <div className={styles.winName}>
                  <TextInput label={`휴게시간대 ${i + 1} 이름`} isLabelHidden placeholder="이름 (예: 점심)" value={w.name} onChange={(v) => setWin(i, { name: v.slice(0, 20) })} />
                </div>
                <input type="time" step={300} className={styles.timeInput} aria-label={`${w.name || `휴게시간대 ${i + 1}`} 시작`} value={w.start} onChange={(e) => setWin(i, { start: e.target.value })} />
                <span>부터</span>
                <input type="time" step={300} className={styles.timeInput} aria-label={`${w.name || `휴게시간대 ${i + 1}`} 끝`} value={w.end === '24:00' ? '23:59' : w.end} onChange={(e) => setWin(i, { end: e.target.value })} />
                <span>까지</span>
                <Button label={`휴게시간대 ${i + 1} 지우기`} variant="ghost" size="sm" onClick={() => setDraft((d) => d && { ...d, windows: d.windows.filter((_, k) => k !== i) })}>지우기</Button>
              </div>
            ))}
            {draft.windows.length < MAX_WINDOWS && (
              <div>
                <Button label="휴게시간대 더하기" variant="secondary" size="sm" onClick={() => setDraft((d) => d && { ...d, windows: [...d.windows, { name: d.windows.length === 0 ? '점심' : '휴게', start: d.windows.length === 0 ? '12:00' : '15:00', end: d.windows.length === 0 ? '13:00' : '15:20' }] })} />
              </div>
            )}
            <Text type="supporting" color="secondary">시간대끼리 겹치면 겹친 시간은 한 번만 빼요.</Text>
          </VStack>
        )}

        {draft.mode === 'HOURS' && (
          <VStack gap={2}>
            <Text type="label" weight="semibold">기준</Text>
            {draft.rules.map((r, i) => (
              <div key={i} className={styles.breakRow}>
                <span>근무가</span>
                <div className={styles.breakNum}>
                  <TextInput label={`기준 ${i + 1} 근무 시간`} isLabelHidden value={hoursText(r.afterMin)} onChange={(v) => setRule(i, { afterMin: hoursToMin(v, r.afterMin) })} />
                </div>
                <span>시간 이상이면</span>
                <div className={styles.breakNum}>
                  <TextInput label={`기준 ${i + 1} 휴게 분`} isLabelHidden value={String(r.deductMin)} onChange={(v) => setRule(i, { deductMin: num(v) })} />
                </div>
                <span>분 빼기</span>
                {draft.rules.length > 1 && (
                  <Button label={`기준 ${i + 1} 지우기`} variant="ghost" size="sm" onClick={() => setDraft((d) => d && { ...d, rules: d.rules.filter((_, k) => k !== i) })}>지우기</Button>
                )}
              </div>
            ))}
            {draft.rules.length < 6 && (
              <div>
                <Button label="기준 더하기" variant="secondary" size="sm" onClick={() => setDraft((d) => d && { ...d, rules: [...d.rules, { afterMin: 720, deductMin: 90 }] })} />
              </div>
            )}
          </VStack>
        )}

        {problem && <Banner status="warning" title={problem} container="section" />}
        <HStack gap={2} vAlign="center" wrap="wrap">
          <Button label="저장" variant="primary" onClick={save} isLoading={saving} isDisabled={!dirty || saving || !!problem} />
          {dirty && <Text type="supporting" color="secondary">바꾼 내용을 저장해야 적용돼요</Text>}
        </HStack>
      </div>
    </Card>
  );
}

const VIEW_LABEL: Record<RosterView, string> = { all: '전체', in: '명단', out: '뺀 사람' };

/** 출퇴근 명단 — 직원·관리자 전체를 한 줄씩 두고 줄마다 넣고 뺀다. 빠진 사람은 현황·월별·대시보드·앱에서 안 보인다(기록은 그대로) */
function RosterCard({ onNotification }: Props) {
  const [rows, setRows] = useState<AttendanceExclusion[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [query, setQuery] = useState('');
  const [view, setView] = useState<RosterView>('all');

  useEffect(() => {
    let alive = true;
    getAttendanceExclusions()
      .then((r) => { if (alive) setRows(r); })
      .catch((e) => { if (alive) setError(e instanceof Error ? e.message : '명단을 불러오지 못했어요'); });
    return () => { alive = false; };
  }, []);

  const toggle = useCallback(async (r: AttendanceExclusion, include: boolean) => {
    setBusy(r.personId);
    try {
      const next = await setAttendanceExcluded(r.personId, !include);
      setRows((all) => all && all.map((x) => (x.personId === next.personId ? { ...x, excluded: next.excluded, excludedBy: next.excludedBy, excludedAt: next.excludedAt } : x)));
    } catch (e) {
      onNotification(e instanceof Error ? e.message : '바꾸지 못했어요', 'error');
    } finally {
      setBusy(null);
    }
  }, [onNotification]);

  const shown = useMemo(() => rosterFilter(rows ?? [], view, query), [rows, view, query]);
  const inCount = (rows ?? []).filter((r) => !r.excluded).length;

  const bulk = async (include: boolean) => {
    const ids = shown.filter((r) => r.excluded === include).map((r) => r.personId);
    if (ids.length === 0) return;
    setBusy('*');
    try {
      await setAttendanceExcludedBulk(ids, !include);
      const set = new Set(ids);
      setRows((all) => all && all.map((x) => (set.has(x.personId) ? { ...x, excluded: !include } : x)));
      onNotification(include ? `${ids.length}명을 명단에 넣었어요` : `${ids.length}명을 명단에서 뺐어요`, 'success');
    } catch (e) {
      onNotification(e instanceof Error ? e.message : '바꾸지 못했어요', 'error');
    } finally {
      setBusy(null);
    }
  };

  if (error) return <Banner status="error" title="출퇴근 명단을 불러오지 못했어요" description={error} container="section" />;
  if (!rows) return <Loading size="section" label="명단을 불러오는 중…" />;

  return (
    <Card padding={4}>
      <div className={styles.rulesCard}>
        <HStack hAlign="between" vAlign="start" wrap="wrap" gap={2}>
          <VStack gap={1}>
            <Heading level={3}>출퇴근 명단</Heading>
            <Text type="supporting" color="secondary">
              스위치를 켠 사람만 하루 현황·월별 기록·대시보드 출근/휴무 칸·앱 관리자 목록에 보여요. 이사장·대표처럼 안 보여도 되는 분은 끄면 돼요. 출퇴근을 찍는 것은 막지 않고, 언제든 다시 켤 수 있어요.
            </Text>
          </VStack>
          <Badge variant="green" label={`명단 ${inCount}명 · 전체 ${rows.length}명`} />
        </HStack>
        <div className={styles.rosterSearch}>
          <TextInput label="이름·팀 찾기" isLabelHidden placeholder="이름·팀·직급 찾기" value={query} onChange={(v) => setQuery(v.slice(0, 30))} />
        </div>
        <div className={styles.rosterBar}>
          <SegmentedControl label="명단 보기" value={view} onChange={(v) => setView(v as RosterView)}>
            {(['all', 'in', 'out'] as RosterView[]).map((v) => <SegmentedControlItem key={v} value={v} label={VIEW_LABEL[v]} />)}
          </SegmentedControl>
          <HStack gap={2} wrap="wrap">
            <Button label="보이는 사람 모두 넣기" variant="secondary" size="sm" isDisabled={busy !== null || !shown.some((r) => r.excluded)} onClick={() => void bulk(true)} />
            <Button label="보이는 사람 모두 빼기" variant="secondary" size="sm" isDisabled={busy !== null || !shown.some((r) => !r.excluded)} onClick={() => void bulk(false)} />
          </HStack>
        </div>
        <div className={styles.exclList}>
          {shown.map((r) => (
            <div key={r.personId} className={`${styles.exclRow} ${r.excluded ? styles.exclRowOut : ''}`}>
              <div className={styles.exclWho}>
                <span className={styles.nameMain}>{r.name}</span>{' '}
                {r.admin && <Badge variant="neutral" label="관리자" />}
                <div className={styles.sub}>{[r.position, r.team].filter(Boolean).join(' · ')}</div>
              </div>
              <span className={styles.sub}>{r.excluded ? '명단에서 뺌' : '명단에 있음'}</span>
              <Switch
                label={`${r.name} 출퇴근 명단에 넣기`}
                isLabelHidden
                value={!r.excluded}
                isDisabled={busy !== null}
                onChange={(v) => void toggle(r, v)}
              />
            </div>
          ))}
          {shown.length === 0 && <Text type="supporting" color="secondary">조건에 맞는 사람이 없어요</Text>}
        </div>
      </div>
    </Card>
  );
}

/** 출퇴근 근무 설정 — 휴게시간 관리 · 출퇴근 명단 */
export function AttendanceRulesSettings({ onNotification }: Props) {
  return (
    <VStack gap={4}>
      <BreakSettingsCard onNotification={onNotification} />
      <RosterCard onNotification={onNotification} />
    </VStack>
  );
}

export default AttendanceRulesSettings;
