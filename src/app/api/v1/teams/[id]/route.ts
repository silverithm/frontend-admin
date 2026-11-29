import { NextRequest } from 'next/server';
import { proxyToBackend, proxyOptions } from '@/lib/backendProxy';

// 팀 이름 바꾸기·지우기 — 백엔드 `/api/v1/teams/{id}`
export async function OPTIONS() {
  return proxyOptions('PATCH, DELETE, OPTIONS');
}

export async function PATCH(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return proxyToBackend(request, `/api/v1/teams/${encodeURIComponent(id)}`, undefined, '팀 이름 바꾸기');
}

export async function DELETE(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return proxyToBackend(request, `/api/v1/teams/${encodeURIComponent(id)}`, undefined, '팀 삭제');
}
