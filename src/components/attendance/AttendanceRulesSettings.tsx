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

import styles from './AttendanceView.module.css';
import { Loading } from '@/components/Loading';
import {
  getBreakSettings, saveBreakSettings, getAttendanceExclusions, setAttendanceExcluded,
  type BreakSettings, type BreakRule, type AttendanceExclusion,
} from '@/lib/apiService';
import { sameBreak, breakDraftProblem, hoursText, hoursToMin } from '@/lib/attendanceBreak';

interface Props {
  onNotification: (message: string, type: 'success' | 'error' | 'info') => void;
}

/** 휴게시간 자동 빼기 — 기관 단위, 기본 꺼짐. 켜면 근무 시간 = 머문 시간 − 휴게(서버가 계산해 웹·앱·월별·인쇄·엑셀이 같다) */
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
  const problem = draft.on ? breakDraftProblem(draft.rules) : null;
  const setRule = (i: number, p: Partial<BreakRule>) =>
    setDraft((d) => d && { ...d, rules: d.rules.map((r, k) => (k === i ? { ...r, ...p } : r)) });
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
            <Heading level={3}>휴게시간 자동 빼기</Heading>
            <Text type="supporting" color="secondary">
              켜면 근무 시간을 머문 시간에서 휴게를 뺀 값으로 보여 줘요. 하루 근무가 기준 이상이면 가장 큰 기준 하나만 빼요(근로기준법 제54조와 같은 기본값).
            </Text>
          </VStack>
          <Badge variant={draft.on ? 'green' : 'neutral'} label={draft.on ? '켜짐' : '꺼짐'} />
        </HStack>
        <Text type="supporting" color="secondary">켜거나 기준을 바꾸면 지난 날짜(마감한 날 포함) 근무 시간도 새 기준으로 다시 계산돼 보여요.</Text>
        <Switch
          label="휴게시간 자동 빼기"
          description="꺼 두면 지금처럼 머문 시간 그대로예요"
          value={draft.on}
          onChange={(v) => setDraft((d) => d && { ...d, on: v })}
        />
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
                <Button label={`기준 ${i + 1} 지우기`} variant="ghost" size="sm" onClick={() => setDraft((d) => d && { ...d, rules: d.rules.filter((_, k) => k !== i) })} />
              )}
            </div>
          ))}
          {draft.rules.length < 6 && (
            <div>
              <Button label="기준 더하기" variant="secondary" size="sm" onClick={() => setDraft((d) => d && { ...d, rules: [...d.rules, { afterMin: 720, deductMin: 90 }] })} />
            </div>
          )}
        </VStack>
        {problem && <Banner status="warning" title={problem} container="section" />}
        <HStack gap={2} vAlign="center" wrap="wrap">
          <Button label="저장" variant="primary" onClick={save} isLoading={saving} isDisabled={!dirty || saving || !!problem} />
          {dirty && <Text type="supporting" color="secondary">바꾼 내용을 저장해야 적용돼요</Text>}
        </HStack>
      </div>
    </Card>
  );
}

/** 출퇴근 명단에서 빼기 — 이사장·대표처럼 출퇴근 현황에 안 보여도 되는 사람. 기록은 막지 않고 언제든 되돌린다 */
function ExclusionCard({ onNotification }: Props) {
  const [rows, setRows] = useState<AttendanceExclusion[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [query, setQuery] = useState('');

  useEffect(() => {
    let alive = true;
    getAttendanceExclusions()
      .then((r) => { if (alive) setRows(r); })
      .catch((e) => { if (alive) setError(e instanceof Error ? e.message : '명단을 불러오지 못했어요'); });
    return () => { alive = false; };
  }, []);

  const toggle = useCallback(async (r: AttendanceExclusion) => {
    setBusy(r.personId);
    try {
      const next = await setAttendanceExcluded(r.personId, !r.excluded);
      setRows((all) => all && all.map((x) => (x.personId === next.personId ? next : x)));
      onNotification(next.excluded ? `${r.name}님을 출퇴근 명단에서 뺐어요` : `${r.name}님을 명단에 되돌렸어요`, 'success');
    } catch (e) {
      onNotification(e instanceof Error ? e.message : '바꾸지 못했어요', 'error');
    } finally {
      setBusy(null);
    }
  }, [onNotification]);

  const excluded = useMemo(() => (rows ?? []).filter((r) => r.excluded), [rows]);
  const rest = useMemo(() => (rows ?? []).filter((r) => !r.excluded && (!query.trim() || r.name.includes(query.trim()))), [rows, query]);

  if (error) return <Banner status="error" title="출퇴근 명단을 불러오지 못했어요" description={error} container="section" />;
  if (!rows) return <Loading size="section" label="명단을 불러오는 중…" />;

  const line = (r: AttendanceExclusion) => (
    <div key={r.personId} className={styles.exclRow}>
      <div className={styles.exclWho}>
        <span className={styles.nameMain}>{r.name}</span>{' '}
        {r.admin && <Badge variant="neutral" label="관리자" />}
        <div className={styles.sub}>{r.position ?? ''}</div>
      </div>
      <Button
        label={r.excluded ? '되돌리기' : '명단에서 빼기'}
        aria-label={r.excluded ? `${r.name} 출퇴근 명단에 되돌리기` : `${r.name} 출퇴근 명단에서 빼기`}
        variant={r.excluded ? 'primary' : 'secondary'}
        size="sm"
        isLoading={busy === r.personId}
        isDisabled={busy !== null}
        onClick={() => void toggle(r)}
      />
    </div>
  );

  return (
    <Card padding={4}>
      <div className={styles.rulesCard}>
        <VStack gap={1}>
          <Heading level={3}>출퇴근 명단에서 빼기</Heading>
          <Text type="supporting" color="secondary">
            뺀 사람은 하루 현황·월별 기록·대시보드 출근/휴무 칸·앱 관리자 목록에서 보이지 않아요. 출퇴근을 찍는 것은 막지 않고, 언제든 되돌릴 수 있어요.
          </Text>
        </VStack>
        <VStack gap={1}>
          <HStack gap={2} vAlign="center">
            <Text type="label" weight="semibold">뺀 사람</Text>
            <Badge variant={excluded.length ? 'yellow' : 'neutral'} label={`${excluded.length}명`} />
          </HStack>
          {excluded.length === 0
            ? <Text type="supporting" color="secondary">아직 뺀 사람이 없어요</Text>
            : <div className={styles.exclList}>{excluded.map(line)}</div>}
        </VStack>
        <VStack gap={1}>
          <Text type="label" weight="semibold">명단에 있는 사람</Text>
          <div className={styles.search}>
            <TextInput label="이름 찾기" isLabelHidden placeholder="이름 찾기" value={query} onChange={(v) => setQuery(v.slice(0, 30))} />
          </div>
          <div className={styles.exclList}>{rest.map(line)}</div>
          {rest.length === 0 && <Text type="supporting" color="secondary">찾는 사람이 없어요</Text>}
        </VStack>
      </div>
    </Card>
  );
}

/** 출퇴근 근무 설정 — 휴게시간 자동 빼기 · 명단에서 빼기 */
export function AttendanceRulesSettings({ onNotification }: Props) {
  return (
    <VStack gap={4}>
      <BreakSettingsCard onNotification={onNotification} />
      <ExclusionCard onNotification={onNotification} />
    </VStack>
  );
}

export default AttendanceRulesSettings;
