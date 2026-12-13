import { pageRule, scaleColumnWidths } from '@/lib/approvalDoc/docPrintRules';

/**
 * 문서형(.carev-doc.v1) 본문의 인쇄 준비 — 시안 QA 에서 시험한 규칙.
 * - 맨 윗줄이 전부 머리칸(th)인 표는 thead 로 올려 쪽이 넘어가도 머리줄이 다시 찍히게
 * - 열 폭 합이 쪽보다 넓으면 비율(%)로 바꿔 오른쪽이 잘리지 않게
 * - 용지 방향에 맞는 @page
 */
function prepareDocPrint(doc: Document) {
  const body = doc.querySelector('.carev-doc.v1');
  if (!body) return;
  const landscape = doc.querySelector('[data-orientation="landscape"]') !== null;
  body.querySelectorAll('table').forEach((table) => {
    // 맨 위에서 이어지는 머리칸(th)만 있는 줄들을 thead 로 — 병합(rowspan)이 그 줄 밖으로 나가면 건너뛴다
    if (!table.tHead) {
      const lead: HTMLTableRowElement[] = [];
      for (const r of Array.from(table.rows)) {
        const cells = Array.from(r.cells);
        if (cells.length && cells.every((c) => c.tagName === 'TH')) lead.push(r);
        else break;
      }
      const spills = lead.some((r, i) => Array.from(r.cells).some((c) => (c as HTMLTableCellElement).rowSpan > lead.length - i));
      if (lead.length && !spills) {
        const head = doc.createElement('thead');
        lead.forEach((r) => head.appendChild(r));
        const anchor = table.tBodies[0] ?? null;
        if (anchor) table.insertBefore(head, anchor);
        else table.appendChild(head);
      }
    }
    const cols = Array.from(table.querySelectorAll(':scope > colgroup > col, :scope > col')) as HTMLTableColElement[];
    const rawW = (c: HTMLTableColElement) => c.style.width || c.getAttribute('width') || '';
    if (cols.length && !cols.some((c) => rawW(c).includes('%'))) {
      const widths = cols.map((c) => parseInt(rawW(c) || '0', 10) || 0);
      const scaled = scaleColumnWidths(widths);
      if (scaled) {
        scaled.forEach((w, i) => { cols[i].style.width = w; });
        (table as HTMLElement).style.tableLayout = 'fixed';
        (table as HTMLElement).style.minWidth = '0';
        cols.forEach((c) => { c.style.minWidth = ''; });
        (table as HTMLElement).style.width = '100%';
      }
    }
  });
  const style = doc.createElement('style');
  style.textContent = pageRule(landscape ? 'landscape' : 'portrait');
  doc.head.appendChild(style);
}

/** 복제한 문서에 스타일시트가 붙기를 기다리는 시간 */
const STYLE_WAIT_MS = 350;
/** 그림(직인·서명)을 기다리는 한도 — 끝내 안 오면 그림 없이 찍는다 */
const IMAGE_WAIT_LIMIT_MS = 4000;

/**
 * 공문 한 장을 숨은 iframe에 복제해 인쇄한다 (모달/오버레이 환경에서도 안전).
 *
 * 결재 문서(OfficialDocument)와 빈 서식(BlankFormDocument)이 같이 쓴다 —
 * 같은 carev-doc-* 스타일시트를 그대로 들고 가야 두 인쇄물이 같은 모양으로 나온다.
 */
export function printDocumentElement(element: HTMLElement, title = '전자결재 인쇄') {
  const iframe = document.createElement('iframe');
  iframe.setAttribute('aria-hidden', 'true');
  iframe.style.position = 'fixed';
  iframe.style.right = '0';
  iframe.style.bottom = '0';
  iframe.style.width = '0';
  iframe.style.height = '0';
  iframe.style.border = '0';
  document.body.appendChild(iframe);

  const doc = iframe.contentDocument;
  if (!doc) {
    document.body.removeChild(iframe);
    window.print();
    return;
  }

  const headHtml = Array.from(
    document.querySelectorAll('link[rel="stylesheet"], style'),
  )
    .map((node) => node.outerHTML)
    .join('');

  const safeTitle = title.replace(/[<>&"]/g, '');
  doc.open();
  doc.write(
    `<!doctype html><html><head><meta charset="utf-8"><title>${safeTitle}</title>${headHtml}</head>` +
    `<body style="background:#fff">${element.outerHTML}</body></html>`,
  );
  doc.close();
  prepareDocPrint(doc);

  // 스타일시트 로드 대기 후 인쇄
  const print = () => {
    try {
      iframe.contentWindow?.focus();
      iframe.contentWindow?.print();
    } finally {
      window.setTimeout(() => {
        if (iframe.parentNode) iframe.parentNode.removeChild(iframe);
      }, 1000);
    }
  };

  // 직인·서명 그림이 아직 안 왔으면 종이에 빈자리로 찍힌다 — 다 올 때까지(길어도 4초) 기다린다
  const pending = Array.from(doc.images).filter((image) => !image.complete);
  const minimumWait = new Promise<void>((resolve) => window.setTimeout(resolve, STYLE_WAIT_MS));
  const imagesReady = Promise.all(
    pending.map(
      (image) =>
        new Promise<void>((resolve) => {
          image.addEventListener('load', () => resolve(), { once: true });
          image.addEventListener('error', () => resolve(), { once: true });
        }),
    ),
  );
  const giveUp = new Promise<void>((resolve) => window.setTimeout(resolve, IMAGE_WAIT_LIMIT_MS));
  void Promise.all([minimumWait, Promise.race([imagesReady, giveUp])]).then(print);
}
