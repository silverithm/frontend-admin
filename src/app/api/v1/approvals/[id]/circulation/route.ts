import { NextRequest } from 'next/server';
import { proxyToBackend, proxyOptions } from '@/lib/backendProxy';

// 공람 확인 현황 — /api/v1/approvals/{id}/circulation 를 백엔드로 그대로 넘긴다
type Ctx = { params: Promise<{ id: string }> };

export async function OPTIONS() {
  return proxyOptions('GET, OPTIONS');
}

export async function GET(request: NextRequest, { params }: Ctx) {
  return proxyToBackend(request, '/api/v1/approvals', [(await params).id, 'circulation'], '공람 확인 현황');
}
