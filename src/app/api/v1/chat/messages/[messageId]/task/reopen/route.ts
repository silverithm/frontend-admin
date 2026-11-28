import { NextRequest } from 'next/server';
import { proxyToBackend, proxyOptions } from '@/lib/backendProxy';

// 채팅 업무 reopen — 백엔드 `/api/v1/chat/messages/{id}/task/reopen`로 그대로 넘긴다
export async function OPTIONS() {
  return proxyOptions('POST, OPTIONS');
}

export async function POST(request: NextRequest, { params }: { params: Promise<{ messageId: string }> }) {
  const { messageId } = await params;
  return proxyToBackend(request, `/api/v1/chat/messages/${messageId}/task/reopen`, undefined, '채팅 업무 reopen');
}
