import { NextRequest } from 'next/server';
import { proxyToBackend, proxyOptions } from '@/lib/backendProxy';

// 어르신 댁 위치 목록 — 백엔드 `/api/v1/attendance/homes`로 그대로 넘긴다 (회사는 토큰으로 판단한다)
export async function OPTIONS() {
  return proxyOptions('GET, OPTIONS');
}

export async function GET(request: NextRequest) {
  return proxyToBackend(request, '/api/v1/attendance/homes', undefined, '어르신 댁 위치 목록');
}

