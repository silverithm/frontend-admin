import { NextRequest } from 'next/server';
import { proxyToBackend, proxyOptions } from '@/lib/backendProxy';

// 출퇴근 오늘 현황 — 백엔드 `/api/v1/attendance/daily`로 그대로 넘긴다 (회사는 토큰으로 판단하므로 쿼리로 받지 않는다)
export async function OPTIONS() {
  return proxyOptions('GET, OPTIONS');
}

export async function GET(request: NextRequest) {
  return proxyToBackend(request, '/api/v1/attendance/daily', undefined, '출퇴근 오늘 현황');
}
