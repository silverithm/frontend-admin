import { NextRequest } from 'next/server';
import { proxyToBackend, proxyOptions } from '@/lib/backendProxy';

// 관련 문서 — /api/v1/approvals/{id}/links 를 백엔드로 그대로 넘긴다
type Ctx = { params: Promise<{ id: string }> };

export async function OPTIONS() {
  return proxyOptions('PUT, OPTIONS');
}

export async function PUT(request: NextRequest, { params }: Ctx) {
  return proxyToBackend(request, '/api/v1/approvals', [(await params).id, 'links'], '관련 문서');
}
