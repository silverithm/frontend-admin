import { NextRequest } from 'next/server';
import { proxyToBackend, proxyOptions } from '@/lib/backendProxy';

// 직원 정보 수정 — 백엔드 `/api/v1/members/{id}`로 그대로 넘긴다
export async function OPTIONS() {
  return proxyOptions('PUT, OPTIONS');
}

export async function PUT(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return proxyToBackend(request, `/api/v1/members/${id}`, undefined, '직원 정보 수정');
}
