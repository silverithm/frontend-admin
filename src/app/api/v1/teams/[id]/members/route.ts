import { NextRequest } from 'next/server';
import { proxyToBackend, proxyOptions } from '@/lib/backendProxy';

// 팀 사람 통째로 바꾸기 — 백엔드 `/api/v1/teams/{id}/members`
export async function OPTIONS() {
  return proxyOptions('PUT, OPTIONS');
}

export async function PUT(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return proxyToBackend(request, `/api/v1/teams/${encodeURIComponent(id)}/members`, undefined, '팀 사람 바꾸기');
}
