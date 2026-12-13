/**
 * 출퇴근 월별 엑셀(2026-12-13) — 시트 3개: 월별 표 · 하루 기록 · 사람별 합계.
 * 행 만들기는 attendanceView.ts(순수, 시험 있음), 여기는 exceljs로 쓰고 내려받는 일만 한다.
 */
import {
  buildDayRecordRows, buildMonthMatrix, buildPersonTotalRows, DAY_RECORD_HEADER, PERSON_TOTAL_HEADER,
  type CellKind, type MonthMemberLike,
} from './attendanceView.ts';

/** 칸 채움색 — 휴가 파랑 · 퇴근 안 찍음 주황 · 직접 입력 노랑 (종이·엑셀이라 화면 토큰 대신 옅은 고정색) */
const FILL: Partial<Record<CellKind, string>> = {
  vacation: 'FFE6F0FF',
  missing: 'FFFFE0CC',
  manual: 'FFFFF3C4',
};
const HEAD_FILL = 'FFE9F3F2';
const THIN = { style: 'thin' as const, color: { argb: 'FFD4D4D4' } };
const BORDER = { top: THIN, left: THIN, bottom: THIN, right: THIN };

/** exceljs 모듈에서 쓰는 것만 — 브라우저는 동적 import, 시험은 정적 import로 넘긴다 */
interface ExcelLib { Workbook: new () => import('exceljs').Workbook }

/** 워크북 만들기 — 노드(시험)·브라우저 모두 같은 코드 */
export function buildAttendanceWorkbook(ExcelJS: ExcelLib, month: string, members: readonly MonthMemberLike[], today: string) {
  const wb = new ExcelJS.Workbook();

  // 1) 월별 표
  const matrix = buildMonthMatrix(month, members, today);
  const s1 = wb.addWorksheet('월별 표', { views: [{ state: 'frozen', xSplit: 1, ySplit: 1 }] });
  s1.addRow(matrix.header);
  matrix.rows.forEach((r) => s1.addRow(r.cells));
  s1.columns.forEach((col, i) => {
    col.width = i === 0 ? 12 : i === 1 || i === 2 ? 11 : i < matrix.fixedCols ? 11 : 7.5;
  });
  s1.eachRow((row, rowNumber) => {
    row.eachCell({ includeEmpty: true }, (cell, colNumber) => {
      cell.border = BORDER;
      const isDayCol = colNumber > matrix.fixedCols;
      cell.alignment = { vertical: 'middle', horizontal: isDayCol || colNumber > 3 ? 'center' : 'left', wrapText: true };
      if (rowNumber === 1) {
        cell.font = { bold: true };
        cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: HEAD_FILL } };
      } else if (isDayCol) {
        const kind = matrix.rows[rowNumber - 2].kinds[colNumber - matrix.fixedCols - 1];
        const argb = FILL[kind];
        if (argb) cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb } };
      }
    });
    if (rowNumber > 1) row.height = 30;
  });
  // 근무(분)는 숫자로
  matrix.rows.forEach((r, i) => {
    const c = s1.getCell(i + 2, 6);
    c.value = Number(r.cells[5]);
    s1.getCell(i + 2, 4).value = Number(r.cells[3]);
  });

  // 2) 하루 기록
  const s2 = wb.addWorksheet('하루 기록', { views: [{ state: 'frozen', ySplit: 1 }] });
  s2.addRow([...DAY_RECORD_HEADER]);
  const dayRows = buildDayRecordRows(month, members, today);
  dayRows.forEach((r) => {
    const row = s2.addRow(r);
    if (r[9] !== '') row.getCell(10).value = Number(r[9]);
    if (r[4] !== '') row.getCell(5).value = Number(r[4]);
  });
  [11, 9, 9, 9, 6, 8, 16, 8, 16, 9, 18, 28].forEach((w, i) => { s2.getColumn(i + 1).width = w; });
  s2.getRow(1).font = { bold: true };
  s2.getRow(1).eachCell((c) => { c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: HEAD_FILL } }; });

  // 3) 사람별 합계
  const s3 = wb.addWorksheet('사람별 합계', { views: [{ state: 'frozen', ySplit: 1 }] });
  s3.addRow([...PERSON_TOTAL_HEADER]);
  buildPersonTotalRows(members, today).forEach((r) => {
    const row = s3.addRow(r);
    [4, 5, 7, 8, 9].forEach((c) => { row.getCell(c).value = Number(r[c - 1]); });
  });
  [12, 11, 11, 9, 10, 13, 15, 9, 12].forEach((w, i) => { s3.getColumn(i + 1).width = w; });
  s3.getRow(1).font = { bold: true };
  s3.getRow(1).eachCell((c) => { c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: HEAD_FILL } }; });

  return wb;
}

/** 브라우저에서 .xlsx로 내려받는다 */
export async function downloadAttendanceExcel(month: string, members: readonly MonthMemberLike[], today: string, fileName: string): Promise<void> {
  const ExcelJS = (await import('exceljs')).default;
  const wb = buildAttendanceWorkbook(ExcelJS, month, members, today);
  const buffer = await wb.xlsx.writeBuffer();
  const blob = new Blob([buffer], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  // 사파리·파이어폭스는 내려받기를 비동기로 시작한다 — 바로 해제하면 실패할 수 있어 늦춘다
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
