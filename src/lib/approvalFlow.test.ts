import test from 'node:test';
import assert from 'node:assert/strict';
import {
  delegationForStep, groupLine, hasFlowFeatures, isJoinedWithPrevious, moveInLine, normalizeFlowLine, openSteps,
  removeFromLine, roleText, toLinePayload, toggleAgree, toggleJoinPrevious, validateFlowLine,
  type FlowApprover,
} from './approvalFlow.ts';

const P = (id: number, extra: Partial<FlowApprover> = {}): FlowApprover => ({ approverType: 'MEMBER', approverId: id, ...extra });

test('쓰지 않으면 지금과 같다 — 합의·묶음이 없는 결재선은 같은 배열 그대로, 요청에 role·parallelGroup 키가 없다', () => {
  const line = [P(1), P(2), P(3)];
  assert.equal(normalizeFlowLine(line), line);
  assert.deepEqual(toLinePayload(line), [
    { approverType: 'MEMBER', approverId: 1 },
    { approverType: 'MEMBER', approverId: 2 },
    { approverType: 'MEMBER', approverId: 3 },
  ]);
  assert.equal(validateFlowLine(line), null);
  assert.equal(hasFlowFeatures(line), false);
});

test('단계 이름 — 결재·합의·검토', () => {
  assert.equal(roleText('FINAL'), '결재');
  assert.equal(roleText('AGREE'), '합의');
  assert.equal(roleText('REVIEWER'), '검토');
  assert.equal(roleText(undefined), '검토');
});

test('합의로 바꾸기 — 마지막 단계는 못 바꾼다, 다시 누르면 검토로 돌아오고 키가 사라진다', () => {
  const line = [P(1), P(2), P(3)];
  const agreed = toggleAgree(line, 0);
  assert.equal(agreed[0].role, 'AGREE');
  assert.deepEqual(toLinePayload(agreed)[0], { approverType: 'MEMBER', approverId: 1, role: 'AGREE' });
  assert.equal(toggleAgree(line, 2), line);
  const back = toggleAgree(agreed, 0);
  assert.equal('role' in back[0], false);
});

test('앞 단계와 함께 결재 — 묶고, 풀면 순차로 돌아온다', () => {
  const line = [P(1), P(2), P(3), P(4)];
  const joined = toggleJoinPrevious(line, 1);
  assert.deepEqual(joined.map((p) => p.parallelGroup), [1, 1, undefined, undefined]);
  assert.equal(isJoinedWithPrevious(joined, 1), true);
  assert.equal(groupLine(joined).length, 3);
  const unjoined = toggleJoinPrevious(joined, 1);
  assert.deepEqual(unjoined.map((p) => p.parallelGroup), [undefined, undefined, undefined, undefined]);
});

test('마지막 단계는 묶을 수 없고 첫 단계는 앞이 없다', () => {
  const line = [P(1), P(2), P(3)];
  assert.equal(toggleJoinPrevious(line, 2), line);
  assert.equal(toggleJoinPrevious(line, 0), line);
});

test('묶음을 풀면 그 사람 앞에서 둘로 나뉜다 — 뒤가 둘 이상이면 새 묶음, 혼자면 순차', () => {
  const line = [P(1), P(2), P(3), P(4), P(5)];
  const three = toggleJoinPrevious(toggleJoinPrevious(line, 1), 2);
  assert.deepEqual(three.map((p) => p.parallelGroup), [1, 1, 1, undefined, undefined]);
  // 2번 앞에서 나누면 1번 혼자(순차), 2·3번은 새 묶음으로 남는다
  assert.deepEqual(toggleJoinPrevious(three, 1).map((p) => p.parallelGroup), [undefined, 1, 1, undefined, undefined]);
  // 3번 앞에서 나누면 3번 혼자 → 순차, 1·2번은 묶음 유지
  assert.deepEqual(toggleJoinPrevious(three, 2).map((p) => p.parallelGroup), [1, 1, undefined, undefined, undefined]);
  const four = toggleJoinPrevious(three, 3);
  assert.deepEqual(four.map((p) => p.parallelGroup), [1, 1, 1, 1, undefined]);
  assert.deepEqual(toggleJoinPrevious(four, 1).map((p) => p.parallelGroup), [undefined, 1, 1, 1, undefined]);
});

test('묶기 — 뒤 사람들과 이미 묶음의 맨 앞이면 그 묶음 전체가 앞 사람과 합쳐진다', () => {
  const l = [P(1), P(2, { parallelGroup: 1 }), P(3, { parallelGroup: 1 }), P(4)];
  assert.deepEqual(toggleJoinPrevious(l, 1).map((p) => p.parallelGroup), [1, 1, 1, undefined]);
  const two = [P(1, { parallelGroup: 1 }), P(2, { parallelGroup: 1 }), P(3, { parallelGroup: 2 }), P(4, { parallelGroup: 2 }), P(5)];
  assert.deepEqual(toggleJoinPrevious(two, 2).map((p) => p.parallelGroup), [1, 1, 1, 1, undefined]);
});

