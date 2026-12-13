import { NextRequest } from 'next/server';
import { proxyToBackend, proxyOptions } from '@/lib/backendProxy';

// 공람 보내기 — /api/v1/approvals/{id}/circulate 를 백엔드로 그대로 넘긴다
type Ctx = { params: Promise<{ id: string }> };

export async function OPTIONS() {
  return proxyOptions('POST, OPTIONS');
}

export async function POST(request: NextRequest, { params }: Ctx) {
  return proxyToBackend(request, '/api/v1/approvals', [(await params).id, 'circulate'], '공람 보내기');
}
