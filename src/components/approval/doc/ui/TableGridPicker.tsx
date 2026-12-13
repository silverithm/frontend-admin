'use client';

import { useState } from 'react';

const MAX = 8;

/** '표' 단추를 누르면 나오는 격자 — 마우스를 올린 크기만큼 표를 넣는다 (한글·구글 문서와 같은 방식) */
export function TableGridPicker({ onPick }: { onPick: (rows: number, cols: number, header: boolean) => void }) {
  const [hover, setHover] = useState<{ r: number; c: number }>({ r: 0, c: 0 });
  const [header, setHeader] = useState(true);
  return (
    <div className="carev-grid-picker">
      <div className="carev-grid-title">{hover.r ? `${hover.r}줄 × ${hover.c}칸` : '표 크기를 골라 주세요'}</div>
      <div className="carev-grid" onMouseLeave={() => setHover({ r: 0, c: 0 })}>
        {Array.from({ length: MAX }, (_, r) => (
          <div key={r} className="carev-grid-row">
            {Array.from({ length: MAX }, (_, c) => (
              <button
                key={c}
                type="button"
                aria-label={`${r + 1}줄 ${c + 1}칸 표`}
                className={r < hover.r && c < hover.c ? 'on' : ''}
                onMouseEnter={() => setHover({ r: r + 1, c: c + 1 })}
                onFocus={() => setHover({ r: r + 1, c: c + 1 })}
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
