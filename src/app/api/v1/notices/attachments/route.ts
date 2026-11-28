import { NextRequest, NextResponse } from 'next/server';

const BACKEND_URL = process.env.NEXT_PUBLIC_API_URL || 'https://silverithm.site';

// 공지 첨부 업로드 — multipart를 그대로 넘긴다. (큰 파일은 화면이 백엔드로 직접 올려 이 프록시의 ~4.5MB 한도를 피한다)
export async function POST(request: NextRequest) {
  try {
    const formData = await request.formData();
    const headers: Record<string, string> = {};
    const auth = request.headers.get('authorization');
    if (auth) headers['Authorization'] = auth;

    const response = await fetch(`${BACKEND_URL}/api/v1/notices/attachments`, {
      method: 'POST',
      headers,
      body: formData,
    });
    const data = await response.json().catch(() => ({}));
    return NextResponse.json(data, { status: response.status, headers: { 'Cache-Control': 'no-cache, no-store, must-revalidate' } });
  } catch (error) {
    console.error('[API Proxy] 공지 첨부 업로드 오류:', error);
    return NextResponse.json({ error: '파일 업로드 중 오류가 발생했습니다.' }, { status: 500 });
  }
}
