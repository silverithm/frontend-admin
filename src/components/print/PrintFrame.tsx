import type { ReactNode } from 'react';

import { infoRows, infoValue, type PrintInfoCell } from '@/lib/printFrame';

interface Props {
  /** 둥근 상자 안 제목 — 예: '출퇴근 관리' */
  title: string;
  orgName?: string | null;
  /** 기본정보 표 칸(2칸씩 한 줄). 비우면 표를 그리지 않는다 */
  info?: PrintInfoCell[];
  children: ReactNode;
}

/**
 * 인쇄 기본 틀 — 둥근 제목 상자(가운데) → 기관명(오른쪽) → 기본정보 표 → 본문.
 * 스타일은 PRINT_FRAME_CSS 를 인쇄 쪽 <style> 에 같이 넣어 쓴다. 흑백 인쇄용(가는 선, 옅은 회색 라벨 칸).
 */
export function PrintFrame({ title, orgName, info, children }: Props) {
  const rows = info && info.length ? infoRows(info) : [];
  return (
    <div className="pf-frame">
      <h1 className="pf-title"><span>{title}</span></h1>
      {orgName ? <p className="pf-org">기관명 : {orgName}</p> : null}
      {rows.length > 0 && (
        <table className="pf-info">
          <colgroup><col className="pf-l" /><col /><col className="pf-l" /><col /></colgroup>
          <tbody>
            {rows.map(([a, b], i) => (
              <tr key={i}>
                <th>{a.label}</th>
                <td colSpan={b ? 1 : 3}>{infoValue(a.value)}</td>
                {b && <><th>{b.label}</th><td>{infoValue(b.value)}</td></>}
              </tr>
            ))}
          </tbody>
        </table>
      )}
      {children}
    </div>
  );
}

/** 틀 스타일 — 종이에 찍히므로 테마 변수 없이 흰 바탕·검은 글씨 고정. Pretendard 가 없으면 시스템 한글 고딕 */
export const PRINT_FRAME_CSS = `
.pf-frame, .pf-frame * { font-family: "Pretendard Variable", Pretendard, var(--font-figtree, Figtree), -apple-system, BlinkMacSystemFont, "Apple SD Gothic Neo", "Malgun Gothic", "Noto Sans KR", sans-serif; box-sizing: border-box; }
.pf-title { margin: 0 auto 3mm; width: 70mm; max-width: 100%; border: 0.35mm solid #000; border-radius: 3mm; padding: 2.2mm 4mm; text-align: center; font-size: 15pt; font-weight: 700; letter-spacing: 0.02em; color: #000; }
.pf-org { margin: 0 0 2mm; text-align: right; font-size: 9pt; color: #222; }
.pf-info { width: 100%; border-collapse: collapse; table-layout: fixed; margin: 0 0 4mm; font-size: 9pt; }
.pf-info col.pf-l { width: 24mm; }
.pf-info th, .pf-info td { border: 0.25mm solid #444; padding: 1.4mm 2mm; text-align: left; line-height: 1.3; overflow-wrap: anywhere; }
.pf-info th { background: #efefef; font-weight: 700; text-align: center; color: #000; }
`;
