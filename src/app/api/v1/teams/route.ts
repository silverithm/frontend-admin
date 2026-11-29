import { NextRequest } from 'next/server';
import { proxyToBackend, proxyOptions } from '@/lib/backendProxy';

// 팀 목록·만들기 — 백엔드 `/api/v1/teams`로 그대로 넘긴다
export async function OPTIONS() {
  return proxyOptions('GET, POST, OPTIONS');
}

export async function GET(request: NextRequest) {
  return proxyToBackend(request, '/api/v1/teams', undefined, '팀 목록');
}

export async function POST(request: NextRequest) {
  return proxyToBackend(request, '/api/v1/teams', undefined, '팀 만들기');
}
