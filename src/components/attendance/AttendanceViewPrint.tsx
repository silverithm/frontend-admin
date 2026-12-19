'use client';

import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';

import { monthDayKeys, weekdayOf, formatWorked } from '@/lib/attendanceDisplay';
import { attendanceRowKey } from '@/lib/attendanceHome';
import { PrintFrame, PRINT_FRAME_CSS } from '@/components/print/PrintFrame';
import { PRINT_PAGE_MARGIN_MM, printContentWidthMm } from '@/lib/printFrame';
import {
  memberSummary, monthCell, personDayLines, teamText,
  type MonthMemberLike,
} from '@/lib/attendanceView';

export type ViewPrintMode = 'month' | 'person';

interface HostProps {
  /** 값이 있으면 그 모양으로 인쇄 창을 연다. 창이 닫히면 onDone */
  mode: ViewPrintMode | null;
  orgName?: string | null;
  month: string;
  today: string;
  /** 월별 표 인쇄 — 지금 화면에 보이는 사람들 */
  members: MonthMemberLike[];
  /** 사람별 인쇄 */
  person: MonthMemberLike | null;
  onDone: () => void;
}

const titleOf = (month: string) => `${month.slice(0, 4)}년 ${Number(month.slice(5, 7))}월`;

function MonthSheet({ orgName, month, today, members }: Pick<HostProps, 'orgName' | 'month' | 'today' | 'members'>) {
  const days = monthDayKeys(month);
  return (
    <section className="atv-sheet atv-month">
     <PrintFrame
       title="출퇴근 관리"
       orgName={orgName}
       info={[
         { label: '구분', value: '월별 전체 직원' },
         { label: '기간', value: titleOf(month) },
         { label: '대상 인원', value: `${members.length}명` },
         { label: '출력일', value: today },
       ]}
     >
      <p className="atv-legend">위: 첫 출근 · 아래: 마지막 퇴근 &nbsp;|&nbsp; <span className="atv-sw atv-miss" /> 퇴근 안 찍음(퇴근?) &nbsp; <span className="atv-sw atv-vac" /> 휴가 &nbsp; <span className="atv-sw atv-man" /> 직접 입력 &nbsp; ×2 하루 두 번</p>
      <table className="atv-table">
        <thead>
          <tr>
            <th className="atv-name">직원</th>
            <th className="atv-n">일수</th>
            <th className="atv-h">시간</th>
            {days.map((d) => {
              const wd = weekdayOf(d);
              return <th key={d} className={wd === '일' || wd === '토' ? 'atv-we' : undefined}>{Number(d.slice(8, 10))}<br />{wd}</th>;
            })}
          </tr>
        </thead>
        <tbody>
          {members.map((m) => {
            const s = memberSummary(m, today);
            return (
              <tr key={attendanceRowKey(m)}>
                <th className="atv-name">{m.name}<span>{m.admin ? '관리자' : m.position}</span></th>
                <td className="atv-n">{s.workedDays}</td>
                <td className="atv-h">{formatWorked(s.workedMinutes) || '-'}</td>
                {days.map((d) => {
                  const c = monthCell(m.days?.[d], d, today);
                  return (
                    <td key={d} className={c.kind === 'missing' ? 'atv-miss' : c.kind === 'vacation' ? 'atv-vac' : c.kind === 'manual' ? 'atv-man' : undefined}>
                      {c.kind === 'empty' ? '' : c.kind === 'vacation' ? c.top : <>{c.top}<br />{c.bottom}{c.multi > 1 ? <i> ×{c.multi}</i> : null}</>}
                    </td>
                  );
                })}
              </tr>
            );
          })}
        </tbody>
      </table>
     </PrintFrame>
    </section>
  );
}

