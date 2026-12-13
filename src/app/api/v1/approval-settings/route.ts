import { NextRequest, NextResponse } from 'next/server';

const BACKEND_URL = process.env.NEXT_PUBLIC_API_URL || 'https://silverithm.site';

const headers = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, PUT, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type, Authorization',
  'Cache-Control': 'no-cache, no-store, must-revalidate',
  'Pragma': 'no-cache',
  'Expires': '0',
};

export async function OPTIONS() {
  return NextResponse.json({}, { headers });
}

function backendHeaders(request: NextRequest): Record<string, string> {
  const token = request.headers.get('authorization')?.replace('Bearer ', '');
  const out: Record<string, string> = { 'Content-Type': 'application/json', Accept: 'application/json' };
  if (token) out['Authorization'] = `Bearer ${token}`;
  return out;
}

async function relay(request: NextRequest, method: 'GET' | 'PUT') {
  try {
    const body = method === 'PUT' ? await request.text() : undefined;
    const backendResponse = await fetch(`${BACKEND_URL}/api/v1/approval-settings`, {
      method,
      headers: backendHeaders(request),
      ...(body ? { body } : {}),
    });
    const text = await backendResponse.text();
    let data: unknown = {};
    try { data = text ? JSON.parse(text) : {}; } catch { data = { error: text.slice(0, 200) }; }
    return NextResponse.json(data, { status: backendResponse.status, headers });
  } catch (error) {
    console.error('[ApprovalSettings API] 오류:', error);
    return NextResponse.json({ error: '서버 내부 오류가 발생했습니다.' }, { status: 500, headers });
  }
}

// 결재 회사 설정 조회 — 문서형 양식 사용 여부·삭제 잠금·보존 기간
export async function GET(request: NextRequest) { return relay(request, 'GET'); }

// 결재 회사 설정 저장 (관리자)
export async function PUT(request: NextRequest) { return relay(request, 'PUT'); }
