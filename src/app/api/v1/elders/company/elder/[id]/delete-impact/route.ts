import { NextRequest, NextResponse } from 'next/server';

const BACKEND_URL = process.env.NEXT_PUBLIC_API_URL || 'https://silverithm.site';

// 어르신 삭제 확인 창용 — 함께 지워질 과거 출석 기록 건수
export async function GET(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params;
    const authHeader = request.headers.get('authorization');
    const backendResponse = await fetch(`${BACKEND_URL}/api/v1/elders/company/elder/${id}/delete-impact`, {
      headers: { Accept: 'application/json', ...(authHeader && { Authorization: authHeader }) },
    });
    const data = await backendResponse.json().catch(() => ({}));
    if (!backendResponse.ok) {
      return NextResponse.json({ error: data.error || `백엔드 서버 오류: ${backendResponse.status}` }, { status: backendResponse.status });
    }
    return NextResponse.json(data);
  } catch {
    return NextResponse.json({ error: '서버 내부 오류가 발생했습니다.' }, { status: 500 });
  }
}
