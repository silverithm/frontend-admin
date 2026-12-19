import { NextRequest } from 'next/server';
import { proxyToBackend, proxyOptions } from '@/lib/backendProxy';

// 휴게 자동 빼기 설정 — 백엔드 `/api/v1/attendance/break-settings`로 그대로 넘긴다 (회사는 토큰으로 판단한다)
export async function OPTIONS() {
  return proxyOptions('GET, PUT, OPTIONS');
}

export async function GET(request: NextRequest) {
  return proxyToBackend(request, '/api/v1/attendance/break-settings', undefined, '휴게 자동 빼기 설정');
}

export async function PUT(request: NextRequest) {
  return proxyToBackend(request, '/api/v1/attendance/break-settings', undefined, '휴게 자동 빼기 설정');
}
