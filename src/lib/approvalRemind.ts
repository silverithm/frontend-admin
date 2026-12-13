/** 미결재 알림 시간 선택지 — 서버는 1~168시간 또는 null(끔)을 받는다. 화면은 자주 쓰는 값만 보여 준다 */
export const REMIND_HOURS = [4, 8, 24, 48] as const;

export const REMIND_OPTIONS: { value: string; label: string }[] = [
  { value: 'off', label: '끔' },
  ...REMIND_HOURS.map((h) => ({ value: String(h), label: `${h}시간 넘게 기다리면 알려요` })),
];

/** 서버 값 → 선택기 값. 목록에 없는 값(직접 정한 값)도 그대로 보이게 한다 */
export function remindValue(hours: number | null): string {
  return hours == null ? 'off' : String(hours);
}

/** 선택기 값 → 서버로 보낼 값(끔은 null) */
export function remindHoursFromValue(value: string): number | null {
  if (value === 'off') return null;
  const hours = Number(value);
  return Number.isInteger(hours) && hours >= 1 && hours <= 168 ? hours : null;
}

/** 선택기에 없는 값이면 그 값을 선택지에 끼워 넣는다 (서버·다른 화면이 정한 시간이 안 보이는 것을 막는다) */
export function remindOptionsFor(hours: number | null): { value: string; label: string }[] {
  if (hours == null || REMIND_HOURS.includes(hours as typeof REMIND_HOURS[number])) return REMIND_OPTIONS;
  return [...REMIND_OPTIONS, { value: String(hours), label: `${hours}시간 넘게 기다리면 알려요` }];
}
