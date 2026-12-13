import { NextRequest } from 'next/server';
import { proxyToBackend, proxyOptions } from '@/lib/backendProxy';

// 대결·위임전결 — /api/v1/approval-delegations/** 를 백엔드로 그대로 넘긴다 (권한은 백엔드가 토큰으로 판단)
type Ctx = { params: Promise<{ path?: string[] }> };

export async function OPTIONS() {
  return proxyOptions('GET, POST, DELETE, OPTIONS');
}

export async function GET(request: NextRequest, { params }: Ctx) {
  return proxyToBackend(request, '/api/v1/approval-delegations', (await params).path, '대결·위임전결');
}

export async function POST(request: NextRequest, { params }: Ctx) {
  return proxyToBackend(request, '/api/v1/approval-delegations', (await params).path, '대결·위임전결');
}

export async function DELETE(request: NextRequest, { params }: Ctx) {
  return proxyToBackend(request, '/api/v1/approval-delegations', (await params).path, '대결·위임전결');
}
