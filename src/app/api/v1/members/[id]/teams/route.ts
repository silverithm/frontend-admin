import { NextRequest } from 'next/server';
import { proxyToBackend, proxyOptions } from '@/lib/backendProxy';

// 한 사람의 팀 통째로 바꾸기 — 백엔드 `/api/v1/members/{id}/teams`
export async function OPTIONS() {
  return proxyOptions('PUT, OPTIONS');
}

export async function PUT(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return proxyToBackend(request, `/api/v1/members/${encodeURIComponent(id)}/teams`, undefined, '직원 팀 바꾸기');
}
