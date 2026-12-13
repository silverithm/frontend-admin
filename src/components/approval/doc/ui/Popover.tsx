'use client';

import { useEffect, useRef, type ReactNode } from 'react';

/** 바깥을 누르거나 Esc 를 누르면 닫히는 작은 떠 있는 창 */
export function Popover({
  open,
  onClose,
  children,
  className = '',
  align = 'left',
}: {
  open: boolean;
  onClose: () => void;
  children: ReactNode;
  className?: string;
  align?: 'left' | 'right';
}) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const down = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) {
        // 트리거 단추를 다시 누른 경우는 단추가 직접 처리한다
        if ((e.target as HTMLElement).closest?.('[data-popover-trigger]')) return;
        onClose();
      }
    };
    const key = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    document.addEventListener('pointerdown', down);
    document.addEventListener('keydown', key);
    return () => {
      document.removeEventListener('pointerdown', down);
      document.removeEventListener('keydown', key);
    };
  }, [open, onClose]);
  if (!open) return null;
  return (
    <div
      ref={ref}
      className={`carev-pop ${align === 'right' ? 'is-right' : ''} ${className}`}
      // 에디터에서 선택이 풀리지 않게 마우스다운을 막되, 입력창은 눌려야 한다
      onMouseDown={(e) => {
        const t = e.target as HTMLElement;
        if (!t.closest('input,select,textarea')) e.preventDefault();
      }}
    >
      {children}
    </div>
  );
}
