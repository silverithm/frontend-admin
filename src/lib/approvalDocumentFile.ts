/**
 * 결재 상세의 "채팅방에 공지 등록" 흐름에서, 공문 자체를 파일로 만들어 채팅에 올리기 위한 유틸.
 *
 * 기안 유형에 따라 소스가 다르다:
 * - 첨부파일이 있는 기안(파일형·혼합형) → 그 첨부를 그대로 재사용한다.
 * - 첨부가 없는 온라인 폼형 → 결재 상세에 이미 렌더된 공문 DOM(.carev-doc-page)을 PDF로 만든다.
 */

import { format } from 'date-fns';
import { jsPDF } from 'jspdf';
import * as htmlToImage from 'html-to-image';
import { ApprovalRequest } from '@/types/approval';
import { MAX_CHAT_FILE_SIZE } from '@/lib/chatAttachments';
import { planSlices, type Band, type TableGeom } from '@/lib/approvalDoc/docPdfSlices';

const OFFICIAL_DOC_SELECTOR = '.carev-doc-page';

/**
 * 캡처 전에 공문 안의 S3 이미지(결재란 서명)를 data URL로 바꿔둔다.
 *
 * 서명은 `https://<bucket>.s3.../carev/signatures/….png` 절대 URL로 내려오는데, 이 버킷에는
 * CORS 응답 헤더가 없다. <img>로 그리는 화면에는 문제가 없지만 html-to-image는 이미지를
 * fetch해서 인라인하므로 cross-origin fetch가 막히고, 실패하면 예외 대신 경고만 남기고
 * 빈 이미지로 넘어간다 — 그래서 PDF에서만 서명 칸이 비어 나왔다.
 *
 * 같은 파일을 동일 오리진 프록시(/api/v1/files/download)로 받으면 CORS가 끼지 않는다.
 * 되돌리는 함수를 돌려주고, 캡처가 끝나면 화면을 원래 src로 반드시 복구한다.
 */
async function inlineCrossOriginImages(root: HTMLElement): Promise<() => void> {
  const images = Array.from(root.querySelectorAll('img'))
    .filter((img) => /^https?:\/\//.test(img.src));
  if (images.length === 0) return () => {};

  const token = typeof window !== 'undefined' ? localStorage.getItem('authToken') : null;
  const restores: Array<() => void> = [];

  await Promise.all(images.map(async (img) => {
    const originalSrc = img.src;
    try {
      const path = extractRelativePath(originalSrc);
      // 우리 버킷 경로로 환원되지 않는 이미지는 프록시로 받을 수 없다 — 원본 그대로 둔다
      if (path === originalSrc) return;

      const response = await fetch(
        `/api/v1/files/download?path=${encodeURIComponent(path)}`,
        { headers: token ? { Authorization: `Bearer ${token}` } : {} },
      );
      if (!response.ok) return;

      const blob = await response.blob();
      const dataUrl = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onerror = () => reject(new Error('이미지를 읽지 못했습니다'));
        reader.onload = () => resolve(String(reader.result));
        reader.readAsDataURL(blob);
      });

      img.src = dataUrl;
      restores.push(() => { img.src = originalSrc; });
      // 새 src가 실제로 그려진 뒤에 캡처해야 PDF에 들어간다
      await img.decode().catch(() => {});
    } catch (error) {
      // 한 장 실패했다고 공문 전체를 포기하지 않는다 (그 칸만 비어 나온다)
      console.warn('공문 이미지 인라인 실패:', originalSrc, error);
    }
  }));

  return () => { for (const restore of restores) restore(); };
}

