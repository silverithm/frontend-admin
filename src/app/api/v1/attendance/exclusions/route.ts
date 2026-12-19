import { NextRequest } from 'next/server';
import { proxyToBackend, proxyOptions } from '@/lib/backendProxy';

// 출퇴근 명단 빼기 — 백엔드 `/api/v1/attendance/exclusions`로 그대로 넘긴다 (회사는 토큰으로 판단한다)
export async function OPTIONS() {
  return proxyOptions('GET, PUT, OPTIONS');
}

export async function GET(request: NextRequest) {
  return proxyToBackend(request, '/api/v1/attendance/exclusions', undefined, '출퇴근 명단 빼기');
}

export async function PUT(request: NextRequest) {
  return proxyToBackend(request, '/api/v1/attendance/exclusions', undefined, '출퇴근 명단 빼기');
}
