'use client';

import { useLayoutEffect, useRef, useState, type ReactNode } from 'react';

/**
 * 사진 알약을 정해진 줄 수(기본 두 줄)까지만 늘어놓고, 넘치는 사람은 '외 N명' 단추 하나로 접는다.
 * 대시보드 출근·휴무자 칸(2026-12-01) — 칸 높이를 두 줄로 고정해야 옆 칸과 줄이 맞고,
 * 스크롤 상자에 넣으면 셋째 줄이 반쯤 잘려 보였다.
 *
 * 화면에 보이지 않는 측정 층에 전부 그려 줄마다 위치를 재고, 마지막 줄에는 '외 N명' 자리를 남긴다.
 */
export function FitChips({
  chips,
  signature,
  renderMore,
  maxLines = 2,
}: {
  chips: ReactNode[];
  /** 알약 내용이 바뀌었는지 알아보는 값 — 바뀌면 다시 잰다 */
  signature: string;
  renderMore: (hiddenCount: number) => ReactNode;
  maxLines?: number;
}) {
  const measureRef = useRef<HTMLDivElement>(null);
  const [fit, setFit] = useState(chips.length);

  useLayoutEffect(() => {
    const el = measureRef.current;
    if (!el) return;
    const compute = () => {
      const kids = Array.from(el.children) as HTMLElement[];
      const moreEl = kids.pop();
      if (!moreEl || kids.length === 0) {
        setFit(kids.length);
        return;
      }
      const tops = Array.from(new Set(kids.map((k) => k.offsetTop))).sort((a, b) => a - b);
      if (tops.length <= maxLines) {
        setFit(kids.length);
        return;
      }
      const lastTop = tops[maxLines - 1];
      const gap = parseFloat(getComputedStyle(el).columnGap) || 0;
      let n = kids.filter((k) => k.offsetTop <= lastTop).length;
      // 마지막 줄 끝에 '외 N명' 단추가 들어갈 자리를 남긴다
      while (n > 0) {
        const last = kids[n - 1];
        if (last.offsetTop < lastTop) break;
        if (last.offsetLeft + last.offsetWidth + gap + moreEl.offsetWidth <= el.clientWidth) break;
        n -= 1;
      }
      setFit(n);
    };
    compute();
    const observer = new ResizeObserver(compute);
    observer.observe(el);
    return () => observer.disconnect();
    // signature가 알약 내용을 대신한다(배열은 그릴 때마다 새로 만들어진다)
  }, [signature, maxLines]);

  const hidden = chips.length - fit;
  return (
    <div className="carev-fitchips">
      <div ref={measureRef} className="carev-dash-chips carev-fitchips-measure" aria-hidden="true" inert>
        {chips}
        {renderMore(chips.length)}
      </div>
      <div className="carev-dash-chips">
        {chips.slice(0, fit)}
        {hidden > 0 && renderMore(hidden)}
      </div>
    </div>
  );
}
