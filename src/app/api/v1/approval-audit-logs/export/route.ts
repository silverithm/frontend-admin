import { NextRequest, NextResponse } from 'next/server';

// 결재 열람·처리 기록 CSV 내려받기 (관리자) — 백엔드가 만든 CSV(UTF-8 BOM 포함)를 그대로 흘려 준다
const BACKEND_URL = process.env.NEXT_PUBLIC_API_URL || 'https://silverithm.site';
const UPSTREAM_TIMEOUT_MS = 60_000;

export async function GET(request: NextRequest) {
  const url = new URL(request.url);
  const headers: Record<string, string> = { Accept: 'text/csv' };
  const authHeader = request.headers.get('authorization');
  if (authHeader) headers['Authorization'] = authHeader;

  try {
    const upstream = await fetch(`${BACKEND_URL}/api/v1/approval-audit-logs/export${url.search}`, {
      method: 'GET',
      headers,
      cache: 'no-store',
      signal: AbortSignal.timeout(UPSTREAM_TIMEOUT_MS),
    });
    if (!upstream.ok) {
      let text = '';
      try { text = JSON.parse(await upstream.text())?.error ?? ''; } catch { /* JSON이 아니면 기본 문구 */ }
      return NextResponse.json({ error: text || `기록을 내려받지 못했습니다 (${upstream.status})` }, { status: upstream.status });
    }
    return new NextResponse(upstream.body, {
      status: 200,
      headers: {
        'Content-Type': 'text/csv; charset=utf-8',
        'Cache-Control': 'no-store',
      },
    });
  } catch (error) {
    console.error('[결재 기록 CSV] 프록시 오류:', error);
    return NextResponse.json({ error: '서버에 연결하지 못했습니다' }, { status: 502 });
  }
}
