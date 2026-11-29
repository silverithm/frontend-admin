'use client';

import { useMemo, useRef } from 'react';
import { dueChoices, dueChoiceLabel } from '@/lib/chatTask';
import { seoulToday } from '@/lib/workTasks';

interface Props {
  /** 고른 기한 'yyyy-MM-dd', 없음이면 null */
  value: string | null;
  onChange: (value: string | null) => void;
}

/** 업무 기한 고르기 — 없음(기본) / 오늘 / 내일 / 이번 주 금 / 날짜… */
export function ChatDueChips({ value, onChange }: Props) {
  const today = seoulToday();
  const choices = useMemo(() => dueChoices(today), [today]);
  const dateRef = useRef<HTMLInputElement>(null);
  const custom = value !== null && !choices.some((c) => c.value === value);

  return (
    <div className="carev-due" role="group" aria-label="기한">
      <span className="carev-due-label">기한</span>
      {choices.map((c) => (
        <button key={c.key} type="button" className="carev-due-chip" aria-pressed={value === c.value} onClick={() => onChange(c.value)}>
          {c.label}
        </button>
      ))}
      <span className="carev-due-date">
        <button type="button" className="carev-due-chip" aria-pressed={custom}
          onClick={() => { const el = dateRef.current; if (el?.showPicker) el.showPicker(); else el?.focus(); }}>
          {custom && value ? dueChoiceLabel(value) : '날짜…'}
        </button>
        <input ref={dateRef} type="date" className="carev-due-input" tabIndex={-1} aria-label="기한 날짜 고르기"
          min={today} value={custom && value ? value : ''} onChange={(e) => onChange(e.target.value || null)} />
      </span>
    </div>
  );
}
