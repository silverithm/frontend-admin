'use client';

/**
 * 송영 운행 중 위치 기록 — watchPosition으로 받아 거르고(정확도 ≤100m, 25m 움직임 또는 60초),
 * 10개가 모이거나 30초마다 묶어 보낸다. 못 보내면 localStorage에 쌓아 두고 다시 보낸다. 화면이 꺼지지 않게 Wake Lock을 쓴다(지원할 때만).
 * 순수 규칙은 lib/lab/transportTrack.ts에 있다.
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import { postDriveTripPoints } from '@/lib/lab/transportAttendApi';
import type { TripPoint } from '@/lib/lab/transportAttendTypes';
import { parseQueue, requeue, shouldFlush, shouldKeepPoint, takeBatch } from '@/lib/lab/transportTrack';
import type { Fix } from './geo';

const queueKey = (tripId: number) => `carev.drive.queue.${tripId}`;

function readQueue(tripId: number): TripPoint[] {
  try {
    return parseQueue(localStorage.getItem(queueKey(tripId)));
  } catch {
    return [];
  }
}

function writeQueue(tripId: number, queue: TripPoint[]) {
  try {
    if (queue.length === 0) localStorage.removeItem(queueKey(tripId));
    else localStorage.setItem(queueKey(tripId), JSON.stringify(queue));
  } catch {
    // 저장이 막힌 브라우저에서는 메모리에만 둔다
  }
}

export interface TrackerState {
  /** 이 운행에서 지금까지 기록한 점(서버가 가진 것 + 이번에 쌓은 것) */
  pointCount: number;
  /** 아직 서버로 못 보낸 점 */
  queued: number;
  lastFix: Fix | null;
  geoError: number | null;
  wakeLock: 'on' | 'off' | 'unsupported';
}

export function useTripTracker(tripId: number | null, initialPointCount: number) {
  const [state, setState] = useState<TrackerState>({ pointCount: initialPointCount, queued: 0, lastFix: null, geoError: null, wakeLock: 'off' });
  const queueRef = useRef<TripPoint[]>([]);
  const lastKept = useRef<TripPoint | null>(null);
  const lastFlushAt = useRef(Date.now());
  const inflight = useRef<Promise<void> | null>(null);
  const lastFixRef = useRef<Fix | null>(null);
  const initialCount = useRef(initialPointCount);
  initialCount.current = initialPointCount;

  const flush = useCallback((): Promise<void> => {
    if (tripId === null) return Promise.resolve();
    if (inflight.current) return inflight.current;
    const run = (async () => {
      while (queueRef.current.length > 0) {
        const { batch, rest } = takeBatch(queueRef.current);
        queueRef.current = rest;
        try {
          await postDriveTripPoints(tripId, batch);
          lastFlushAt.current = Date.now();
        } catch {
          queueRef.current = requeue(queueRef.current, batch);
          lastFlushAt.current = Date.now(); // 실패해도 30초 뒤에 다시 시도한다
          break;
        }
      }
      writeQueue(tripId, queueRef.current);
      setState((s) => ({ ...s, queued: queueRef.current.length }));
    })().finally(() => {
      inflight.current = null;
    });
    inflight.current = run;
    return run;
  }, [tripId]);

  useEffect(() => {
    if (tripId === null) return;
    queueRef.current = readQueue(tripId);
    lastKept.current = null;
    lastFlushAt.current = Date.now();
    setState((s) => ({ ...s, pointCount: initialCount.current, queued: queueRef.current.length }));
    if (queueRef.current.length > 0) void flush();

    let watchId: number | null = null;
    if ('geolocation' in navigator) {
      watchId = navigator.geolocation.watchPosition(
        (pos) => {
          const fix: Fix = { latitude: pos.coords.latitude, longitude: pos.coords.longitude, accuracyM: pos.coords.accuracy };
          lastFixRef.current = fix;
          const point: TripPoint = { ...fix, at: pos.timestamp || Date.now() };
          let kept = false;
          if (shouldKeepPoint(lastKept.current, point)) {
            lastKept.current = point;
            queueRef.current = [...queueRef.current, point];
            writeQueue(tripId, queueRef.current);
            kept = true;
          }
          setState((s) => ({ ...s, lastFix: fix, geoError: null, pointCount: kept ? s.pointCount + 1 : s.pointCount, queued: queueRef.current.length }));
          if (shouldFlush(queueRef.current.length, lastFlushAt.current, Date.now())) void flush();
        },
        (err) => setState((s) => ({ ...s, geoError: err.code })),
        { enableHighAccuracy: true, maximumAge: 0, timeout: 30_000 },
      );
    }
    const timer = window.setInterval(() => {
      if (shouldFlush(queueRef.current.length, lastFlushAt.current, Date.now())) void flush();
    }, 5_000);

    // 화면 꺼짐 방지 — 지원하는 브라우저에서만. 다른 앱으로 갔다 오면 풀리므로 돌아올 때 다시 건다.
    type Sentinel = { release: () => Promise<void> };
    const wl = (navigator as unknown as { wakeLock?: { request: (t: 'screen') => Promise<Sentinel> } }).wakeLock;
    let sentinel: Sentinel | null = null;
    let disposed = false;
    const lock = async () => {
      if (!wl) {
        setState((s) => ({ ...s, wakeLock: 'unsupported' }));
        return;
      }
      try {
        sentinel = await wl.request('screen');
        if (disposed) void sentinel.release();
        else setState((s) => ({ ...s, wakeLock: 'on' }));
      } catch {
        setState((s) => ({ ...s, wakeLock: 'off' }));
      }
    };
    const onVisible = () => {
      if (document.visibilityState === 'visible') void lock();
    };
    void lock();
    document.addEventListener('visibilitychange', onVisible);

    return () => {
      disposed = true;
      if (watchId !== null) navigator.geolocation.clearWatch(watchId);
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', onVisible);
      if (sentinel) void sentinel.release().catch(() => undefined);
    };
  }, [tripId, flush]);

  /** 끝내기 전에 남은 점을 다 보낸다 */
  const flushAll = useCallback(async () => {
    await flush();
  }, [flush]);

  const clear = useCallback(() => {
    if (tripId !== null) writeQueue(tripId, []);
    queueRef.current = [];
  }, [tripId]);

  /** 정류를 찍을 때 쓸 가장 최근 위치(없으면 null) */
  const recentFix = useCallback((): Fix | null => lastFixRef.current, []);

  return { ...state, flushAll, clear, recentFix };
}
