import { NextRequest } from 'next/server';
import { proxyToBackend, proxyOptions } from '@/lib/backendProxy';

// 출퇴근 시간 직접 고치기 — 백엔드 `/api/v1/attendance/records`로 그대로 넘긴다 (회사는 토큰으로 판단하므로 쿼리로 받지 않는다)
export async function OPTIONS() {
  return proxyOptions('PUT, OPTIONS');
}

export async function PUT(request: NextRequest) {
  return proxyToBackend(request, '/api/v1/attendance/records', undefined, '출퇴근 시간 직접 고치기');
}
