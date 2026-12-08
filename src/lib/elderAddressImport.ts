/**
 * 엑셀로 어르신 댁 주소 넣기 (2026-12-08) — 파일 읽기·열 찾기·결과 문구.
 *
 * 숲속 어르신 82분 모두 주소가 비어 '주소로 한꺼번에 찾기'가 아무것도 못 찾았다.
 * 이름·주소 두 열만 있으면 되고, 케어포 수급자 목록처럼 다른 열이 섞인 파일도
 * 머리줄 이름으로 열을 찾아 그대로 받는다.
 *
 * 해석 규칙(findImportColumns·readImportRows·parseCsv)은 문자열 격자만 다뤄 node:test로 검증하고,
 * exceljs는 파일을 격자로 옮기는 일만 한다(번들이 커서 부를 때 불러온다).
 */

/** 한 번에 올릴 수 있는 최대 줄 — 서버(IMPORT_MAX_ROWS)와 같아야 한다 */
export const MAX_IMPORT_ROWS = 500;

export interface ImportRow {
  /** 엑셀 줄 번호(1부터) — 파일에서 바로 찾을 수 있게 그대로 보여 준다 */
  row: number;
  name: string;
  address: string;
}

export interface ImportColumns {
  headerRow: number;
  nameCol: number;
  addressCol: number;
}

const normalizeHeader = (raw: string) =>
  (raw || '').replace(/\s|\(.*?\)|（.*?）|\*|:|：/g, '');

/** 이 말이 들어간 열은 어르신 이름·주소가 아니다(보호자 이름, 기관 주소 등) */
const NOT_ELDER = /보호자|가족|담당|요양보호사|직원|기관|센터|병원|이메일|메일|번호|코드|등급|생년|주민/;

/** 이름 열 점수 — 높을수록 먼저. 0이면 이름 열이 아니다 */
function nameScore(header: string): number {
  const h = normalizeHeader(header);
  if (!h || NOT_ELDER.test(h)) return 0;
  if (['어르신이름', '수급자명', '수급자성명', '어르신성명'].includes(h)) return 4;
  if (['이름', '성명', '수급자', '어르신'].includes(h)) return 3;
  if (/어르신|수급자/.test(h) && /이름|성명|명$/.test(h)) return 2;
  if (/어르신|수급자|성명|이름/.test(h)) return 1;
  return 0;
}

/** 주소 열 점수 — 도로명 > 그냥 주소 > 지번 */
function addressScore(header: string): number {
  const h = normalizeHeader(header);
  if (!h || !h.includes('주소') || NOT_ELDER.test(h)) return 0;
  if (h.includes('도로명')) return 3;
  if (h.includes('지번') || h.includes('우편')) return 1;
  return 2;
}

function bestColumn(row: readonly string[], score: (h: string) => number, skip = -1): number {
  let best = -1;
  let bestScore = 0;
  row.forEach((cell, c) => {
    if (c === skip) return;
    const s = score(cell);
    if (s > bestScore) {
      best = c;
      bestScore = s;
    }
  });
  return best;
}

/** 위 10줄 안에서 이름·주소 열이 함께 있는 머리줄을 찾는다. 못 찾으면 null */
export function findImportColumns(grid: readonly (readonly string[])[]): ImportColumns | null {
  const limit = Math.min(grid.length, 10);
  for (let r = 0; r < limit; r += 1) {
    const row = grid[r] || [];
    const nameCol = bestColumn(row, nameScore);
    if (nameCol === -1) continue;
    const addressCol = bestColumn(row, addressScore, nameCol);
    if (addressCol === -1) continue;
    return { headerRow: r, nameCol, addressCol };
  }
  return null;
}

export type ReadImportResult =
  | { ok: true; rows: ImportRow[]; columns: ImportColumns }
  | { ok: false; error: string };

/** 격자 → 올릴 줄. 이름·주소가 둘 다 빈 줄은 건너뛴다 */
export function readImportRows(grid: readonly (readonly string[])[]): ReadImportResult {
  const columns = findImportColumns(grid);
  if (!columns) {
    return { ok: false, error: '이름·주소 열을 찾지 못했어요. 첫 줄에 ‘어르신 이름’과 ‘주소’를 적어 주세요.' };
  }
  const rows: ImportRow[] = [];
  for (let r = columns.headerRow + 1; r < grid.length; r += 1) {
    const line = grid[r] || [];
    const name = (line[columns.nameCol] ?? '').trim();
    const address = (line[columns.addressCol] ?? '').replace(/\s+/g, ' ').trim();
    if (!name && !address) continue;
    rows.push({ row: r + 1, name, address });
  }
  if (rows.length === 0) {
    return { ok: false, error: '올릴 줄이 없어요. 머리줄 아래에 어르신 이름과 주소를 적어 주세요.' };
  }
  if (rows.length > MAX_IMPORT_ROWS) {
    return { ok: false, error: `한 번에 ${MAX_IMPORT_ROWS}줄까지 올려 주세요. 지금 ${rows.length}줄이에요.` };
  }
  return { ok: true, rows, columns };
}

