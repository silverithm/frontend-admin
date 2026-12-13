import { NextRequest } from 'next/server';
import { proxyToBackend, proxyOptions } from '@/lib/backendProxy';

// 결재 열람·처리 기록 조회 (관리자) — 쿼리 그대로 백엔드로
export async function OPTIONS() {
  return proxyOptions('GET, OPTIONS');
}

export async function GET(request: NextRequest) {
  return proxyToBackend(request, '/api/v1/approval-audit-logs', undefined, '결재 열람·처리 기록');
}
