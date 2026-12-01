/** 휴대폰 위치 한 번 받기. 실패하면 GeolocationPositionError 그대로 던진다(code로 geoErrorSentence). */
export interface Fix {
  latitude: number;
  longitude: number;
  accuracyM: number;
}

export function getFix(timeoutMs = 15_000): Promise<Fix> {
  return new Promise((resolve, reject) => {
    if (typeof navigator === 'undefined' || !('geolocation' in navigator)) {
      reject({ code: 2 });
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (p) => resolve({ latitude: p.coords.latitude, longitude: p.coords.longitude, accuracyM: p.coords.accuracy }),
      (e) => reject(e),
      { enableHighAccuracy: true, timeout: timeoutMs, maximumAge: 5_000 },
    );
  });
}

/** 못 받아도 괜찮을 때(송영 담당 출근) — 실패하면 null */
export async function getFixOrNull(timeoutMs = 8_000): Promise<Fix | null> {
  try {
    return await getFix(timeoutMs);
  } catch {
    return null;
  }
}

export function geoCode(e: unknown): number | null {
  const c = (e as { code?: unknown } | null)?.code;
  return typeof c === 'number' ? c : null;
}