/** CSV 한 덩어리 → 격자. 따옴표 안의 쉼표·줄바꿈·"" 를 처리한다 */
export function parseCsv(text: string): string[][] {
  const out: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let quoted = false;
  const src = text.replace(/^﻿/, '');
  for (let i = 0; i < src.length; i += 1) {
    const ch = src[i];
    if (quoted) {
      if (ch === '"') {
        if (src[i + 1] === '"') {
          cell += '"';
          i += 1;
        } else {
          quoted = false;
        }
      } else {
        cell += ch;
      }
      continue;
    }
    if (ch === '"') {
      quoted = true;
    } else if (ch === ',') {
      row.push(cell.trim());
      cell = '';
    } else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && src[i + 1] === '\n') i += 1;
      row.push(cell.trim());
      out.push(row);
      row = [];
      cell = '';
    } else {
      cell += ch;
    }
  }
  if (cell !== '' || row.length > 0) {
    row.push(cell.trim());
    out.push(row);
  }
  return out;
}

/** CSV 바이트 → 글자. UTF-8이 아니면 한글 엑셀이 저장하는 EUC-KR(CP949)로 읽는다 */
export function decodeCsv(bytes: ArrayBuffer | Uint8Array): string {
  const data = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(data);
  } catch {
    return new TextDecoder('euc-kr').decode(data);
  }
}

export type FileKind = 'xlsx' | 'csv' | 'xls' | 'other';

export function fileKind(name: string): FileKind {
  if (/\.xlsx$/i.test(name)) return 'xlsx';
  if (/\.csv$/i.test(name)) return 'csv';
  if (/\.xls$/i.test(name)) return 'xls';
  return 'other';
}

/** 셀 값을 글자로 — 수식 결과·서식 글자·하이퍼링크·숫자 모두 */
function cellText(cell: { text?: unknown; value?: unknown }): string {
  try {
    const text = cell.text;
    if (typeof text === 'string') return text.trim();
    if (text != null) return String(text).trim();
  } catch {
    // 특수 셀에서 text 게터가 던지면 value로
  }
  const value = cell.value;
  if (value == null) return '';
  if (typeof value === 'object') {
    const v = value as { text?: unknown; result?: unknown; richText?: { text?: unknown }[] };
    if (typeof v.text === 'string') return v.text.trim();
    if (Array.isArray(v.richText)) return v.richText.map((r) => String(r.text ?? '')).join('').trim();
    if (v.result != null) return String(v.result).trim();
    return '';
  }
  return String(value).trim();
}

const GUIDE_SHEET = '작성 방법';

/** 올린 파일(.xlsx·.csv)을 격자로. 읽을 수 없으면 사람이 읽을 문구로 던진다 */
export async function readImportFile(file: File): Promise<string[][]> {
  const kind = fileKind(file.name);
  if (kind === 'xls') {
    throw new Error('옛 엑셀(.xls) 파일은 열 수 없어요. 엑셀에서 ‘다른 이름으로 저장’ → .xlsx로 바꿔 올려 주세요.');
  }
  if (kind === 'other') {
    throw new Error('엑셀(.xlsx)이나 CSV 파일만 올릴 수 있어요.');
  }
  if (kind === 'csv') {
    return parseCsv(decodeCsv(await file.arrayBuffer()));
  }
  const ExcelJS = (await import('exceljs')).default;
  const workbook = new ExcelJS.Workbook();
  try {
    await workbook.xlsx.load(await file.arrayBuffer());
  } catch {
    throw new Error('엑셀 파일을 읽지 못했어요. .xlsx 파일인지 확인해 주세요.');
  }
  const sheets = workbook.worksheets.filter((ws) => ws.name !== GUIDE_SHEET);
  let first: string[][] | null = null;
  // 이름·주소 열이 있는 첫 시트 — 없으면 첫 시트(열을 못 찾았다는 안내가 나간다)
  for (const sheet of sheets.length > 0 ? sheets : workbook.worksheets) {
    const grid: string[][] = [];
    const cols = Math.max(sheet.columnCount, 2);
    for (let r = 1; r <= sheet.rowCount; r += 1) {
      const row = sheet.getRow(r);
      const cells: string[] = [];
      for (let c = 1; c <= cols; c += 1) cells.push(cellText(row.getCell(c)));
      grid.push(cells);
    }
    if (findImportColumns(grid)) return grid;
    first = first ?? grid;
  }
  if (first) return first;
  throw new Error('엑셀 파일에 시트가 없어요.');
}

