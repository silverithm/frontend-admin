import { NextRequest } from 'next/server';
import { proxyToBackend, proxyOptions } from '@/lib/backendProxy';

// 시행문 — /api/v1/approvals/{id}/enforce 를 백엔드로 그대로 넘긴다
type Ctx = { params: Promise<{ id: string }> };

export async function OPTIONS() {
  return proxyOptions('POST, DELETE, OPTIONS');
}

export async function POST(request: NextRequest, { params }: Ctx) {
  return proxyToBackend(request, '/api/v1/approvals', [(await params).id, 'enforce'], '시행문');
}

export async function DELETE(request: NextRequest, { params }: Ctx) {
  return proxyToBackend(request, '/api/v1/approvals', [(await params).id, 'enforce'], '시행문');
}
