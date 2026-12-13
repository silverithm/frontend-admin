import { NextRequest } from 'next/server';
import { proxyToBackend, proxyOptions } from '@/lib/backendProxy';

// 일괄 PDF 내려받기 전 권한 확인 — 서버가 열람 가능한 문서만 골라 주고 기록을 남긴다
export async function OPTIONS() {
  return proxyOptions('POST, OPTIONS');
}

export async function POST(request: NextRequest) {
  return proxyToBackend(request, '/api/v1/approvals/bulk-download-check', undefined, '일괄 내려받기 확인');
}