test('moveInLine — 마지막 자리와는 못 바꾸고, 묶음 경계는 넘지 않으며, 혼자인 단계는 묶음을 통째로 건너뛴다', () => {
  const seq = [P(1), P(2), P(3)];
  assert.equal(moveInLine(seq, 1, 1), seq);
  assert.deepEqual(moveInLine(seq, 0, 1).map((p) => p.approverId), [2, 1, 3]);
  const g = [P(1, { parallelGroup: 1 }), P(2, { parallelGroup: 1 }), P(3), P(4)];
  assert.equal(moveInLine(g, 1, 1), g);
  assert.deepEqual(moveInLine(g, 0, 1).map((p) => p.approverId), [2, 1, 3, 4]);
  const solo = [P(1), P(2, { parallelGroup: 1 }), P(3, { parallelGroup: 1 }), P(4)];
  const moved = moveInLine(solo, 0, 1);
  assert.deepEqual(moved.map((p) => p.approverId), [2, 3, 1, 4]);
  assert.deepEqual(moved.map((p) => p.parallelGroup), [1, 1, undefined, undefined]);
});

test('openSteps — 반려된 단계가 있으면 열린 차례가 없다', () => {
  const steps = [
    { stepOrder: 1, status: 'REJECTED', approverId: 'a', parallelGroup: 1 },
    { stepOrder: 2, status: 'PENDING', approverId: 'b', parallelGroup: 1 },
  ];
  assert.deepEqual(openSteps(steps), []);
});

test('사람을 빼서 묶음이 한 명이 되면 묶음이 풀린다, 마지막은 늘 단독 결재', () => {
  const l = toggleJoinPrevious([P(1), P(2), P(3)], 1);
  const removed = removeFromLine(l, 0);
  assert.deepEqual(removed.map((p) => p.parallelGroup), [undefined, undefined]);
  const withAgreeLast = normalizeFlowLine([P(1), P(2, { role: 'AGREE', parallelGroup: 1 })]);
  assert.equal(withAgreeLast[1].role, undefined);
  assert.equal(withAgreeLast[1].parallelGroup, undefined);
});

test('자리 옮기기 — 묶음 번호는 이어진 것끼리만 유지된다', () => {
  const l = toggleJoinPrevious([P(1), P(2), P(3), P(4)], 1); // [1,2]묶음, 3, 4
  const moved = moveInLine(l, 2, -1); // 3이 묶음 가운데로 올라가면 3이 2와 자리를 바꾸고 묶음이 끊긴다
  assert.equal(validateFlowLine(moved), null);
});

test('검사 — 마지막이 합의이거나 묶음, 한 명짜리 묶음, 떨어진 같은 번호, 중복, 5명 초과를 알린다', () => {
  assert.match(validateFlowLine([P(1), P(2, { role: 'AGREE' })])!, /마지막/);
  assert.match(validateFlowLine([P(1, { parallelGroup: 1 }), P(2), P(3)])!, /두 명 이상/);
  assert.match(validateFlowLine([P(1, { parallelGroup: 1 }), P(2, { parallelGroup: 1 }), P(3), P(4, { parallelGroup: 1 }), P(5, { parallelGroup: 1 }), P(6)])!, /이어서/);
  assert.match(validateFlowLine([P(1), P(1)])!, /두 번/);
  assert.match(validateFlowLine([1, 2, 3, 4, 5, 6].map((n) => P(n)))!, /최대 5명/);
});

test('지금 열린 단계 — 순차는 지금처럼 하나, 묶음이면 대기 중인 묶음 전원', () => {
  const seq = [
    { stepOrder: 1, status: 'APPROVED', approverId: '1' },
    { stepOrder: 2, status: 'PENDING', approverId: '2' },
    { stepOrder: 3, status: 'PENDING', approverId: '3' },
  ];
  assert.deepEqual(openSteps(seq).map((s) => s.approverId), ['2']);
  const par = [
    { stepOrder: 1, status: 'PENDING', approverId: '1', parallelGroup: 1 },
    { stepOrder: 2, status: 'APPROVED', approverId: '2', parallelGroup: 1 },
    { stepOrder: 3, status: 'PENDING', approverId: '3', parallelGroup: 1 },
    { stepOrder: 4, status: 'PENDING', approverId: '4' },
  ];
  assert.deepEqual(openSteps(par).map((s) => s.approverId), ['1', '3']);
  assert.deepEqual(openSteps([]), []);
  assert.deepEqual(openSteps(undefined), []);
});

test('대결 — 기간 안·철회 아님·범위 맞을 때만, 관리자 id 형식 구분', () => {
  const now = Date.parse('2026-12-14T10:00:00+09:00');
  const base = { fromType: 'MEMBER', fromId: 7, startAt: '2026-12-10T00:00:00+09:00', endAt: '2026-12-20T00:00:00+09:00', scope: 'ALL' as const };
  assert.ok(delegationForStep({ approverId: '7' }, 5, [base], now));
  assert.equal(delegationForStep({ approverId: '8' }, 5, [base], now), undefined);
  assert.equal(delegationForStep({ approverId: 'admin_7' }, 5, [base], now), undefined);
  assert.ok(delegationForStep({ approverId: 'admin_7' }, 5, [{ ...base, fromType: 'ADMIN' }], now));
  assert.equal(delegationForStep({ approverId: '7' }, 5, [{ ...base, endAt: '2026-12-13T00:00:00+09:00' }], now), undefined);
  assert.equal(delegationForStep({ approverId: '7' }, 5, [{ ...base, status: '철회' }], now), undefined);
  assert.ok(delegationForStep({ approverId: '7' }, 5, [{ ...base, status: '진행 중' }], now));
  const tpl = { ...base, scope: 'TEMPLATE' as const, templateId: 5 };
  assert.ok(delegationForStep({ approverId: '7' }, '5', [tpl], now));
  assert.equal(delegationForStep({ approverId: '7' }, 6, [tpl], now), undefined);
});
