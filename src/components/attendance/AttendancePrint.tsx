'use client';

import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';

import { ATTEND_STEPS } from '@/lib/attendanceDisplay';
import { sanitizeQrSvg } from '@/lib/qrSvg';

export type PrintLayout = 'POSTER' | 'CARD';

interface SheetProps {
  layout: PrintLayout;
  qrSvg: string;
  orgName?: string | null;
  siteLabel?: string | null;
  radiusLabel: string;
}

/**
 * 출퇴근 QR 인쇄물. 종이에 찍히므로 화면 테마와 상관없이 흰 바탕·검은 글씨로 고정한다(다크 모드에서도 같다).
 *  - POSTER: A4 한 장에 큰 QR + 3단계 안내
 *  - CARD:   작은 카드, A4 한 장에 2장 (가운데 점선으로 잘라 쓴다)
 */
export function AttendancePrintSheet({ layout, qrSvg, orgName, siteLabel, radiusLabel }: SheetProps) {
  const svg = sanitizeQrSvg(qrSvg);
  const card = (
    <section className={layout === 'POSTER' ? 'attend-print-poster' : 'attend-print-card'}>
      <div className="attend-print-eyebrow">{orgName ? `${orgName}` : '케어브이'}</div>
      <h1 className="attend-print-title">출퇴근 QR</h1>
      <div
        className="attend-print-qr"
        role="img"
        aria-label="출퇴근 QR 코드"
        dangerouslySetInnerHTML={svg ? { __html: svg } : undefined}
      />
      <ol className="attend-print-steps">
        {ATTEND_STEPS.map((step, i) => (
          <li key={step}>
            <span className="attend-print-num">{i + 1}</span>
            <span>{step}</span>
          </li>
        ))}
      </ol>
      <p className="attend-print-note">
        {siteLabel ? `${siteLabel} · ` : ''}반경 {radiusLabel} 안에서만 기록돼요 · 휴대폰 위치(GPS)를 켜 주세요
      </p>
      <p className="attend-print-brand">케어브이 carev.kr</p>
    </section>
  );

  return (
    <>
      <style>{PRINT_CSS}</style>
      {layout === 'POSTER' ? (
        card
      ) : (
        <div className="attend-print-cardpage">
          {card}
          <div className="attend-print-cut" aria-hidden="true">✂ 자르는 선</div>
          {card}
        </div>
      )}
    </>
  );
}

