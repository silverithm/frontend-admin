'use client';

import { useEffect, useState } from 'react';
import { getApprovalDelegations } from '@/lib/apiService';
import type { ApprovalDelegation } from '@/types/approval';

/** 같은 화면 안에서 목록·상세가 각자 불러 대지 않게 잠깐 기억한다 */
const CACHE_MS = 60_000;
let cache: { at: number; owner: string; list: ApprovalDelegation[] } | null = null;
let inflight: { owner: string; promise: Promise<ApprovalDelegation[]> } | null = null;
/** 초기화할 때마다 올려서, 그 전에 시작한 요청이 낡은 목록으로 캐시를 덮지 못하게 한다 */
let generation = 0;

/** 위임을 만들거나 철회한 직후에는 바로 다시 받아야 한다 */
export function resetReceivedDelegationsCache() {
  generation += 1;
  cache = null;
  inflight = null;
}

/** 캐시는 사람마다 따로 — 같은 탭에서 계정을 바꿔도 앞 사람 목록을 쓰지 않는다 */
async function load(owner: string): Promise<ApprovalDelegation[]> {
  if (cache && cache.owner === owner && Date.now() - cache.at < CACHE_MS) return cache.list;
  if (!inflight || inflight.owner !== owner) {
    const started = generation;
    const promise = getApprovalDelegations(true)
      .then((list) => {
        // 초기화됐거나 다른 사람 요청으로 바뀌었으면 이 응답은 캐시하지 않는다
        if (generation === started && inflight?.promise === promise) cache = { at: Date.now(), owner, list };
        return list;
      })
      .catch(() => [] as ApprovalDelegation[])
      .finally(() => { if (inflight?.promise === promise) inflight = null; });
    inflight = { owner, promise };
  }
  return inflight.promise;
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
    if (!myApproverId) { setList([]); return; }
    let cancelled = false;
    load(myApproverId).then((all) => {
      if (!cancelled) setList(all.filter((delegation) => isReceivedBy(delegation, myApproverId)));
    });
    return () => { cancelled = true; };
  }, [myApproverId]);
  return list;
}
