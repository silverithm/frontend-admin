'use client';

import { Text } from '@astryxdesign/core/Text';
import MemberAvatar from '@/components/MemberAvatar';
import type { ApprovalStep, ApprovalStatus } from '@/types/approval';
import { groupLine, joinNames } from '@/lib/approvalFlow';
import '@/styles/staff.css';

interface ApprovalTurnLineProps {
  status: ApprovalStatus;
  approvalLine?: ApprovalStep[];
}

/**
 * 결재 목록 행의 '○○ 차례 · 2/3' 한 줄 + 단계 점.
 * 진행중 문서만, 결재선이 있을 때만 그린다(결재선 없는 옛 문서는 아무것도 그리지 않는다).
 * 점: 끝난(승인·건너뜀) 단계는 채움, 지금 단계는 테두리, 남은 단계는 빈 점.
 */
export function ApprovalTurnLine({ status, approvalLine }: ApprovalTurnLineProps) {
  if (status !== 'PENDING' || !approvalLine || approvalLine.length === 0) return null;
  const steps = [...approvalLine].sort((a, b) => a.stepOrder - b.stepOrder);
  // 함께 결재(병렬) 묶음은 한 단계로 센다 — 묶음이 없으면 단계 하나가 한 칸이라 예전과 같다
  const groups = groupLine(steps);
  const currentIndex = groups.findIndex((group) => group.members.some((step) => step.status === 'PENDING'));
  if (currentIndex < 0) return null;
  const waiting = groups[currentIndex].members.filter((step) => step.status === 'PENDING');
  const current = waiting[0];
  const text = `${joinNames(waiting.map((step) => step.approverName))} 차례 · ${currentIndex + 1}/${groups.length}`;

  return (
    <span className="carev-turn" aria-label={text}>
      <span className="carev-turn-dots" aria-hidden>
        {groups.map((group, index) => (
          <span
            key={group.members[0].id ?? index}
            className="carev-turn-dot"
            data-state={index === currentIndex ? 'current' : group.members.some((step) => step.status === 'PENDING') ? 'todo' : 'done'}
          />
        ))}
      </span>
      {/* 지금 차례인 사람 얼굴(2026-11-18) — 결재가 누구에게서 멈춰 있는지 이름보다 먼저 들어온다 */}
      <span className="carev-turn-who">
        <MemberAvatar name={current.approverName} id={current.approverId} type={current.approverType} size={16} />
        <Text type="supporting" color="secondary">{text}</Text>
      </span>
    </span>
  );
}
