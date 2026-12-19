import { pageRule, scaleColumnWidths } from '@/lib/approvalDoc/docPrintRules';

/**
 * 문서형(.carev-doc.v1) 본문의 인쇄 준비 — 시안 QA 에서 시험한 규칙.
 * - 맨 윗줄이 전부 머리칸(th)인 표는 thead 로 올려 쪽이 넘어가도 머리줄이 다시 찍히게
 * - 열 폭 합이 쪽보다 넓으면 비율(%)로 바꿔 오른쪽이 잘리지 않게
 * - 용지 방향에 맞는 @page
 */
function prepareDocPrint(doc: Document) {
  const landscape = doc.querySelector('[data-orientation="landscape"]') !== null;
  const body = doc.querySelector('.carev-doc.v1');
  if (!body) {
    // 폼 양식·시행문 — v1 본문 손질은 없고 @page 만 방향대로 (넓이 맞춤은 스타일시트가 온 뒤 인쇄 직전에)
    return;
  }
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

/** @page 여백(좌우 15mm)을 뺀 A4 본문 폭(px @96dpi) — 세로 680, 가로 1009 */
const PRINT_CONTENT_PX = { portrait: 680, landscape: 1009 };
/** 이보다 더 줄이면 글자가 읽기 어렵다 */
const MIN_FIT_ZOOM = 0.5;

/**
 * 종이 본문 폭보다 넓은 내용(열 많은 표·고정 폭 표·넓은 그림)이 오른쪽에서 잘리지 않게, 인쇄할 때만 종이 폭에 맞춰 줄인다.
 * 화면 폭으로 한 번 그려 보고(iframe 폭 = 본문 폭 + 화면용 안쪽 여백) 가장 오른쪽 끝을 재서 zoom 을 건다.
 * 폭이 맞는 문서는 건드리지 않는다.
 */
function fitWideContent(doc: Document, iframe: HTMLIFrameElement, landscape: boolean) {
  const page = doc.querySelector<HTMLElement>('.carev-doc-page');
  if (!page) return;
  const target = landscape ? PRINT_CONTENT_PX.landscape : PRINT_CONTENT_PX.portrait;
  const cs = doc.defaultView?.getComputedStyle(page);
  const padL = parseFloat(cs?.paddingLeft ?? '0') || 0;
  const padR = parseFloat(cs?.paddingRight ?? '0') || 0;
  iframe.style.width = `${target + padL + padR}px`;
  page.style.width = 'auto';
  const left = page.getBoundingClientRect().left + padL;
  let right = left;
  page.querySelectorAll<HTMLElement>('*').forEach((el) => {
    const r = el.getBoundingClientRect();
    if (r.width > 0) right = Math.max(right, r.right);
  });
  const needed = right - left;
  iframe.style.width = '0';
  if (needed <= target + 1) return;
  const zoom = Math.max(MIN_FIT_ZOOM, target / needed);
  page.style.zoom = String(zoom);
  // 쪽 맨 아래에 붙이는 발신부 계산(min-height)도 줄어든 만큼 키운다
  page.style.minHeight = `${262 / zoom}mm`;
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
  void Promise.all([minimumWait, Promise.race([imagesReady, giveUp])]).then(() => {
    // 스타일·그림이 다 온 뒤에야 폭을 정확히 잴 수 있다
    try {
      fitWideContent(doc, iframe, doc.querySelector('[data-orientation="landscape"]') !== null);
    } catch {
      /* 맞춤이 실패해도 인쇄는 한다 */
    }
    print();
  });
}
