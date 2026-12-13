'use client';

import { useRef, useState } from 'react';

const MAX = 8;

/**
 * '표' 단추를 누르면 나오는 격자 — 마우스를 올린 크기만큼 표를 넣는다 (한글·구글 문서와 같은 방식).
 * 키보드: Tab 한 번에 격자로 들어오고(칸 하나만 탭 정지점), 화살표로 크기를 고르고, Enter 로 넣는다.
 * 지금 크기는 스크린리더가 읽어 준다(aria-live).
 */
export function TableGridPicker({ onPick }: { onPick: (rows: number, cols: number, header: boolean) => void }) {
  const [hover, setHover] = useState<{ r: number; c: number }>({ r: 0, c: 0 });
  // 키보드로 서 있는 칸(탭 정지점) — 1줄 1칸에서 시작
  const [cur, setCur] = useState<{ r: number; c: number }>({ r: 1, c: 1 });
  const [header, setHeader] = useState(true);
  // 키보드로 다닐 때만 크기를 읽어 준다(마우스를 움직일 때마다 읽으면 소란스럽다)
  const [kbd, setKbd] = useState(false);
  const grid = useRef<HTMLDivElement>(null);
  const go = (r: number, c: number) => {
    const nr = Math.max(1, Math.min(MAX, r)), nc = Math.max(1, Math.min(MAX, c));
    setCur({ r: nr, c: nc }); setHover({ r: nr, c: nc });
    grid.current?.querySelector<HTMLElement>(`[data-rc="${nr}-${nc}"]`)?.focus();
  };
  const onKey = (e: React.KeyboardEvent) => {
    setKbd(true);
    const d: Record<string, [number, number]> = { ArrowDown: [1, 0], ArrowUp: [-1, 0], ArrowRight: [0, 1], ArrowLeft: [0, -1] };
    if (e.key in d) { e.preventDefault(); go(cur.r + d[e.key][0], cur.c + d[e.key][1]); }
    else if (e.key === 'Home') { e.preventDefault(); go(cur.r, 1); }
    else if (e.key === 'End') { e.preventDefault(); go(cur.r, MAX); }
  };
  return (
    <div className="carev-grid-picker">
      <div className="carev-grid-title" role="status" aria-live={kbd ? 'polite' : 'off'}>{hover.r ? `${hover.r}줄 × ${hover.c}칸` : '표 크기를 골라 주세요'}</div>
      <div className="carev-grid" ref={grid} role="grid" aria-label="표 크기 (화살표로 고르고 Enter로 넣어요)" onKeyDown={onKey}
        onMouseMove={() => setKbd(false)}
        onMouseLeave={() => setHover(grid.current?.contains(document.activeElement) ? cur : { r: 0, c: 0 })}>
        {Array.from({ length: MAX }, (_, r) => (
          <div key={r} className="carev-grid-row" role="row">
            {Array.from({ length: MAX }, (_, c) => (
              <button
                key={c}
                type="button"
                role="gridcell"
                data-rc={`${r + 1}-${c + 1}`}
                data-autofocus={r === 0 && c === 0 ? '' : undefined}
                tabIndex={cur.r === r + 1 && cur.c === c + 1 ? 0 : -1}
                aria-label={`${r + 1}줄 ${c + 1}칸 표`}
                className={r < hover.r && c < hover.c ? 'on' : ''}
                onMouseEnter={() => setHover({ r: r + 1, c: c + 1 })}
                onFocus={() => { setHover({ r: r + 1, c: c + 1 }); setCur({ r: r + 1, c: c + 1 }); }}
                onClick={() => onPick(r + 1, c + 1, header && r + 1 > 1)}
              />
            ))}
          </div>
        ))}
      </div>
      <label className="carev-grid-opt">
        <input type="checkbox" checked={header} onChange={(e) => setHeader(e.target.checked)} /> 윗줄을 머리줄로
      </label>
    </div>
  );
}