const PRINT_CSS = `
.attend-print-sheet-root { background: #fff; color: #000; }
/* 글꼴을 못 박는다 — 인쇄본 안내 단계만 명조로 찍혔다(테마 변수가 이 뿌리에서 다시 풀리며 한글 글꼴이 빠짐). 종이에는 고딕 하나 */
.attend-print-sheet-root, .attend-print-sheet-root * { font-family: var(--font-figtree, Figtree), -apple-system, BlinkMacSystemFont, "Apple SD Gothic Neo", "Malgun Gothic", "Noto Sans KR", sans-serif; }
.attend-print-poster, .attend-print-card { color: #000; background: #fff; display: flex; flex-direction: column; align-items: center; text-align: center; box-sizing: border-box; }
.attend-print-poster { width: 210mm; min-height: 267mm; padding: 14mm 16mm; justify-content: center; gap: 8mm; page-break-after: avoid; }
.attend-print-poster .attend-print-eyebrow { font-size: 20pt; font-weight: 600; color: #444; }
.attend-print-poster .attend-print-title { font-size: 54pt; font-weight: 800; margin: 0; letter-spacing: -0.02em; }
.attend-print-poster .attend-print-qr { width: 120mm; height: 120mm; }
.attend-print-poster .attend-print-steps { font-size: 20pt; gap: 5mm; }
.attend-print-poster .attend-print-num { width: 13mm; height: 13mm; font-size: 20pt; }
.attend-print-poster .attend-print-note { font-size: 14pt; }
.attend-print-poster .attend-print-brand { font-size: 12pt; }
.attend-print-cardpage { width: 210mm; display: flex; flex-direction: column; }
.attend-print-card { height: 133mm; padding: 8mm 12mm; flex-direction: row; flex-wrap: wrap; justify-content: center; align-content: center; gap: 3mm 10mm; text-align: left; }
.attend-print-card .attend-print-eyebrow { width: 100%; text-align: center; font-size: 11pt; color: #444; }
.attend-print-card .attend-print-title { width: 100%; text-align: center; font-size: 26pt; font-weight: 800; margin: 0; }
.attend-print-card .attend-print-qr { width: 62mm; height: 62mm; flex: none; }
.attend-print-card .attend-print-steps { flex: 1; min-width: 70mm; max-width: 88mm; font-size: 13pt; gap: 3.5mm; }
.attend-print-card .attend-print-num { width: 8mm; height: 8mm; font-size: 12pt; }
.attend-print-card .attend-print-note { width: 100%; text-align: center; font-size: 9.5pt; margin: 0; }
.attend-print-card .attend-print-brand { width: 100%; text-align: center; font-size: 9pt; margin: 0; color: #666; }
.attend-print-cut { text-align: center; font-size: 8pt; color: #888; border-top: 0.4mm dashed #888; line-height: 0; padding-top: 0; height: 0; }
.attend-print-cut { line-height: 1; height: auto; padding-top: 0.5mm; }
.attend-print-qr svg { width: 100%; height: 100%; display: block; }
.attend-print-steps { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; font-weight: 700; }
.attend-print-steps li { display: flex; align-items: center; gap: 4mm; text-align: left; }
.attend-print-num { flex: none; display: inline-flex; align-items: center; justify-content: center; border-radius: 50%; background: #000; color: #fff; font-weight: 800; }
.attend-print-note { margin: 0; color: #333; }
.attend-print-brand { margin: 0; color: #666; font-weight: 600; }
@page { size: A4 portrait; margin: 0; }
@media print {
  body > *:not([data-attend-print-root]) { display: none !important; }
  html, body { background: #fff !important; height: auto !important; overflow: visible !important; margin: 0 !important; }
  .attend-print-sheet-root { -webkit-print-color-adjust: exact; print-color-adjust: exact; }
}
@media screen { [data-attend-print-root] { position: fixed; left: -99999px; top: 0; } }
`;

interface PrintHostProps extends Omit<SheetProps, 'layout'> {
  /** 값이 있으면 그 모양으로 인쇄 창을 연다. 창이 닫히면 onDone */
  layout: PrintLayout | null;
  onDone: () => void;
}

/** 인쇄본을 body 아래 포털로 그리고 인쇄 창을 연다 — 화면의 다른 부분은 @media print에서 숨긴다 */
export function AttendancePrintHost({ layout, onDone, ...sheet }: PrintHostProps) {
  const [host, setHost] = useState<HTMLElement | null>(null);

  useEffect(() => {
    setHost(document.body);
  }, []);

  useEffect(() => {
    if (!layout) return;
    const finish = () => onDone();
    window.addEventListener('afterprint', finish);
    // 인쇄본에서 처음 쓰는 글자(굵기)는 글꼴 파일을 아직 안 받았을 수 있다 — 다 받은 뒤 인쇄 창을 연다
    let cancelled = false;
    const frame = window.requestAnimationFrame(() => window.requestAnimationFrame(() => {
      const ready = document.fonts?.ready ?? Promise.resolve();
      void ready.then(() => { if (!cancelled) window.print(); });
    }));
    return () => {
      cancelled = true;
      window.cancelAnimationFrame(frame);
      window.removeEventListener('afterprint', finish);
    };
  }, [layout, onDone]);

  if (!host || !layout) return null;
  return createPortal(
    <div className="attend-print-sheet-root" data-attend-print-root="" data-astryx-theme="neutral">
      <AttendancePrintSheet layout={layout} {...sheet} />
    </div>,
    host,
  );
}
