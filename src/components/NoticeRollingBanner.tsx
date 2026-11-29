'use client';

import { useState, useEffect, useRef, useCallback } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { IconSpeakerphone, IconPlayerPause, IconPlayerPlay } from '@tabler/icons-react';
import { HStack } from '@astryxdesign/core/Stack';
import { Text } from '@astryxdesign/core/Text';
import { Icon } from '@astryxdesign/core/Icon';
import { getNotices } from '@/lib/apiService';
import { useVisiblePolling } from '@/lib/useVisiblePolling';
import { Notice } from '@/types/notice';
import { duration, easeStandard } from '@/theme/motion';

interface NoticeRollingBannerProps {
  onNoticeClick: () => void;
  autoScrollInterval?: number;
  maxNotices?: number;
  /** 받아온 전체 공지 목록(자르기 전)을 셸에 넘긴다 — 사이드바 새 공지 배지가 같은 데이터를 쓴다 */
  onNoticesLoaded?: (notices: Notice[]) => void;
}

export default function NoticeRollingBanner({
  onNoticeClick,
  autoScrollInterval = 5000,
  maxNotices = 5,
  onNoticesLoaded,
}: NoticeRollingBannerProps) {
  const [notices, setNotices] = useState<Notice[]>([]);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [isHovered, setIsHovered] = useState(false);
  const [isFocused, setIsFocused] = useState(false);
  const [isUserPaused, setIsUserPaused] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const intervalRef = useRef<NodeJS.Timeout | null>(null);

  const fetchNotices = useCallback(async () => {
    try {
      const response = await getNotices({ status: 'PUBLISHED' });

      const sortedNotices = (response.notices as Notice[]).sort((a, b) => {
        if (a.isPinned !== b.isPinned) return a.isPinned ? -1 : 1;
        if (a.priority !== b.priority) {
          const priorityOrder: Record<string, number> = { HIGH: 0, NORMAL: 1, LOW: 2 };
          return (priorityOrder[a.priority] ?? 1) - (priorityOrder[b.priority] ?? 1);
        }
        return new Date(b.publishedAt || b.createdAt).getTime() -
               new Date(a.publishedAt || a.createdAt).getTime();
      });

      setNotices(sortedNotices.slice(0, maxNotices));
      onNoticesLoaded?.(sortedNotices);
    } catch (error) {
      console.error('Failed to fetch notices:', error);
    } finally {
      setIsLoading(false);
    }
  }, [maxNotices, onNoticesLoaded]);

  // 공지 로드 + 5분 주기 갱신 (보고 있는 탭에서만)
  useVisiblePolling(fetchNotices, 300000);

  // Auto-scroll when 2+ notices and not hovered
  useEffect(() => {
    if (notices.length <= 1 || isHovered || isFocused || isUserPaused) {
      if (intervalRef.current) {
        clearInterval(intervalRef.current);
        intervalRef.current = null;
      }
      return;
    }

    intervalRef.current = setInterval(() => {
      setCurrentIndex(prev => (prev + 1) % notices.length);
    }, autoScrollInterval);

    return () => {
      if (intervalRef.current) clearInterval(intervalRef.current);
    };
  }, [notices.length, isHovered, isFocused, isUserPaused, autoScrollInterval]);

  if (isLoading || notices.length === 0) return null;

  const currentNotice = notices[currentIndex];

  const getBadgeStyle = (): React.CSSProperties => {
    if (currentNotice.priority === 'HIGH') {
      return { backgroundColor: 'var(--color-background-red)', color: 'var(--color-text-red)' };
    }
    if (currentNotice.isPinned) {
      return { backgroundColor: 'var(--color-background-orange)', color: 'var(--color-text-orange)' };
    }
    return { backgroundColor: 'var(--color-background-blue)', color: 'var(--color-text-blue)' };
  };

  const getBadgeLabel = () => {
    if (currentNotice.priority === 'HIGH') return '긴급';
    if (currentNotice.isPinned) return '고정';
    return '공지';
  };

  return (
    <div
      className="carev-header-band"
      style={{
        width: '100%',
        height: 'var(--carev-header-height)',
        background: 'var(--color-header-background)',
        borderBottom: '1px solid var(--color-header-border)',
        position: 'relative',
        overflow: 'hidden',
        transition: 'box-shadow var(--duration-medium) var(--ease-standard)',
        boxShadow: isHovered ? 'var(--shadow-low)' : 'none',
        display: 'flex',
        alignItems: 'center',
        padding: '0 var(--spacing-6)',
      }}
      onMouseEnter={() => setIsHovered(true)}
      onMouseLeave={() => setIsHovered(false)}
      onFocus={() => setIsFocused(true)}
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setIsFocused(false);
      }}
      role="region"
      aria-label="공지사항 롤링 배너"
    >
      <HStack
        gap={3}
        vAlign="center"
        width="100%"
        style={{ maxWidth: '1140px', margin: '0 auto', height: '100%' }}
      >
        {/* 공지 한 줄 — 안쪽이 진짜 버튼. 바뀔 때 기다리지 않고 겹쳐서 넘어간다 */}
        <div style={{ position: 'relative', flex: 1, minWidth: 0, height: '100%' }}>
          <AnimatePresence initial={false}>
            <motion.button
              type="button"
              key={currentNotice.id}
              onClick={onNoticeClick}
              aria-label={`${getBadgeLabel()} ${currentNotice.title || '(제목 없음)'} — 공지사항 열기`}
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0 }}
              transition={{ duration: duration.fast, ease: easeStandard }}
              style={{
                position: 'absolute',
                inset: 0,
                display: 'flex',
                alignItems: 'center',
                gap: 'var(--spacing-3)',
                width: '100%',
                padding: 0,
                margin: 0,
                border: 'none',
                background: 'transparent',
                font: 'inherit',
                color: 'inherit',
                textAlign: 'left',
                cursor: 'pointer',
              }}
            >
              {/* Icon + Label */}
              <HStack gap={1} vAlign="center" style={{ flexShrink: 0 }}>
                <Icon icon={IconSpeakerphone} size="sm" color="primary" />
                <Text type="label" color="primary" weight="medium" textWrap="nowrap">
                  공지사항
                </Text>
              </HStack>

              {/* Badge */}
              <div style={{
                ...getBadgeStyle(),
                padding: 'var(--spacing-0-5) var(--spacing-2)',
                borderRadius: 'var(--radius-none)',
                whiteSpace: 'nowrap',
                flexShrink: 0,
              }}>
                <Text type="label" weight="semibold" color="inherit" textWrap="nowrap">
                  {getBadgeLabel()}
                </Text>
              </div>

              {/* Notice Title */}
              <Text
                type="body"
                weight="medium"
                color="primary"
                maxLines={1}
                style={{ flex: 1, minWidth: 0 }}
              >
                {currentNotice.title || '(제목 없음)'}
              </Text>
            </motion.button>
          </AnimatePresence>
        </div>

        {/* 점 줄 + 멈춤 단추 — 공지가 바뀌어도 그대로 있어 포커스가 안 끊긴다 */}
        {notices.length > 1 && (
          <HStack gap={0.5} vAlign="center" style={{ flexShrink: 0 }}>
            {notices.map((_, index) => (
              <button
                key={index}
                type="button"
                onClick={() => setCurrentIndex(index)}
                aria-label={`공지사항 ${index + 1}`}
                aria-current={index === currentIndex ? 'true' : undefined}
                style={{
                  // 누르는 영역은 24px, 눈에 보이는 점은 안쪽 6px 그대로
                  position: 'relative',
                  width: index === currentIndex ? '28px' : '18px',
                  minWidth: '24px',
                  height: '24px',
                  padding: 0,
                  border: 'none',
                  background: 'transparent',
                  cursor: 'pointer',
                  display: 'inline-flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <span
                  aria-hidden="true"
                  style={{
                    display: 'block',
                    width: index === currentIndex ? '16px' : '6px',
                    height: '6px',
                    borderRadius: 'var(--radius-none)',
                    // 면이 기본 틸이라 틸(accent) 점은 묻힌다 — 현재 점은 흰색, 나머지는 흰색을 옅게
                    backgroundColor: index === currentIndex
                      ? 'var(--color-header-text)'
                      : 'color-mix(in srgb, var(--color-header-text) 40%, transparent)',
                    transition: 'background-color var(--duration-medium) var(--ease-standard)',
                  }}
                />
              </button>
            ))}
            <button
              type="button"
              onClick={() => setIsUserPaused((v) => !v)}
              aria-label="공지 자동 넘김 멈춤"
              aria-pressed={isUserPaused}
              title="자동 넘김 멈춤"
              style={{
                width: '24px',
                height: '24px',
                marginLeft: 'var(--spacing-1)',
                padding: 0,
                border: 'none',
                borderRadius: 'var(--radius-none)',
                background: 'color-mix(in srgb, var(--color-header-text) 16%, transparent)',
                color: 'var(--color-header-text)',
                cursor: 'pointer',
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              {isUserPaused
                ? <IconPlayerPlay size={14} aria-hidden="true" />
                : <IconPlayerPause size={14} aria-hidden="true" />}
            </button>
          </HStack>
        )}
      </HStack>
    </div>
  );
}
