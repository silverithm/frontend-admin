import React from 'react';
import { Card } from '@astryxdesign/core/Card';
import { Skeleton } from '@astryxdesign/core/Skeleton';
import { VStack, HStack } from '@astryxdesign/core/Stack';
import { subheaderStyle, subheaderClass } from './subheaderStyle';

/*
 * 대시보드 첫 로딩 뼈대 (2026-11-20, 2026-12-01 칸 배치 변경).
 * 회색 큰 판 몇 장이면 데이터가 들어올 때 화면 구조가 통째로 바뀌어 튄다.
 * 실제 화면과 같은 격자(.carev-dash-grid)와 칸 클래스를 써서 인사말 줄 →
 * 출근·휴무자 → 공지사항·전자결재·요양 소식 → 오늘의 일정·업무진행도 순서로 같은 자리에 뼈대를 깐다.
 */

/** 칸 머리줄(아이콘 + 제목 두 줄) */
function CardHeaderSkeleton({ index = 0 }: { index?: number }) {
  return (
    <div className={subheaderClass} style={{ ...subheaderStyle, padding: 'var(--spacing-3) var(--spacing-4)' }}>
      <HStack gap={2} vAlign="center">
        <Skeleton width={32} height={32} radius={2} index={index} />
        <VStack gap={1} align="start">
          <Skeleton width={72} height={16} radius={2} index={index} />
          <Skeleton width={44} height={12} radius={2} index={index} />
        </VStack>
      </HStack>
    </div>
  );
}

/** 칸: 머리줄 + 본문 줄 몇 개 */
function PanelCardSkeleton({ className, rows = 2, rowHeight = 36, index = 0 }: { className: string; rows?: number; rowHeight?: number; index?: number }) {
  return (
    <div className={className}>
      <Card padding={0} height="100%">
        <VStack gap={0} height="100%">
          <CardHeaderSkeleton index={index} />
          <div style={{ padding: 'var(--spacing-2)', flex: 1, minHeight: 0, overflow: 'hidden' }}>
            <VStack gap={1}>
              {Array.from({ length: rows }, (_, i) => (
                <div key={i} style={{ padding: 'var(--spacing-2)' }}>
                  <Skeleton width="100%" height={rowHeight} radius={2} index={index + i} />
                </div>
              ))}
            </VStack>
          </div>
        </VStack>
      </Card>
    </div>
  );
}

export default function DashboardSkeleton() {
  return (
    <div
      className="carev-dash-root carev-skel-rows"
      role="status"
      aria-label="대시보드를 불러오는 중"
      style={{ display: 'flex', minHeight: 0, flex: 1, flexDirection: 'column', gap: 'var(--spacing-3)', paddingBottom: 'var(--spacing-4)' }}
    >
      {/* 인사말 줄 */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
        <HStack gap={2} vAlign="center">
          <Skeleton width={180} height={20} radius={2} />
          <Skeleton width={120} height={16} radius={2} index={1} />
        </HStack>
        <Skeleton width={72} height={20} radius={2} index={2} />
      </div>

      <div className="carev-dash-grid">
        <PanelCardSkeleton className="carev-dash-a-att" rows={1} rowHeight={24} />
        <PanelCardSkeleton className="carev-dash-a-off" rows={1} rowHeight={24} index={1} />
        <PanelCardSkeleton className="carev-dash-a-notice" index={2} />
        <PanelCardSkeleton className="carev-dash-a-approval" index={3} />
        <PanelCardSkeleton className="carev-dash-a-news" index={4} />
        <PanelCardSkeleton className="carev-dash-a-today" rows={5} rowHeight={40} index={5} />
        <PanelCardSkeleton className="carev-dash-a-work" rows={5} rowHeight={40} index={6} />
      </div>
    </div>
  );
}
