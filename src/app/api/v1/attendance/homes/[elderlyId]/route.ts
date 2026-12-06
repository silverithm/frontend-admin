import { NextRequest } from 'next/server';
import { proxyToBackend, proxyOptions } from '@/lib/backendProxy';

// 어르신 댁 위치 정하기·지우기 — 백엔드 `/api/v1/attendance/homes/{elderlyId}`
export async function OPTIONS() {
  return proxyOptions('PUT, DELETE, OPTIONS');
}

export async function PUT(request: NextRequest, { params }: { params: Promise<{ elderlyId: string }> }) {
  const { elderlyId } = await params;
  return proxyToBackend(request, `/api/v1/attendance/homes/${encodeURIComponent(elderlyId)}`, undefined, '어르신 댁 위치 정하기');
}

export async function DELETE(request: NextRequest, { params }: { params: Promise<{ elderlyId: string }> }) {
  const { elderlyId } = await params;
  return proxyToBackend(request, `/api/v1/attendance/homes/${encodeURIComponent(elderlyId)}`, undefined, '어르신 댁 위치 지우기');
}