function PersonSheet({ orgName, month, today, person }: { orgName?: string | null; month: string; today: string; person: MonthMemberLike }) {
  const s = memberSummary(person, today);
  const lines = personDayLines(person, month, today).slice().reverse();
  return (
    <section className="atv-sheet atv-person">
     <PrintFrame
       title="출퇴근 관리"
       orgName={orgName}
       info={[
         { label: '성명', value: person.name },
         { label: '직급', value: person.admin ? '관리자' : person.position },
         { label: '소속', value: teamText(person) },
         { label: '기간', value: titleOf(month) },
       ]}
     >
      <p className="atv-sum">
        일한 날 <b>{s.workedDays}일</b> &nbsp;·&nbsp; 근무 시간 <b>{formatWorked(s.workedMinutes) || '0분'}</b> &nbsp;·&nbsp; 퇴근 안 찍음 <b>{s.missingDays}일</b>
      </p>
      <table className="atv-table atv-plist">
        <thead>
          <tr><th>날짜</th><th>근무 구간</th><th>합계</th><th>비고</th></tr>
        </thead>
        <tbody>
          {lines.map((l) => (
            <tr key={l.date} className={l.cell.kind === 'missing' ? 'atv-miss' : l.cell.kind === 'vacation' ? 'atv-vac' : undefined}>
              <td>{l.dayLabel}</td>
              <td>{l.cell.kind === 'vacation' ? l.vacation : (l.rangesText || '-')}{l.cell.kind === 'missing' ? ' (퇴근 안 찍음)' : ''}</td>
              <td>{l.total || '-'}</td>
              <td>{[l.manual ? '직접 입력' : '', l.cell.kind !== 'vacation' && l.vacation ? l.vacation : '', l.note].filter(Boolean).join(' · ')}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <div className="atv-confirm">
        <p className="atv-confirm-text">위 근무 내용이 사실과 같음을 확인합니다.</p>
        <p className="atv-confirm-date">20　　년　　월　　일</p>
        <div className="atv-sign">
          <div className="atv-sign-box"><span>직원</span><i>(서명)</i></div>
          <div className="atv-sign-box"><span>확인자(시설장)</span><i>(서명)</i></div>
        </div>
      </div>
     </PrintFrame>
    </section>
  );
}

/** 종이에 찍히므로 화면 테마와 상관없이 흰 바탕·검은 글씨. 색 칸은 옅은 고정색(인쇄 색 보존) */
function printCss(mode: ViewPrintMode): string {
  const page = mode === 'month' ? 'A4 landscape' : 'A4 portrait';
  const widthMm = printContentWidthMm(mode === 'month' ? 297 : 210);
  return `
${PRINT_FRAME_CSS}
.atv-root { background: #fff; color: #000; }
.atv-root, .atv-root * { font-family: var(--font-figtree, Figtree), -apple-system, BlinkMacSystemFont, "Apple SD Gothic Neo", "Malgun Gothic", "Noto Sans KR", sans-serif; box-sizing: border-box; }
.atv-sheet { color: #000; background: #fff; }
.atv-legend { font-size: 8pt; color: #333; margin: 0 0 2mm; }
.atv-sum { font-size: 10pt; margin: 0 0 2mm; }
.atv-table { border-collapse: collapse; width: 100%; table-layout: fixed; }
.atv-table th, .atv-table td { border: 0.2mm solid #999; text-align: center; padding: 0.4mm 0.3mm; line-height: 1.15; overflow-wrap: anywhere; word-break: keep-all; }
.atv-table thead { display: table-header-group; }
.atv-table tr { break-inside: avoid; page-break-inside: avoid; }
.atv-table thead th { background: #eee; font-weight: 700; }
.atv-month .atv-table { font-size: 5.6pt; }
.atv-month .atv-name { width: 20mm; text-align: left; padding-left: 1mm; font-size: 7pt; }
.atv-month .atv-name span { display: block; font-weight: 400; font-size: 5.5pt; color: #444; }
.atv-month .atv-n { width: 7mm; font-weight: 700; }
.atv-month .atv-h { width: 17mm; }
.atv-month td { min-height: 8mm; height: 8mm; }
.atv-month td i { font-style: normal; color: #555; }
.atv-we { color: #b00020; }
.atv-person .atv-table { font-size: 8.5pt; }
.atv-person .atv-table td, .atv-person .atv-table th { padding: 0.6mm 1.5mm; text-align: left; }
.atv-plist th:nth-child(1), .atv-plist td:nth-child(1) { width: 24mm; font-weight: 700; }
.atv-plist th:nth-child(3), .atv-plist td:nth-child(3) { width: 26mm; }
.atv-plist th:nth-child(4), .atv-plist td:nth-child(4) { width: 52mm; }
.atv-confirm { margin-top: 5mm; break-inside: avoid; page-break-inside: avoid; }
.atv-confirm-text { margin: 0 0 2mm; font-size: 10pt; font-weight: 700; text-align: center; }
.atv-confirm-date { margin: 0 0 3mm; font-size: 10pt; text-align: right; }
.atv-sign { display: flex; justify-content: flex-end; gap: 6mm; }
.atv-sign-box { width: 48mm; height: 20mm; border: 0.3mm solid #000; padding: 1.5mm 2mm; display: flex; flex-direction: column; justify-content: space-between; font-size: 9pt; }
.atv-sign-box span { font-weight: 700; }
.atv-sign-box i { font-style: normal; align-self: flex-end; color: #666; font-size: 8pt; }
.atv-miss { background: #ffe0cc !important; }
.atv-vac { background: #e6f0ff !important; }
.atv-man { background: #fff3c4 !important; }
.atv-sw { display: inline-block; width: 3mm; height: 3mm; border: 0.2mm solid #888; vertical-align: -0.5mm; }
@page { size: ${page}; margin: ${PRINT_PAGE_MARGIN_MM}mm; }
@media print {
  body > *:not([data-atv-root]) { display: none !important; }
  html, body { background: #fff !important; height: auto !important; overflow: visible !important; margin: 0 !important; }
  .atv-root { -webkit-print-color-adjust: exact; print-color-adjust: exact; }
}
@media screen { [data-atv-root] { position: fixed; left: -99999px; top: 0; width: ${widthMm}mm; } }
`;
}

/** 월별 표(A4 가로)·사람별(A4 세로) 인쇄 — body 아래 포털로 그리고 인쇄 창을 연다. 화면의 다른 부분은 @media print에서 숨긴다 */
export function AttendanceViewPrintHost({ mode, onDone, ...rest }: HostProps) {
  const [host, setHost] = useState<HTMLElement | null>(null);

  useEffect(() => { setHost(document.body); }, []);

  // 부모가 인라인 함수를 넘겨도 효과가 다시 돌아 print가 두 번 불리지 않게 ref에 담는다
  const doneRef = useRef(onDone);
  doneRef.current = onDone;
  const ready = !!host && !!mode && (mode === 'month' || !!rest.person);

  useEffect(() => {
    if (!ready) return;
    const finish = () => doneRef.current();
    window.addEventListener('afterprint', finish);
    // afterprint가 안 오는 브라우저를 위한 대비 — 인쇄 화면이 끝나면 닫는다
    const mql = window.matchMedia?.('print');
    const onMql = (e: MediaQueryListEvent) => { if (!e.matches) finish(); };
    mql?.addEventListener?.('change', onMql);
    let cancelled = false;
    let frame2 = 0;
    const frame1 = window.requestAnimationFrame(() => {
      frame2 = window.requestAnimationFrame(() => {
        const fonts = document.fonts?.ready ?? Promise.resolve();
        void fonts.then(() => { if (!cancelled) window.print(); });
      });
    });
    return () => {
      cancelled = true;
      window.cancelAnimationFrame(frame1);
      window.cancelAnimationFrame(frame2);
      window.removeEventListener('afterprint', finish);
      mql?.removeEventListener?.('change', onMql);
    };
  }, [ready, mode]);

  if (!host || !mode) return null;
  return createPortal(
    <div className="atv-root" data-atv-root="" data-astryx-theme="neutral">
      <style>{printCss(mode)}</style>
      {mode === 'month'
        ? <MonthSheet orgName={rest.orgName} month={rest.month} today={rest.today} members={rest.members} />
        : rest.person && <PersonSheet orgName={rest.orgName} month={rest.month} today={rest.today} person={rest.person} />}
    </div>,
    host,
  );
}
