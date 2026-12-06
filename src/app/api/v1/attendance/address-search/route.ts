import { NextRequest } from 'next/server';
import { proxyToBackend, proxyOptions } from '@/lib/backendProxy';

// 주소 찾기 — 백엔드 `/api/v1/attendance/address-search`로 그대로 넘긴다 (회사는 토큰으로 판단한다)
export async function OPTIONS() {
  return proxyOptions('GET, OPTIONS');
}

export async function GET(request: NextRequest) {
  return proxyToBackend(request, '/api/v1/attendance/address-search', undefined, '주소 찾기');
}

