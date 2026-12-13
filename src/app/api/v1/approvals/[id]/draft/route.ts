import { NextRequest, NextResponse } from 'next/server';
import { forwardFlowHeader } from '@/lib/carevFlowHeader';

const BACKEND_URL = process.env.NEXT_PUBLIC_API_URL || 'https://silverithm.site';

const headers = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'PUT, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type, Authorization',
  'Cache-Control': 'no-cache, no-store, must-revalidate',
};

export async function OPTIONS() {
  return NextResponse.json({}, { headers });
}

// 임시저장 문서 이어쓰기 (기안자 본인)
export async function PUT(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;

    const authHeader = request.headers.get('authorization');
    const token = authHeader?.replace('Bearer ', '');

    const backendHeaders: Record<string, string> = {
      'Content-Type': 'application/json',
      Accept: 'application/json',
    };
    if (token) backendHeaders['Authorization'] = `Bearer ${token}`;
    forwardFlowHeader(request, backendHeaders);
    const carevDoc = request.headers.get('x-carev-doc');
    if (carevDoc) backendHeaders['X-Carev-Doc'] = carevDoc;

    const backendResponse = await fetch(`${BACKEND_URL}/api/v1/approvals/${id}/draft`, {
      method: 'PUT',
      headers: backendHeaders,
      body: await request.text(),
    });

    const raw = await backendResponse.text().catch(() => '');
    if (!backendResponse.ok) {
      // "이미 상신된 문서입니다" 같은 이유가 화면에 그대로 보여야 한다
      let message = `백엔드 서버 오류: ${backendResponse.status}`;
      let extra: Record<string, unknown> = {};
      try {
        const parsed = JSON.parse(raw);
        if (typeof parsed?.error === 'string' && parsed.error.trim()) message = parsed.error.trim();
        // 다른 곳에서 먼저 고친 경우(409)에 화면이 안내를 바꿀 수 있게 코드·서버 번호도 넘긴다
        if (typeof parsed?.code === 'string') extra = { code: parsed.code, serverRev: parsed.serverRev, updatedAt: parsed.updatedAt };
      } catch {
        if (raw.trim()) message = raw.trim();
      }
      return NextResponse.json({ error: message, ...extra }, { status: backendResponse.status, headers });
    }

    return NextResponse.json(raw ? JSON.parse(raw) : { success: true }, { headers });
  } catch (error) {
    console.error('[ApprovalDraft API] PUT 오류:', error);
    return NextResponse.json({ error: '서버 내부 오류가 발생했습니다.' }, { status: 500, headers });
  }
}
