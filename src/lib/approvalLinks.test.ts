import test from 'node:test';
import assert from 'node:assert/strict';
import { MAX_RELATED_DOCS, canEditLinks, linkStatusText, linkTitle, sameLinkSet, toggleLink } from './approvalLinks.ts';
import type { ApprovalLink } from '../types/approval.ts';

const L = (id: number, extra: Partial<ApprovalLink> = {}): ApprovalLink => ({ id, accessible: true, title: `문서${id}`, ...extra });

test('토글 — 없으면 더하고 있으면 뺀다(번호가 문자열이어도 같은 문서)', () => {
  const a = toggleLink([], L(1));
  assert.deepEqual(a.map((x) => x.id), [1]);
  const b = toggleLink(a, { id: '1' as unknown as number, accessible: true });
  assert.deepEqual(b, []);
});

test('열 건을 넘기면 더 못 넣는다', () => {
  let list: ApprovalLink[] = [];
  for (let i = 1; i <= MAX_RELATED_DOCS; i += 1) list = toggleLink(list, L(i));
  assert.equal(list.length, MAX_RELATED_DOCS);
  assert.equal(toggleLink(list, L(99)), list);
});

test('열람 권한이 없으면 제목을 가린다', () => {
  assert.equal(linkTitle(L(3, { accessible: false, title: '비밀' })), '열람 권한이 없는 문서');
  assert.equal(linkTitle(L(3, { title: ' ' })), '문서 #3');
  assert.equal(linkTitle(L(3)), '문서3');
});

test('같은 집합 비교는 순서와 무관', () => {
  assert.equal(sameLinkSet([L(1), L(2)], [L(2), L(1)]), true);
  assert.equal(sameLinkSet([L(1)], [L(1), L(2)]), false);
  assert.equal(sameLinkSet([], []), true);
});

test('상태 문구와 연결 가능 상태', () => {
  assert.equal(linkStatusText('APPROVED'), '승인됨');
  assert.equal(linkStatusText(undefined), '');
  assert.equal(canEditLinks('DRAFT'), true);
  assert.equal(canEditLinks('PENDING'), true);
  assert.equal(canEditLinks('APPROVED'), false);
  assert.equal(canEditLinks('REJECTED'), false);
});
