'use client';

import { useEffect, useState } from 'react';
import { getApprovalDelegations } from '@/lib/apiService';
import type { ApprovalDelegation } from '@/types/approval';

/** 같은 화면 안에서 목록·상세가 각자 불러 대지 않게 잠깐 기억한다 */
const CACHE_MS = 60_000;
let cache: { at: number; list: ApprovalDelegation[] } | null = null;
let inflight: Promise<ApprovalDelegation[]> | null = null;

/** 위임을 만들거나 철회한 직후에는 바로 다시 받아야 한다 */
export function resetReceivedDelegationsCache() {
  cache = null;
}

async function load(): Promise<ApprovalDelegation[]> {
  if (cache && Date.now() - cache.at < CACHE_MS) return cache.list;
  if (!inflight) {
    inflight = getApprovalDelegations(true)
      .then((list) => {
        cache = { at: Date.now(), list };
        return list;
      })
      .catch(() => [] as ApprovalDelegation[])
      .finally(() => { inflight = null; });
  }
  return inflight;
}

/** 내가 결재자 id(admin_<id> 또는 직원 id)인 사람이 받은 위임인지 */
export function isReceivedBy(delegation: ApprovalDelegation, myApproverId: string): boolean {
  const mine = myApproverId.startsWith('admin_');
  const id = mine ? myApproverId.slice('admin_'.length) : myApproverId;
  return String(delegation.toId) === id && (delegation.toType === 'ADMIN') === mine;
}

/**
 * 내가 받은 위임(대결·위임전결) — 결재함·상세가 "내가 대신 결재할 수 있는 문서"를 가려낼 때 쓴다.
 * 못 불러오면 빈 목록이라 지금 화면 그대로다. 실제 권한은 서버가 다시 확인한다.
 */
export function useReceivedDelegations(myApproverId: string): ApprovalDelegation[] {
  const [list, setList] = useState<ApprovalDelegation[]>([]);
  useEffect(() => {
    if (!myApproverId) return;
    let cancelled = false;
    load().then((all) => {
      if (!cancelled) setList(all.filter((delegation) => isReceivedBy(delegation, myApproverId)));
    });
    return () => { cancelled = true; };
  }, [myApproverId]);
  return list;
}
