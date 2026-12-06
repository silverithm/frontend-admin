import { NextRequest } from 'next/server';
import { proxyToBackend, proxyOptions } from '@/lib/backendProxy';

// 주소로 어르신 댁 위치 찾기 — 백엔드 `/api/v1/attendance/homes/geocode`로 그대로 넘긴다 (회사는 토큰으로 판단한다)
export async function OPTIONS() {
  return proxyOptions('POST, OPTIONS');
}

export async function POST(request: NextRequest) {
  return proxyToBackend(request, '/api/v1/attendance/homes/geocode', undefined, '주소로 어르신 댁 위치 찾기');
}

