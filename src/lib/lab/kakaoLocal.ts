/**
 * 카카오 로컬 API 응답 → 화면이 쓰는 후보 목록. 순수 함수(서버 라우트와 테스트가 함께 쓴다).
 * 좌표는 문자열(x=경도, y=위도)로 오므로 숫자로 바꾸고, 우리나라 밖이거나 읽을 수 없는 값은 버린다.
 */
export interface GeocodeResult {
  label: string;
  address: string;
  latitude: number;
  longitude: number;
}

const MAX_RESULTS = 5;

function coords(x: unknown, y: unknown): { latitude: number; longitude: number } | null {
  const longitude = Number(x);
  const latitude = Number(y);
  if (!Number.isFinite(latitude) || !Number.isFinite(longitude)) return null;
  if (latitude < 32.5 || latitude > 39.5 || longitude < 123.5 || longitude > 132.5) return null;
  return { latitude, longitude };
}

const text = (v: unknown): string => (typeof v === 'string' ? v.trim() : '');
const docsOf = (json: unknown): Record<string, unknown>[] => {
  const d = (json as { documents?: unknown } | null)?.documents;
  return Array.isArray(d) ? (d.filter((x) => x && typeof x === 'object') as Record<string, unknown>[]) : [];
};

/** 주소 검색(address.json): 도로명이 있으면 그것을 이름으로, 지번을 아래 줄로 */
export function mapAddressDocs(json: unknown): GeocodeResult[] {
  const out: GeocodeResult[] = [];
  for (const d of docsOf(json)) {
    const c = coords(d.x, d.y);
    if (!c) continue;
    const road = text((d.road_address as { address_name?: unknown } | null)?.address_name);
    const jibun = text((d.address as { address_name?: unknown } | null)?.address_name) || text(d.address_name);
    const label = road || jibun;
    if (!label) continue;
    out.push({ label, address: road && jibun && jibun !== road ? jibun : '', ...c });
    if (out.length >= MAX_RESULTS) break;
  }
  return out;
}

/** 키워드 검색(keyword.json): 장소 이름이 이름, 도로명(없으면 지번)이 아래 줄 */
export function mapKeywordDocs(json: unknown): GeocodeResult[] {
  const out: GeocodeResult[] = [];
  for (const d of docsOf(json)) {
    const c = coords(d.x, d.y);
    if (!c) continue;
    const label = text(d.place_name) || text(d.road_address_name) || text(d.address_name);
    if (!label) continue;
    const addr = text(d.road_address_name) || text(d.address_name);
    out.push({ label, address: addr === label ? '' : addr, ...c });
    if (out.length >= MAX_RESULTS) break;
  }
  return out;
}

/** 찾을 글자 다듬기 — 앞뒤 공백을 지우고 2~100자만 받는다. 아니면 null */
export function cleanQuery(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const q = raw.replace(/\s+/g, ' ').trim();
  return q.length >= 2 && q.length <= 100 ? q : null;
}

/** CSS가 풀어 준 색(rgb()/rgba()/#hex)을 #rrggbb로. 읽을 수 없으면 null */
export function toHexColor(css: string): string | null {
  const s = css.trim();
  if (/^#[0-9a-f]{6}$/i.test(s)) return s.toLowerCase();
  if (/^#[0-9a-f]{3}$/i.test(s)) return `#${s[1]}${s[1]}${s[2]}${s[2]}${s[3]}${s[3]}`.toLowerCase();
  const m = /^rgba?\(\s*(\d+)[\s,]+(\d+)[\s,]+(\d+)/i.exec(s);
  if (!m) return null;
  return '#' + [m[1], m[2], m[3]].map((n) => Math.min(255, Number(n)).toString(16).padStart(2, '0')).join('');
}
