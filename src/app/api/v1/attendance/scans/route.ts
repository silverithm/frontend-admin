import { NextRequest } from 'next/server';
import { proxyToBackend, proxyOptions } from '@/lib/backendProxy';

// 출퇴근 하루 현황 지도 — 백엔드 `/api/v1/attendance/scans`로 그대로 넘긴다 (관리자만, 기관은 토큰으로 판단)
export async function OPTIONS() {
  return proxyOptions('GET, OPTIONS');
}

export async function GET(request: NextRequest) {
  return proxyToBackend(request, '/api/v1/attendance/scans', undefined, '출퇴근 지도');
}