function sanitizeFileNamePart(value: string): string {
  const cleaned = value.replace(/[\\/:*?"<>|]/g, '').trim();
  return cleaned.slice(0, 80) || '문서';
}

function formatFileDate(value?: string): string {
  const d = value ? new Date(value) : new Date();
  return format(Number.isNaN(d.getTime()) ? new Date() : d, 'yyyy-MM-dd');
}

function buildDocumentFileName(approval: ApprovalRequest, extension: string): string {
  return `공문_${sanitizeFileNamePart(approval.title)}_${formatFileDate(approval.processedAt)}.${extension}`;
}

/** 결재 상세 화면에 렌더된 공문 DOM을 캡처해 A4 PDF로 만든다 (여러 페이지면 분할) */
export async function generateOfficialDocumentPdf(approval: ApprovalRequest, target?: HTMLElement | null): Promise<File> {
  // 일괄 PDF처럼 화면 밖에 그린 문서를 만들 때는 그 요소를 직접 넘긴다
  const element = target ?? document.querySelector<HTMLElement>(OFFICIAL_DOC_SELECTOR);
  if (!element) {
    throw new Error('공문 화면을 찾을 수 없습니다. 결재 상세를 연 상태에서 다시 시도해주세요');
  }

  // 인쇄 버튼 등 화면 전용 요소는 문서에 포함하지 않는다 (carev-doc-noprint)
  // PNG는 A4 한 장에 수 MB가 나와 업로드 프록시(Vercel)의 요청 본문 한도(4.5MB)에
  // 걸린다 — 흰 배경 문서는 JPEG 고품질이면 수백 KB로 충분하다.
  // 문서형 결재(표가 든 본문)는 줄이 쪽 사이에서 반으로 갈리지 않게 줄 경계에서 자른다
  if (element.querySelector('.carev-doc.v1')) {
    return generateDocTypePdf(approval, element);
  }

  const restoreImages = await inlineCrossOriginImages(element);
  let dataUrl: string;
  try {
    dataUrl = await htmlToImage.toJpeg(element, {
      backgroundColor: '#ffffff',
      pixelRatio: 2,
      quality: 0.92,
      width: element.scrollWidth,
      height: element.scrollHeight,
      filter: (node) => !(node instanceof HTMLElement && node.classList.contains('carev-doc-noprint')),
    });
  } finally {
    restoreImages();
  }

  const pdf = new jsPDF('p', 'mm', 'a4');
  const pageWidth = pdf.internal.pageSize.getWidth();
  const pageHeight = pdf.internal.pageSize.getHeight();
  const imgWidth = pageWidth;
  const imgHeight = (element.scrollHeight * imgWidth) / element.scrollWidth;

  let heightLeft = imgHeight;
  let position = 0;
  pdf.addImage(dataUrl, 'JPEG', 0, position, imgWidth, imgHeight);
  heightLeft -= pageHeight;

  while (heightLeft > 0) {
    position = heightLeft - imgHeight;
    pdf.addPage();
    pdf.addImage(dataUrl, 'JPEG', 0, position, imgWidth, imgHeight);
    heightLeft -= pageHeight;
  }

  const blob = pdf.output('blob');
  return new File([blob], buildDocumentFileName(approval, 'pdf'), { type: 'application/pdf' });
}

/** 문서형 결재 PDF — 화면 캡처를 줄 경계에서 자르고, 표가 이어지는 쪽에는 머리줄을 다시 그린다 */
async function generateDocTypePdf(approval: ApprovalRequest, element: HTMLElement): Promise<File> {
  const restoreImages = await inlineCrossOriginImages(element);
  // 화면 전용 단추는 캡처에서 빠지므로, 줄 위치를 재는 동안에도 같이 접어 둬야 좌표가 어긋나지 않는다
  const hidden = Array.from(element.querySelectorAll<HTMLElement>('.carev-doc-noprint')).map((el) => {
    const prev = el.style.display;
    el.style.display = 'none';
    return () => { el.style.display = prev; };
  });
  let canvas: HTMLCanvasElement;
  const landscape = element.querySelector('[data-orientation="landscape"]') !== null;
  const wPx = element.scrollWidth;
  const hPx = element.scrollHeight;
  // 긴 문서에서 캔버스 한계를 넘으면 통째로 흰 쪽이 나온다 — 한계 안으로 해상도를 낮춘다
  const ratio = Math.max(0.25, Math.min(2, MAX_CANVAS_SIDE / Math.max(wPx, hPx), Math.sqrt(MAX_CANVAS_AREA / (wPx * hPx))));
  let measured: { rows: Band[]; tables: TableGeom[] } | null = null;
  try {
    const top0 = element.getBoundingClientRect().top;
    const band = (el: Element): Band => {
      const r = el.getBoundingClientRect();
      return { top: r.top - top0, bottom: r.bottom - top0 };
    };
    measured = {
      rows: Array.from(element.querySelectorAll('.carev-doc.v1 tr')).map(band),
      tables: Array.from(element.querySelectorAll('.carev-doc.v1 table')).map((t) => {
        const tb = band(t);
        // thead 가 없는 표(편집기 표)는 맨 위에서 이어지는 머리칸(th)만 있는 줄을 머리줄로 본다
        const trs = Array.from((t as HTMLTableElement).rows);
        const headRows: HTMLTableRowElement[] = [];
        for (const r of trs) {
          if (Array.from(r.cells).length && Array.from(r.cells).every((c) => c.tagName === 'TH')) headRows.push(r);
          else break;
        }
        const spills = headRows.some((r, i) => Array.from(r.cells).some((c) => c.rowSpan === 0 || c.rowSpan > headRows.length - i));
        const header = headRows.length && !spills && headRows.length < trs.length
          ? { top: band(headRows[0]).top, bottom: band(headRows[headRows.length - 1]).bottom }
          : null;
        return { top: tb.top, bottom: tb.bottom, header };
      }),
    };
    canvas = await htmlToImage.toCanvas(element, {
      backgroundColor: '#ffffff',
      pixelRatio: ratio,
      width: element.scrollWidth,
      height: element.scrollHeight,
      filter: (node) => !(node instanceof HTMLElement && node.classList.contains('carev-doc-noprint')),
    });
  } finally {
    hidden.forEach((f) => f());
    restoreImages();
  }

  const pdf = new jsPDF(landscape ? 'l' : 'p', 'mm', 'a4');
  const pageWmm = pdf.internal.pageSize.getWidth();
  const pageHmm = pdf.internal.pageSize.getHeight();
  const width = wPx;
  const total = hPx;
  const pageH = (width * pageHmm) / pageWmm;
  const { rows, tables } = measured!;
  const slices = planSlices(total, pageH, rows, tables);
  const scale = canvas.width / width;

  slices.forEach((slice, index) => {
    const page = document.createElement('canvas');
    page.width = canvas.width;
    page.height = Math.round(pageH * scale);
    const ctx = page.getContext('2d');
    if (!ctx) return;
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, page.width, page.height);
    let y = 0;
    if (slice.header) {
      const hy = Math.max(0, slice.header.top * scale);
      const hh = Math.min((slice.header.bottom - slice.header.top) * scale, canvas.height - hy);
      if (hh > 0) {
        ctx.drawImage(canvas, 0, hy, canvas.width, hh, 0, 0, canvas.width, hh);
        y = hh;
      }
    }
    const sh = (slice.to - slice.from) * scale;
    const sy = slice.from * scale;
    const sHeight = Math.min(sh, canvas.height - sy);
    if (sHeight > 0) ctx.drawImage(canvas, 0, sy, canvas.width, sHeight, 0, y, canvas.width, sHeight);
    if (index > 0) pdf.addPage();
    pdf.addImage(page.toDataURL('image/jpeg', 0.92), 'JPEG', 0, 0, pageWmm, pageHmm);
  });

  const blob = pdf.output('blob');
  return new File([blob], buildDocumentFileName(approval, 'pdf'), { type: 'application/pdf' });
}

// 한 변 상한. 브라우저 캔버스는 16384까지 되지만, 이 이미지는 휴대폰 앱이 통째로 그려야 한다 —
// 모바일 GPU의 텍스처 한계(흔히 8192)를 넘으면 앱의 크게 보기에서 그림이 비어 버린다.
// 총 픽셀 수가 아래 면적을 넘어도 메모리 부족으로 실패한다(특히 Safari/iOS).
const MAX_CANVAS_SIDE = 8192;
const MAX_CANVAS_AREA = 16_777_216; // 16.7M px (예: 4096 × 4096)

/**
 * 렌더된 공문을 세로로 긴 JPG **한 장**으로 만든다.
 *
 * 채팅 공지에 PDF만 올리면 받는 쪽이 한 번 더 내려받아 열어야 한다. IMAGE 메시지는
 * 웹·앱 모두 채팅방에서 바로 펼쳐 보이므로, 문서를 이미지로도 함께 올린다.
 * (과거엔 A4 비율로 끊어 여러 장의 JPG를 올렸으나, "공문 하나가 여러 장으로 쪼개져 온다"는
 * 제보로 한 장짜리로 바꿨다 — 절대 다시 여러 장으로 나누지 않는다.)
 *
 * 문서가 길어 한계(한 변 8192px, 면적 ~16.7M px)를 넘으면 비율을 유지한 채
 * 해상도를 낮춰 한 장에 담는다. 아주 긴 문서(수십 페이지 분량)는 그만큼 더 낮은
 * pixelRatio로 캡처되어 더 흐려질 수 있지만, 여러 장으로 쪼개는 것보다는 낫다고 판단했다
 * — 실무에서 채팅에 공유하는 결재 문서는 몇 페이지 안쪽이라 pixelRatio 1 밑으로는
 * 거의 떨어지지 않는다(기관 규모가 훨씬 커지면 이 하한을 다시 검토할 것).
 */
export async function generateOfficialDocumentJpeg(approval: ApprovalRequest): Promise<File> {
  const element = document.querySelector<HTMLElement>(OFFICIAL_DOC_SELECTOR);
  if (!element) {
    throw new Error('공문 화면을 찾을 수 없습니다');
  }

  const { scrollWidth, scrollHeight } = element;
  if (scrollWidth <= 0 || scrollHeight <= 0) {
    throw new Error('공문 화면 크기를 읽을 수 없습니다');
  }

  // 기본은 선명하게(2배), 캔버스 한계에 걸리면 비율을 유지한 채로만 낮춘다.
  const pixelRatioForSide = MAX_CANVAS_SIDE / Math.max(scrollWidth, scrollHeight);
  const pixelRatioForArea = Math.sqrt(MAX_CANVAS_AREA / (scrollWidth * scrollHeight));
  const pixelRatio = Math.min(2, pixelRatioForSide, pixelRatioForArea);

  const restoreImages = await inlineCrossOriginImages(element);
  let canvas: HTMLCanvasElement;
  try {
    canvas = await htmlToImage.toCanvas(element, {
      backgroundColor: '#ffffff',
      pixelRatio,
      width: scrollWidth,
      height: scrollHeight,
      filter: (node) => !(node instanceof HTMLElement && node.classList.contains('carev-doc-noprint')),
    });
  } finally {
    restoreImages();
  }

  const blob = await new Promise<Blob>((resolve, reject) =>
    canvas.toBlob(
      (result) => (result ? resolve(result) : reject(new Error('이미지 변환에 실패했습니다'))),
      'image/jpeg',
      0.9,
    ),
  );

  return new File(
    [blob],
    `공문_${sanitizeFileNamePart(approval.title)}_${formatFileDate(approval.processedAt)}_전체.jpg`,
    { type: 'image/jpeg' },
  );
}

// S3 URL에서 상대 경로 추출 (ApprovalDetail.tsx의 handleDownloadAttachment와 동일한 규칙)
function extractRelativePath(url: string): string {
  if (url.startsWith('https://') || url.startsWith('http://')) {
    const match = url.match(/\/carev\/(.+)$/);
    if (match) return match[1];
  }
  return url;
}

/** 기안에 이미 붙은 첨부파일을 그대로 내려받아 File로 만든다 */
export async function fetchApprovalAttachmentAsFile(approval: ApprovalRequest): Promise<File> {
  if (!approval.attachmentUrl) {
    throw new Error('첨부파일이 없습니다');
  }
  const fileName = approval.attachmentFileName || buildDocumentFileName(approval, 'bin');
  const relativePath = extractRelativePath(approval.attachmentUrl);
  const downloadUrl = `/api/v1/files/download?path=${encodeURIComponent(relativePath)}&fileName=${encodeURIComponent(fileName)}`;
  const token = typeof window !== 'undefined' ? localStorage.getItem('authToken') : null;

  const response = await fetch(downloadUrl, {
    headers: token ? { Authorization: `Bearer ${token}` } : {},
  });
  if (!response.ok) {
    throw new Error('첨부파일을 불러오지 못했습니다');
  }
  const blob = await response.blob();
  return new File([blob], fileName, { type: blob.type || 'application/octet-stream' });
}

/**
 * 공지 등록에 함께 올릴 공문 파일을 만든다.
 * 첨부가 있으면 그 파일을, 없으면(온라인 폼형) 렌더된 공문을 PDF로 변환해 돌려준다.
 * 채팅 파일 전송 용량 제한을 넘으면 업로드해도 어차피 실패하므로 여기서 바로 막는다.
 */
export async function buildApprovalDocumentFile(approval: ApprovalRequest): Promise<File> {
  const file = approval.attachmentUrl
    ? await fetchApprovalAttachmentAsFile(approval)
    : await generateOfficialDocumentPdf(approval);

  if (file.size > MAX_CHAT_FILE_SIZE) {
    throw new Error(`공문 파일이 너무 커서(${(file.size / 1024 / 1024).toFixed(1)}MB) 채팅에 올릴 수 없습니다`);
  }
  return file;
}
