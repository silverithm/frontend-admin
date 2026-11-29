import { NextRequest } from 'next/server';
import { proxyToBackend, proxyOptions } from '@/lib/backendProxy';

// 팀 순서 바꾸기 — 백엔드 `/api/v1/teams/order`
export async function OPTIONS() {
  return proxyOptions('PUT, OPTIONS');
}

export async function PUT(request: NextRequest) {
  return proxyToBackend(request, '/api/v1/teams/order', undefined, '팀 순서');
}
