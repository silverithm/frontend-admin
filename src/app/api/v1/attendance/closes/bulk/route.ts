import { NextRequest } from 'next/server';
import { proxyToBackend, proxyOptions } from '@/lib/backendProxy';

// 출퇴근 전체 마감 — 백엔드 `/api/v1/attendance/closes/bulk`로 그대로 넘긴다 (회사는 토큰으로 판단한다)
export async function OPTIONS() {
  return proxyOptions('PUT, OPTIONS');
}

export async function PUT(request: NextRequest) {
  return proxyToBackend(request, '/api/v1/attendance/closes/bulk', undefined, '출퇴근 전체 마감');
}
