import { NextRequest, NextResponse } from 'next/server';

const BACKEND_URL = process.env.NEXT_PUBLIC_API_URL || 'https://silverithm.site';

const headers = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type, Authorization, X-Carev-Doc',
  'Cache-Control': 'no-cache, no-store, must-revalidate',
  'Pragma': 'no-cache',
  'Expires': '0',
};

export async function OPTIONS() {
  return NextResponse.json({}, { headers });
}

// 같은 문서의 차수별 기안 목록(본문 비교용)
export async function GET(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params;
    const token = request.headers.get('authorization')?.replace('Bearer ', '');
    const backendHeaders: Record<string, string> = { 'Content-Type': 'application/json', Accept: 'application/json' };
    if (token) backendHeaders['Authorization'] = `Bearer ${token}`;
    const carevDoc = request.headers.get('x-carev-doc');
    if (carevDoc) backendHeaders['X-Carev-Doc'] = carevDoc;

    const backendResponse = await fetch(`${BACKEND_URL}/api/v1/approvals/${id}/revisions`, { method: 'GET', headers: backendHeaders });
    if (!backendResponse.ok) {
      return NextResponse.json({ error: `백엔드 서버 오류: ${backendResponse.status}` }, { status: backendResponse.status, headers });
    }
    return NextResponse.json(await backendResponse.json(), { headers });
  } catch (error) {
    console.error('[Approval Revisions API] GET 오류:', error);
    return NextResponse.json({ error: '서버 내부 오류가 발생했습니다.' }, { status: 500, headers });
  }
}
