'use client';

import { TextInput } from '@astryxdesign/core/TextInput';
import { Selector } from '@astryxdesign/core/Selector';

import styles from './AttendanceView.module.css';
import type { DayFilter, DayCounts } from '@/lib/attendanceView';
import { filterLabel } from '@/lib/attendanceView';

const ALL_TEAMS = '__all__';

/** 이름 찾기(부분 일치) · 팀 고르기 — 하루·월별이 같이 쓴다 */
export function PersonFilters({ query, onQuery, team, onTeam, teams }: {
  query: string;
  onQuery: (v: string) => void;
  team: string;
  onTeam: (v: string) => void;
  teams: string[];
}) {
  return (
    <>
      <div className={styles.search}>
        <TextInput label="이름 찾기" isLabelHidden placeholder="이름 찾기" value={query} onChange={(v) => onQuery(v.slice(0, 30))} />
      </div>
      <div className={styles.teamPick}>
        <Selector
          label="팀 고르기"
          isLabelHidden
          value={team || ALL_TEAMS}
          onChange={(v) => onTeam(v === ALL_TEAMS ? '' : v)}
          options={[{ value: ALL_TEAMS, label: '팀 전체' }, ...teams.map((t) => ({ value: t, label: t }))]}
        />
      </div>
    </>
  );
}

const TILE_ORDER: DayFilter[] = ['all', 'working', 'done', 'missing', 'none', 'vacation'];
const TONE: Record<DayFilter, string> = {
  all: '',
  working: styles.toneGreen,
  done: '',
  missing: styles.toneOrange,
  none: styles.toneYellow,
  vacation: styles.toneBlue,
};

/** 숫자 칸 여섯 개 — 누르면 그 상태만 보고, 다시 누르면 전체 */
export function FilterTiles({ counts, value, onChange, isPast }: {
  counts: DayCounts;
  value: DayFilter;
  onChange: (v: DayFilter) => void;
  isPast: boolean;
}) {
  return (
    <div className={styles.tiles} role="group" aria-label="상태별로 걸러 보기">
      {TILE_ORDER.map((f) => {
        const on = value === f;
        const warn = f === 'missing' && isPast && counts.missing > 0;
        return (
          <button
            key={f}
            type="button"
            className={[styles.tile, on ? styles.tileOn : '', warn && !on ? styles.tileWarn : ''].filter(Boolean).join(' ')}
            aria-pressed={on}
            aria-label={`${filterLabel(f, isPast)} ${counts[f]}명${on ? ' (선택됨)' : ''}`}
            onClick={() => onChange(on && f !== 'all' ? 'all' : f)}
          >
            <span className={[styles.tileNum, f === 'missing' && counts.missing === 0 ? '' : TONE[f]].filter(Boolean).join(' ')}>{counts[f]}</span>
            <span className={styles.tileLabel}>{filterLabel(f, isPast)}</span>
          </button>
        );
      })}
    </div>
  );
}
