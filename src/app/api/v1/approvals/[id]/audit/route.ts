import { NextRequest } from 'next/server';
import { proxyToBackend, proxyOptions } from '@/lib/backendProxy';

// 열람·인쇄 기록 — /api/v1/approvals/{id}/audit 를 백엔드로 그대로 넘긴다
type Ctx = { params: Promise<{ id: string }> };

export async function OPTIONS() {
  return proxyOptions('POST, OPTIONS');
}

export async function POST(request: NextRequest, { params }: Ctx) {
  return proxyToBackend(request, '/api/v1/approvals', [(await params).id, 'audit'], '열람·인쇄 기록');
}
