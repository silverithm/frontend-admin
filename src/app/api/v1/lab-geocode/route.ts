import { NextRequest, NextResponse } from 'next/server';
import { cleanQuery, mapAddressDocs, mapKeywordDocs } from '@/lib/lab/kakaoLocal';

// 어르신 댁 주소 찾기 — 카카오 로컬 API(주소 검색, 결과가 없으면 키워드 검색).
// REST 키는 서버에서만 쓴다(브라우저로 내보내지도, 로그에 남기지도 않는다). 찾는 글자는 어르신 댁 주소일 수 있어 로그에 남기지 않는다.
// 부르는 사람이 실험실을 쓸 수 있는 관리자인지는 백엔드 /api/v1/lab/access에 같은 Authorization을 넘겨 확인한다.
const BACKEND_URL = process.env.NEXT_PUBLIC_API_URL || 'https://silverithm.site';
const TIMEOUT_MS = 8_000;
const KAKAO = 'https://dapi.kakao.com/v2/local/search';
const headers = { 'Cache-Control': 'no-store' };

function reply(body: unknown, status: number) {
  return NextResponse.json(body, { status, headers });
}

async function kakaoSearch(kind: 'address' | 'keyword', q: string, key: string): Promise<unknown> {
  const res = await fetch(`${KAKAO}/${kind}.json?query=${encodeURIComponent(q)}&size=5`, {
    headers: { Authorization: `KakaoAK ${key}` },
    cache: 'no-store',
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  if (!res.ok) throw new Error(`kakao ${res.status}`);
  return res.json();
}

export async function GET(request: NextRequest) {
  const key = (process.env.KAKAO_REST_API_KEY ?? '').trim();
  const params = new URL(request.url).searchParams;

  // 주소 찾기를 쓸 수 있는지만 묻는 호출 — 화면이 찾기 칸을 보일지 정한다
  if (params.get('probe') === '1') {
    return key ? reply({ ready: true }, 200) : reply({ message: '주소 찾기가 아직 준비되지 않았어요' }, 503);
  }

  const auth = request.headers.get('authorization');
  if (!auth) return reply({ message: '로그인이 필요해요' }, 401);
  try {
    const res = await fetch(`${BACKEND_URL}/api/v1/lab/access`, {
      headers: { Authorization: auth, Accept: 'application/json' },
      cache: 'no-store',
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    const access = res.ok ? ((await res.json().catch(() => null)) as { enabled?: unknown } | null) : null;
    if (access?.enabled !== true) return reply({ message: '실험실을 쓸 수 있는 관리자만 쓸 수 있어요' }, 403);
  } catch {
    return reply({ message: '권한을 확인하지 못했어요. 잠시 뒤에 다시 해 주세요' }, 502);
  }

  if (!key) return reply({ message: '주소 찾기가 아직 준비되지 않았어요' }, 503);
  const q = cleanQuery(params.get('q'));
  if (!q) return reply({ message: '찾을 주소나 장소 이름을 2자 이상 100자 이하로 적어 주세요' }, 400);

  try {
    let results = mapAddressDocs(await kakaoSearch('address', q, key));
    if (results.length === 0) results = mapKeywordDocs(await kakaoSearch('keyword', q, key));
    return reply(results, 200);
  } catch {
    return reply({ message: '주소를 찾지 못했어요. 잠시 뒤에 다시 해 주세요' }, 502);
  }
}
