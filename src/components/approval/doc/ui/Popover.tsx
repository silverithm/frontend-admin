'use client';

import { useEffect, useRef, type ReactNode } from 'react';

// 마지막 입력이 키보드였는지 — 키보드로 열었을 때만 팝업 안으로 포커스를 옮긴다(마우스로 열면 편집기 선택을 그대로 둔다)
let lastInputKeyboard = false;
if (typeof document !== 'undefined') {
  document.addEventListener('keydown', () => { lastInputKeyboard = true; }, true);
  document.addEventListener('pointerdown', () => { lastInputKeyboard = false; }, true);
}
const ITEMS = 'button:not(:disabled),input:not(:disabled),select:not(:disabled),[tabindex="0"]';

/** 바깥을 누르거나 Esc 를 누르면 닫히는 작은 떠 있는 창. 키보드로 열면 안으로 들어가고, 화살표로 다니고, 닫으면 단추로 돌아온다 */
export function Popover({
  open,
  onClose,
  children,
  className = '',
  align = 'left',
  menu = false,
}: {
  open: boolean;
  onClose: () => void;
  children: ReactNode;
  className?: string;
  align?: 'left' | 'right';
  /** 메뉴 항목 목록이면 true — role="menu" */
  menu?: boolean;
}) {
  const ref = useRef<HTMLDivElement>(null);
  // 열릴 때 포커스가 열기 단추에 있으면(= 키보드로 열었으면) 첫 항목으로 들어간다. 마우스로 열면 편집기 선택을 그대로 둔다
  useEffect(() => {
    if (!open) return;
    const active = document.activeElement as HTMLElement | null;
    // 메뉴 항목을 눌러 다른 팝업(기호 등)을 열면 눌렀던 항목이 사라져 포커스가 body 로 떨어진다 — 그것도 키보드 흐름으로 본다
    if (lastInputKeyboard && (active?.closest?.('[data-popover-trigger]') || active === document.body)) {
      const el = ref.current?.querySelector<HTMLElement>('[data-autofocus]') ?? ref.current?.querySelector<HTMLElement>(ITEMS);
      el?.focus();
    }
  }, [open]);
  useEffect(() => {
    if (!open) return;
    const down = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) {
        // 트리거 단추를 다시 누른 경우는 단추가 직접 처리한다
        if ((e.target as HTMLElement).closest?.('[data-popover-trigger]')) return;
        onClose();
      }
    };
    const key = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      const inside = !!ref.current?.contains(document.activeElement);
      onClose();
      // 안에서 키보드로 다니던 중이었으면 열었던 단추로 돌아간다
      if (inside) (ref.current?.closest('.carev-toolbar-wrap') ?? document).querySelector<HTMLElement>('[data-popover-trigger][aria-expanded="true"]')?.focus();
    };
    document.addEventListener('pointerdown', down);
    document.addEventListener('keydown', key);
    return () => {
      document.removeEventListener('pointerdown', down);
      document.removeEventListener('keydown', key);
    };
  }, [open, onClose]);
  if (!open) return null;
  const onKeyDown = (e: React.KeyboardEvent) => {
    if (!['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(e.key)) return;
    if (!menu) return;
    const items = Array.from(ref.current?.querySelectorAll<HTMLElement>('[role="menuitem"]:not(:disabled)') ?? []);
    if (!items.length) return;
    e.preventDefault();
    const i = items.indexOf(document.activeElement as HTMLElement);
    const next = e.key === 'Home' ? 0 : e.key === 'End' ? items.length - 1 : e.key === 'ArrowDown' ? (i + 1) % items.length : (i - 1 + items.length) % items.length;
    items[next].focus();
  };
  return (
    <div
      ref={ref}
      className={`carev-pop ${align === 'right' ? 'is-right' : ''} ${className}`}
      role={menu ? 'menu' : undefined}
      aria-label={menu ? '더 보기' : undefined}
      onKeyDown={onKeyDown}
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
