'use client';

import { useState } from 'react';
import { useVisiblePolling } from './useVisiblePolling';
import { seoulToday } from './attendanceDisplay';

/** 한국 시간 오늘 — 화면을 열어 둔 채 자정이 지나면 1분 안에 바뀐다 */
export function useSeoulToday(): string {
  const [today, setToday] = useState(() => seoulToday());
  useVisiblePolling(() => setToday((prev) => { const t = seoulToday(); return t === prev ? prev : t; }), 30000);
  return today;
}
