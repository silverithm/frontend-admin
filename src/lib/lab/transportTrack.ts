/**
 * 송영 운행 중 위치 점 모으기 — 어떤 점을 쌓고, 언제 보내고, 못 보낸 점을 어떻게 다시 보내는지.
 * 순수 함수만 둔다(브라우저 API는 화면 쪽). 서버는 accuracy > 100인 점을 버리므로 여기서 먼저 거른다.
 */
import { haversineM } from '../attendanceDisplay.ts';
import type { TripPoint } from './transportAttendTypes.ts';

/** 이보다 부정확한 점은 쌓지 않는다(m) */
export const MAX_POINT_ACCURACY_M = 100;
/** 이만큼 움직였으면 쌓는다(m) */
export const MIN_MOVE_M = 25;
/** 움직이지 않아도 이 시간이 지나면 한 점 쌓는다(ms) */
export const MAX_QUIET_MS = 60_000;
/** 이 시간마다 묶어 보낸다(ms) */
export const FLUSH_INTERVAL_MS = 30_000;
/** 이만큼 모이면 바로 보낸다 */
export const FLUSH_COUNT = 10;
/** 서버가 한 번에 받는 최대 점 수 */
export const MAX_BATCH = 200;
/** 못 보낸 점을 브라우저에 쌓아 두는 상한(오래된 것부터 버린다) */
export const MAX_QUEUE = 2000;

/** 새 점을 쌓을지. prev는 마지막으로 쌓은 점(없으면 null) */
export function shouldKeepPoint(prev: TripPoint | null, next: TripPoint): boolean {
  if (!Number.isFinite(next.latitude) || !Number.isFinite(next.longitude) || !Number.isFinite(next.accuracyM)) return false;
  if (next.accuracyM > MAX_POINT_ACCURACY_M) return false;
  if (!prev) return true;
  if (next.at - prev.at >= MAX_QUIET_MS) return true;
  return haversineM(prev.latitude, prev.longitude, next.latitude, next.longitude) > MIN_MOVE_M;
}

/** 지금 보낼 때인지. 모인 점이 있고, 10개가 찼거나 마지막으로 보낸 지 30초가 지났을 때 */
export function shouldFlush(pending: number, lastFlushAt: number, now: number): boolean {
  if (pending <= 0) return false;
  return pending >= FLUSH_COUNT || now - lastFlushAt >= FLUSH_INTERVAL_MS;
}

/** 큐 앞에서 한 번에 보낼 만큼 떼고, 남은 것을 돌려준다 */
export function takeBatch(queue: readonly TripPoint[], max: number = MAX_BATCH): { batch: TripPoint[]; rest: TripPoint[] } {
  return { batch: queue.slice(0, max), rest: queue.slice(max) };
}

/** 보내지 못한 점을 큐 뒤에 다시 붙인다. 시각순으로 정렬하고 상한을 넘으면 오래된 것부터 버린다 */
export function requeue(queue: readonly TripPoint[], failed: readonly TripPoint[], max: number = MAX_QUEUE): TripPoint[] {
  const all = [...failed, ...queue].sort((a, b) => a.at - b.at);
  return all.length > max ? all.slice(all.length - max) : all;
}

/** localStorage에서 읽은 글자를 점 목록으로. 모양이 틀린 것은 버린다 */
export function parseQueue(raw: string | null): TripPoint[] {
  if (!raw) return [];
  try {
    const v: unknown = JSON.parse(raw);
    if (!Array.isArray(v)) return [];
    return v.filter(
      (p): p is TripPoint =>
        !!p && typeof p === 'object' && ['latitude', 'longitude', 'accuracyM', 'at'].every((k) => Number.isFinite((p as Record<string, unknown>)[k])),
    );
  } catch {
    return [];
  }
}

/** 점들을 이은 거리(m) */
export function pathLengthM(points: readonly Pick<TripPoint, 'latitude' | 'longitude'>[]): number {
  let sum = 0;
  for (let i = 1; i < points.length; i++) sum += haversineM(points[i - 1].latitude, points[i - 1].longitude, points[i].latitude, points[i].longitude);
  return sum;
}

/** 경과 시간 "1시간 5분" / "12분" / "방금" */
export function elapsedText(fromMs: number, nowMs: number): string {
  const min = Math.max(0, Math.floor((nowMs - fromMs) / 60_000));
  if (min < 1) return '방금';
  const h = Math.floor(min / 60);
  const m = min % 60;
  return h > 0 ? (m > 0 ? `${h}시간 ${m}분` : `${h}시간`) : `${m}분`;
}