/** 양식(.xlsx) — 위치가 없는 어르신 이름을 미리 채워 둔다. 주소만 적으면 된다 */
export async function downloadImportTemplate(names: readonly string[]): Promise<void> {
  const ExcelJS = (await import('exceljs')).default;
  const workbook = new ExcelJS.Workbook();
  const sheet = workbook.addWorksheet('어르신 주소');
  sheet.columns = [
    { header: '어르신 이름', width: 14 },
    { header: '주소', width: 48 },
  ];
  const head = sheet.getRow(1);
  head.font = { bold: true };
  head.height = 22;
  for (let c = 1; c <= 2; c += 1) {
    head.getCell(c).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF1F1F1' } };
  }
  const total = Math.max(names.length, 1) + 50;
  // 글자 서식 — 번지가 날짜로 바뀌는 사고를 막는다
  for (let r = 2; r <= total + 1; r += 1) {
    sheet.getCell(r, 1).numFmt = '@';
    sheet.getCell(r, 2).numFmt = '@';
  }
  names.forEach((name, i) => {
    sheet.getCell(i + 2, 1).value = name;
  });

  const guide = workbook.addWorksheet(GUIDE_SHEET);
  guide.columns = [{ width: 90 }];
  [
    '어르신 댁 주소 넣기',
    '',
    "1. '어르신 주소' 시트의 주소 칸에 도로명 주소를 적어 주세요. 예: 경남 진주시 진주대로 1000",
    '2. 이름은 케어브이에 등록된 이름과 같아야 해요. 위치가 아직 없는 어르신 이름을 미리 넣어 두었어요.',
    '3. 아파트는 동·호수 없이 건물 주소까지만 적어도 돼요.',
    '4. 케어포 등에서 내려받은 수급자 목록도 첫 줄에 이름·주소 열이 있으면 그대로 올릴 수 있어요.',
    `5. 한 번에 ${MAX_IMPORT_ROWS}줄까지 올릴 수 있어요.`,
  ].forEach((line, i) => {
    guide.getCell(i + 1, 1).value = line;
  });
  guide.getRow(1).font = { bold: true, size: 13 };

  const buffer = await workbook.xlsx.writeBuffer();
  const blob = new Blob([buffer], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = '어르신-댁-주소-양식.xlsx';
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

// ───────────── 서버 결과 → 화면 문구 ─────────────

export type ImportResultCode =
  | 'OK' | 'NO_ELDER' | 'DUPLICATE_NAME' | 'NO_ADDRESS' | 'NOT_FOUND' | 'ALREADY' | 'DUPLICATE_ROW' | 'AT_CENTER';

export type ImportBadgeVariant = 'green' | 'teal' | 'neutral' | 'red' | 'yellow';

export interface ImportResultView {
  badge: string;
  variant: ImportBadgeVariant;
  message: string;
}

/** 줄마다 배지·설명. saved는 저장한 뒤 화면 */
export function importResultView(r: {
  result: string;
  replaced?: boolean;
  saved?: boolean;
  label?: string | null;
  sameName?: number;
}): ImportResultView {
  switch (r.result as ImportResultCode) {
    case 'OK':
      if (r.saved) return { badge: '저장함', variant: 'green', message: r.label ?? '' };
      return {
        badge: r.replaced ? '위치 바꿈' : '저장 가능',
        variant: 'teal',
        message: r.label ? `${r.label}${r.replaced ? ' · 있던 위치를 바꿔요' : ''}` : '',
      };
    case 'ALREADY':
      return { badge: '건너뜀', variant: 'neutral', message: '이미 위치가 있어요. 바꾸려면 ‘있던 위치도 바꾸기’를 켜 주세요' };
    case 'DUPLICATE_ROW':
      return { badge: '건너뜀', variant: 'neutral', message: '위 줄과 같은 어르신이에요' };
    case 'NO_ELDER':
      return { badge: '확인 필요', variant: 'red', message: '이 이름의 어르신이 없어요. 등록된 이름과 같은지 봐 주세요' };
    case 'DUPLICATE_NAME':
      return {
        badge: '확인 필요',
        variant: 'yellow',
        message: `같은 이름이 ${r.sameName && r.sameName > 1 ? `${r.sameName}분` : '여러 분'}이라 저장하지 않아요. 목록에서 골라 주소로 찾아 주세요`,
      };
    case 'NO_ADDRESS':
      return { badge: '확인 필요', variant: 'red', message: '주소 칸이 비어 있어요' };
    case 'NOT_FOUND':
      return { badge: '확인 필요', variant: 'red', message: '이 주소로 위치를 찾지 못했어요. 도로명 주소로 적어 주세요' };
    case 'AT_CENTER':
      return { badge: '확인 필요', variant: 'yellow', message: '센터 주소예요. 센터 자리는 어르신 댁으로 저장하지 않아요' };
    default:
      return { badge: '확인 필요', variant: 'red', message: '처리하지 못했어요' };
  }
}

/** 미리보기 위 한 줄 — "저장할 수 있는 분 76 · 건너뜀 2 · 확인 필요 4" */
export function importSummaryText(r: { ok: number; skipped: number; failed: number }): string {
  const parts = [`저장할 수 있는 분 ${r.ok}`];
  if (r.skipped > 0) parts.push(`건너뜀 ${r.skipped}`);
  if (r.failed > 0) parts.push(`확인 필요 ${r.failed}`);
  return parts.join(' · ');
}

/** 저장 뒤 알림 */
export function importSavedText(r: { saved: number; failed: number; skipped: number }): string {
  if (r.saved === 0) return '저장한 위치가 없어요';
  const parts = [`어르신 ${r.saved}분의 댁 위치를 저장했어요`];
  if (r.failed > 0) parts.push(`${r.failed}줄은 확인이 필요해요`);
  return parts.join(' · ');
}

// ───────────── 나눠 보내기 ─────────────

/** 한 요청에 보내는 줄 — 줄마다 카카오를 부르니 서버 응답이 1분을 넘지 않게 나눈다 */
export const IMPORT_CHUNK = 50;

export function chunkRows<T>(rows: readonly T[], size = IMPORT_CHUNK): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < rows.length; i += size) out.push(rows.slice(i, i + size));
  return out;
}

