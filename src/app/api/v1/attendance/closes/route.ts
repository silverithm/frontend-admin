import { NextRequest } from 'next/server';
import { proxyToBackend, proxyOptions } from '@/lib/backendProxy';

// 출퇴근 마감 체크 — 백엔드 `/api/v1/attendance/closes`로 그대로 넘긴다 (회사는 토큰으로 판단한다)
export async function OPTIONS() {
  return proxyOptions('PUT, OPTIONS');
}

export async function PUT(request: NextRequest) {
  return proxyToBackend(request, '/api/v1/attendance/closes', undefined, '출퇴근 마감 체크');
}
