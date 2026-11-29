'use client';

import { FiSquare, FiCheckSquare } from 'react-icons/fi';
import { AS_TASK_HINT } from '@/lib/chatTask';

interface Props {
  on: boolean;
  onToggle: () => void;
}

/**
 * 입력창 바로 위 '업무로 등록' 칩 — 초안에 팀 호출(@요양팀)이 있을 때만 부른 쪽이 그린다.
 * 꺼 둔 채가 기본(그냥 호출). 켜면 틸로 차고 한 줄 안내가 붙는다.
 */
export function ChatAsTaskChip({ on, onToggle }: Props) {
  return (
    <div className="carev-astask" data-on={on}>
      <button type="button" className="carev-astask-chip" data-on={on} aria-pressed={on} onClick={onToggle}>
        {on ? <FiCheckSquare aria-hidden size={16} /> : <FiSquare aria-hidden size={16} />}
        업무로 등록
      </button>
      {on && <span className="carev-astask-hint">{AS_TASK_HINT}</span>}
    </div>
  );
}