export interface ImportResultRowLike {
  row: number;
  result: string;
  elderlyId?: number | null;
  saved: boolean;
}

export interface ImportTotals<R> {
  ok: number;
  skipped: number;
  failed: number;
  saved: number;
  rows: R[];
}

/**
 * 나눠 받은 결과를 줄 번호 차례로 합친다. 서버는 요청 안에서만 겹친 어르신을 잡으니,
 * 앞 묶음에 이미 나온 어르신이 뒤 묶음에 또 나오면 여기서 '위 줄과 같은 어르신'으로 바꾼다.
 * 합계는 줄에서 다시 센다.
 */
export function mergeImportResults<R extends ImportResultRowLike>(parts: readonly { rows: readonly R[] }[]): ImportTotals<R> {
  const all = parts.flatMap((p) => p.rows).slice().sort((a, b) => a.row - b.row);
  const seen = new Set<number>();
  const rows = all.map((r) => {
    if (r.elderlyId == null) return r;
    if (seen.has(r.elderlyId) && r.result !== 'DUPLICATE_ROW') {
      return { ...r, result: 'DUPLICATE_ROW', saved: false };
    }
    seen.add(r.elderlyId);
    return r;
  });
  return { ...countImport(rows), rows };
}

export function countImport(rows: readonly ImportResultRowLike[]): Omit<ImportTotals<never>, 'rows'> {
  let ok = 0;
  let skipped = 0;
  let failed = 0;
  let saved = 0;
  for (const r of rows) {
    if (r.result === 'OK') ok += 1;
    else if (r.result === 'ALREADY' || r.result === 'DUPLICATE_ROW') skipped += 1;
    else failed += 1;
    if (r.saved) saved += 1;
  }
  return { ok, skipped, failed, saved };
}

/** 저장 뒤 — 저장 응답으로 받은 줄(같은 줄 번호)을 미리보기 줄 자리에 넣는다 */
export function applySaved<R extends ImportResultRowLike>(preview: readonly R[], saved: readonly R[]): ImportTotals<R> {
  const byRow = new Map(saved.map((r) => [r.row, r]));
  const rows = preview.map((r) => byRow.get(r.row) ?? r);
  return { ...countImport(rows), rows };
}
