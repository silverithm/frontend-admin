'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { postDriveCheck } from '@/lib/lab/transportAttendApi';
import { checkResultSentence, friendlyError, geoErrorSentence } from '@/lib/lab/transportAttendText';
import type { CheckInput, DriveMe } from '@/lib/lab/transportAttendTypes';
import { geoCode, getFix, getFixOrNull } from './geo';
import type { DriveNote } from './DriveResult';

/** 출근·퇴근 버튼 글자 — 출근 전이면 출근, 출근 뒤면 퇴근 */
export function modeOf(me: Pick<DriveMe, 'checkInTime'>): { mode: 'IN' | 'OUT'; label: '출근' | '퇴근' } {
  return me.checkInTime ? { mode: 'OUT', label: '퇴근' } : { mode: 'IN', label: '출근' };
}

type CheckExtra = Partial<CheckInput> & { locationOptional?: boolean; skipLocation?: boolean; confirmed?: boolean };
type CheckFn = (card: string, method: CheckInput['method'], extra?: CheckExtra) => Promise<void>;

/** 서울 시각 HH:mm */
function seoulHm(): string {
  return new Intl.DateTimeFormat('ko-KR', { timeZone: 'Asia/Seoul', hour: '2-digit', minute: '2-digit', hour12: false }).format(new Date());
}

/**
 * 출퇴근 한 번 누르기 — 위치를 받고(방식에 따라 필수·참고), 서버에 보내고, 결과를 쉬운 문장으로 남긴다.
 * 끝나면 오늘 상태를 다시 불러온다.
 */
export function useDriveActions(me: DriveMe | null, reload: () => Promise<void>) {
  const [busy, setBusy] = useState<string | null>(null);
  const [note, setNote] = useState<DriveNote | null>(null);
  // 되묻는 줄의 '퇴근 찍기'가 그때의 최신 check를 부르게 한다
  const checkRef = useRef<CheckFn | null>(null);

  const check: CheckFn = useCallback(
    async (card: string, method: CheckInput['method'], extra: CheckExtra = {}) => {
      if (!me || busy) return;
      const { locationOptional, skipLocation, confirmed, ...rest } = extra;
      // 출근 뒤에는 단추가 모두 '퇴근'이 된다 — 아침에 잘못 눌러 퇴근이 찍히지 않게 한 번 되묻는다
      if (modeOf(me).mode === 'OUT' && !confirmed) {
        setNote({
          card,
          ok: true,
          text: `지금 ${seoulHm()}에 퇴근으로 찍을까요?`,
          confirm: {
            label: '퇴근 찍기',
            onConfirm: () => void checkRef.current?.(card, method, { ...extra, confirmed: true }),
            onCancel: () => setNote(null),
          },
        });
        return;
      }
      setBusy(card);
      setNote(null);
      try {
        const input: CheckInput = { method, mode: modeOf(me).mode, ...rest };
        if (!skipLocation) {
          const fix = locationOptional ? await getFixOrNull() : await getFix();
          if (fix) Object.assign(input, { latitude: fix.latitude, longitude: fix.longitude, accuracyM: fix.accuracyM });
        }
        const r = await postDriveCheck(input);
        const s = checkResultSentence(r, { homeRadiusM: me.homeRadiusM, areaKm: me.areaKm });
        setNote({ card, ok: s.ok, text: s.text });
        await reload();
      } catch (e) {
        const code = geoCode(e);
        setNote({
          card,
          ok: false,
          text: code !== null && !(e instanceof Error) ? geoErrorSentence(code) : friendlyError(e instanceof Error ? e.message : null, '출퇴근이 기록되지 않았어요. 잠시 뒤에 다시 눌러 주세요'),
        });
      } finally {
        setBusy(null);
      }
    },
    [me, busy, reload],
  );
  useEffect(() => {
    checkRef.current = check;
  }, [check]);

  return { busy, note, setNote, check };
}
