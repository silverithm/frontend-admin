import { NextRequest } from 'next/server';
import { proxyToBackend, proxyOptions } from '@/lib/backendProxy';

// 채팅 멘션 대상 — 백엔드 `/api/v1/chat/rooms/{id}/mention-targets`로 그대로 넘긴다
export async function OPTIONS() {
  return proxyOptions('GET, OPTIONS');
}

export async function GET(request: NextRequest, { params }: { params: Promise<{ roomId: string }> }) {
  const { roomId } = await params;
  return proxyToBackend(request, `/api/v1/chat/rooms/${roomId}/mention-targets`, undefined, '채팅 멘션 대상');
}
