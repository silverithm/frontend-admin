'use client';

/**
 * QR 한 장 인쇄 — 차량 QR("차 안에 붙여 두세요")과 기사 화면 QR 둘 다 쓴다.
 * body 바로 아래(portal)에 사본을 그리고 인쇄할 때 나머지 화면을 숨긴다(다른 실험실 인쇄본과 같은 방식).
 */
import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { sanitizeQrSvg } from '@/lib/qrSvg';
import styles from './TransportAttend.module.css';

export interface QrPrintJob {
  key: number;
  eyebrow: string;
  title: string;
  note: string;
  small: string;
  qrSvg: string;
}

export default function QrPrint({ job, onDone }: { job: QrPrintJob | null; onDone: () => void }) {
  const [host, setHost] = useState<HTMLElement | null>(null);
  useEffect(() => {
    setHost(document.body);
  }, []);

  useEffect(() => {
    if (!job) return;
    window.addEventListener('afterprint', onDone);
    let cancelled = false;
    const frame = window.requestAnimationFrame(() =>
      window.requestAnimationFrame(() => {
        const ready = document.fonts?.ready ?? Promise.resolve();
        void ready.then(() => {
          if (!cancelled) window.print();
        });
      }),
    );
    return () => {
      cancelled = true;
      window.cancelAnimationFrame(frame);
      window.removeEventListener('afterprint', onDone);
    };
  }, [job, onDone]);

  if (!host || !job) return null;
  const svg = sanitizeQrSvg(job.qrSvg);
  return createPortal(
    <div data-lab-print-root="" data-astryx-theme="neutral">
      <style>{`
        @page { size: A4 portrait; margin: 14mm; }
        @media print {
          body > *:not([data-lab-print-root]) { display: none !important; }
          html, body { background: var(--color-background-card) !important; height: auto !important; overflow: visible !important; }
        }
      `}</style>
      <div className={styles.printRoot}>
        <p className={styles.printEyebrow}>{job.eyebrow}</p>
        <h1 className={styles.printNo}>{job.title}</h1>
        <div className={styles.printQr} role="img" aria-label={`${job.title} QR`} dangerouslySetInnerHTML={svg ? { __html: svg } : undefined} />
        <p className={styles.printNote}>{job.note}</p>
        <p className={styles.printSmall}>{job.small}</p>
      </div>
    </div>,
    host,
  );
}
