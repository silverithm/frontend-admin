import { NextRequest } from 'next/server';
import { proxyToBackend, proxyOptions } from '@/lib/backendProxy';

// 출퇴근 장소 설정 — 백엔드 `/api/v1/attendance/site`로 그대로 넘긴다 (회사는 토큰으로 판단하므로 쿼리로 받지 않는다)
export async function OPTIONS() {
  return proxyOptions('GET, PUT, OPTIONS');
}

export async function GET(request: NextRequest) {
  return proxyToBackend(request, '/api/v1/attendance/site', undefined, '출퇴근 장소 설정');
}

export async function PUT(request: NextRequest) {
  return proxyToBackend(request, '/api/v1/attendance/site', undefined, '출퇴근 장소 설정');
}
