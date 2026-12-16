import type {
  BusinessContact,
  BusinessExpense,
  BusinessInvoice,
  CommissionConfig,
  CraftQuote,
  PlatformOrder,
  PlatformUser,
  ProductItem,
  StockMovement,
  StocktakeSession,
  StoreAccount,
  StoreAccountEntry,
  StoreVendor,
  WalletTransaction,
  WholesaleOrder,
} from '../types/platform';
import {
  minorToYerInt,
  parseMoneyToMinor,
  StoreFinancialSummary,
  type TrialBalanceReport,
} from './businessEngine';

export interface PdfMetaPair {
  label: string;
  value: string;
}

export interface PdfSummaryBox {
  label: string;
  value: string;
  tone?: 'default' | 'emerald' | 'amber' | 'rose';
}

export interface PdfTableColumn {
  key: string;
  label: string;
  weight?: number;
  align?: 'right' | 'center' | 'left';
  isNumeric?: boolean;
}

export interface PdfDocumentSpec {
  id: string;
  fileName: string;
  kind: 'invoice' | 'report' | 'statement';
  brandTitle: string;
  brandSubtitle?: string;
  title: string;
  subtitle?: string;
  docNumber: string;
  dateLabel: string;
  issuerName: string;
  issuerSub?: string;
  recipientName?: string;
  recipientPhone?: string;
  metaPairs: PdfMetaPair[];
  summaryBoxes?: PdfSummaryBox[];
  columns: PdfTableColumn[];
  rows: Record<string, string | number>[];
  totals?: { label: string; value: string; highlight?: boolean }[];
  notes?: string;
  footerNote?: string;
  whatsappDefaultPhone?: string;
  metadata?: {
    storeId?: string;
    orderId?: string;
    totalAmount?: number;
  };
}

export function formatMoneyYer(amount: number | undefined | null): string {
  const clean = Math.round(Number(amount) || 0);
  return `${clean.toLocaleString('en-US')} ر.ي`;
}

export function formatDateAr(iso?: string): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString('ar-YE', {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  });
}

export function formatDateTimeAr(iso?: string): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString('ar-YE', {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function formatYemenWhatsAppPhone(raw?: string | null): string {
  if (!raw) return '';
  let digits = String(raw).replace(/[^\d]/g, '');
  if (!digits) return '';
  if (digits.startsWith('00')) {
    digits = digits.slice(2);
  }
  if (digits.startsWith('0') && digits.length === 10 && digits[1] === '7') {
    digits = `967${digits.slice(1)}`;
  } else if (digits.startsWith('7') && digits.length === 9) {
    digits = `967${digits}`;
  }
  if (digits.length < 9 || digits.length > 15) return '';
  return digits;
}

export function buildDocumentWhatsAppText(spec: PdfDocumentSpec): string {
  const lines: string[] = [
    `*${spec.title}* (${spec.docNumber})`,
    `من: ${spec.issuerName}`,
  ];
  if (spec.recipientName) {
    lines.push(`إلى: ${spec.recipientName}`);
  }
  lines.push(`التاريخ: ${spec.dateLabel}`);

  if (spec.summaryBoxes && spec.summaryBoxes.length > 0) {
    lines.push('---');
    for (const box of spec.summaryBoxes.slice(0, 4)) {
      lines.push(`• ${box.label}: ${box.value}`);
    }
  }

  if (spec.totals && spec.totals.length > 0) {
    lines.push('---');
    for (const total of spec.totals) {
      lines.push(`${total.highlight ? '*' : ''}${total.label}: ${total.value}${total.highlight ? '*' : ''}`);
    }
  }

  if (spec.notes) {
    lines.push(`ملاحظة: ${spec.notes}`);
  }
  lines.push('— تم التصدير عبر منصة كنز اليمن (مرفق ملف PDF عند الإرسال اليدوي)');
  return lines.join('\n');
}

export function buildWhatsAppUrl(rawPhone: string | undefined, text: string): string {
  const phone = formatYemenWhatsAppPhone(rawPhone);
  const encodedText = encodeURIComponent(text);
  return phone
    ? `https://wa.me/${phone}?text=${encodedText}`
    : `https://wa.me/?text=${encodedText}`;
}

export interface JpegPdfPageInput {
  jpegBytes: Uint8Array;
  widthPx: number;
  heightPx: number;
}

/**
 * Pure TypeScript standards-compliant %PDF-1.4 assembler embedding JPEG page images.
 * Zero external runtime dependencies; safe for both Browser and Node tests.
 */
export function assembleJpegPagesToPdfBytes(pages: JpegPdfPageInput[]): Uint8Array {
  if (!pages.length) {
    throw new Error('Cannot assemble PDF with zero pages.');
  }

  const encoder = new TextEncoder();
  const chunks: Uint8Array[] = [];
  let offset = 0;

  const pushStr = (s: string) => {
    const bytes = encoder.encode(s);
    chunks.push(bytes);
    offset += bytes.length;
  };

  const pushBytes = (b: Uint8Array) => {
    chunks.push(b);
    offset += b.length;
  };

  // A4 in PDF points (72 DPI): 595.28 x 841.89
  const pageWidthPt = '595.28';
  const pageHeightPt = '841.89';

  // Object numbering:
  // 1: Catalog
  // 2: Pages
  // For each page i (0..N-1):
  //   pageObj = 3 + i * 3
  //   contentObj = 4 + i * 3
  //   imageObj = 5 + i * 3
  const totalObjects = 2 + pages.length * 3;
  const offsets: number[] = new Array(totalObjects + 1).fill(0);

  pushStr('%PDF-1.4\n%\xFF\xFF\xFF\xFF\n');

  // 1: Catalog
  offsets[1] = offset;
  pushStr('1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n');

  // 2: Pages
  const kids = pages.map((_, idx) => `${3 + idx * 3} 0 R`).join(' ');
  offsets[2] = offset;
  pushStr(`2 0 obj\n<< /Type /Pages /Kids [ ${kids} ] /Count ${pages.length} >>\nendobj\n`);

  pages.forEach((page, idx) => {
    const pageObj = 3 + idx * 3;
    const contentObj = 4 + idx * 3;
    const imageObj = 5 + idx * 3;
    const imgName = `Im${idx + 1}`;
    const streamCmd = `q\n${pageWidthPt} 0 0 ${pageHeightPt} 0 0 cm\n/${imgName} Do\nQ\n`;
    const streamCmdBytes = encoder.encode(streamCmd);

    offsets[pageObj] = offset;
    pushStr(
      `${pageObj} 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${pageWidthPt} ${pageHeightPt}] /Resources << /XObject << /${imgName} ${imageObj} 0 R >> >> /Contents ${contentObj} 0 R >>\nendobj\n`
    );

    offsets[contentObj] = offset;
    pushStr(`${contentObj} 0 obj\n<< /Length ${streamCmdBytes.length} >>\nstream\n`);
    pushBytes(streamCmdBytes);
    pushStr('endstream\nendobj\n');

    offsets[imageObj] = offset;
    pushStr(
      `${imageObj} 0 obj\n<< /Type /XObject /Subtype /Image /Width ${Math.max(1, Math.round(page.widthPx))} /Height ${Math.max(1, Math.round(page.heightPx))} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${page.jpegBytes.length} >>\nstream\n`
    );
    pushBytes(page.jpegBytes);
    pushStr('\nendstream\nendobj\n');
  });

  const xrefOffset = offset;
  pushStr(`xref\n0 ${totalObjects + 1}\n`);
  pushStr('0000000000 65535 f \n');
  for (let i = 1; i <= totalObjects; i++) {
    pushStr(`${String(offsets[i]).padStart(10, '0')} 00000 n \n`);
  }
  pushStr(
    `trailer\n<< /Size ${totalObjects + 1} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF`
  );

  const out = new Uint8Array(offset);
  let pos = 0;
  for (const chunk of chunks) {
    out.set(chunk, pos);
    pos += chunk.length;
  }
  return out;
}

// ==========================================
// Canvas2D Browser RTL Multi-Page A4 Renderer
// ==========================================

function wrapRtlText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number
): string[] {
  const safe = String(text ?? '');
  if (!safe) return [''];
  if (ctx.measureText(safe).width <= maxWidth) return [safe];
  const words = safe.split(/\s+/);
  const lines: string[] = [];
  let current = '';
  for (const word of words) {
    const candidate = current ? `${current} ${word}` : word;
    if (ctx.measureText(candidate).width <= maxWidth) {
      current = candidate;
    } else {
      if (current) lines.push(current);
      if (ctx.measureText(word).width > maxWidth) {
        // Hard-break long tokens
        let sub = '';
        for (const ch of word) {
          if (ctx.measureText(sub + ch).width <= maxWidth) {
            sub += ch;
          } else {
            if (sub) lines.push(sub);
            sub = ch;
          }
        }
        current = sub;
      } else {
        current = word;
      }
    }
  }
  if (current) lines.push(current);
  return lines.length ? lines : [''];
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

function dataUrlToUint8Array(dataUrl: string): Uint8Array {
  const base64 = dataUrl.split(',')[1] || '';
  const bin = atob(base64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) {
    bytes[i] = bin.charCodeAt(i);
  }
  return bytes;
}

export async function renderPdfDocumentToBlob(spec: PdfDocumentSpec): Promise<Blob> {
  if (typeof document === 'undefined') {
    throw new Error('Canvas PDF rendering requires a browser environment.');
  }

  if (document.fonts && document.fonts.ready) {
    try {
      await document.fonts.ready;
    } catch {
      // Proceed cleanly even if custom font loading settles late
    }
  }

  const PAGE_W = 1240;
  const PAGE_H = 1754;
  const MARGIN = 60;
  const CONTENT_W = PAGE_W - MARGIN * 2;
  const FOOTER_Y = PAGE_H - 54;
  const FONT_BODY = '"IBM Plex Sans Arabic", Arial, sans-serif';
  const FONT_HEAD = '"Readex Pro", "IBM Plex Sans Arabic", Arial, sans-serif';

  const makePageCanvas = () => {
    const canvas = document.createElement('canvas');
    canvas.width = PAGE_W;
    canvas.height = PAGE_H;
    const ctx = canvas.getContext('2d')!;
    ctx.direction = 'rtl';
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, PAGE_W, PAGE_H);
    return { canvas, ctx };
  };

  const pages: { canvas: HTMLCanvasElement; ctx: CanvasRenderingContext2D }[] = [];
  let page = makePageCanvas();
  pages.push(page);

  const drawHeaderOnFirstPage = () => {
    const { ctx } = page;
    // Top Brand Header Strip
    drawRoundedRect(ctx, MARGIN, MARGIN, CONTENT_W, 138, 16);
    ctx.fillStyle = '#0E7C5B';
    ctx.fill();

    ctx.textAlign = 'right';
    ctx.fillStyle = '#FFFFFF';
    ctx.font = `700 30px ${FONT_HEAD}`;
    ctx.fillText(spec.brandTitle, PAGE_W - MARGIN - 28, MARGIN + 52);

    ctx.font = `600 22px ${FONT_HEAD}`;
    ctx.fillStyle = '#E6F7F0';
    ctx.fillText(spec.title, PAGE_W - MARGIN - 28, MARGIN + 92);

    if (spec.subtitle) {
      ctx.font = `400 16px ${FONT_BODY}`;
      ctx.fillStyle = '#D1FAE5';
      ctx.fillText(spec.subtitle, PAGE_W - MARGIN - 28, MARGIN + 122);
    }

    // Left Doc Metadata Box inside Header
    ctx.textAlign = 'left';
    ctx.fillStyle = '#FFFFFF';
    ctx.font = `700 22px ${FONT_BODY}`;
    ctx.fillText(spec.docNumber, MARGIN + 28, MARGIN + 52);
    ctx.font = `400 16px ${FONT_BODY}`;
    ctx.fillStyle = '#E6F7F0';
    ctx.fillText(spec.dateLabel, MARGIN + 28, MARGIN + 88);
    if (spec.brandSubtitle) {
      ctx.fillText(spec.brandSubtitle, MARGIN + 28, MARGIN + 118);
    }

    let y = MARGIN + 160;

    // Issuer / Recipient 2-column card
    const cardH = 112;
    const halfW = (CONTENT_W - 16) / 2;
    // Right card: Issuer
    drawRoundedRect(ctx, PAGE_W - MARGIN - halfW, y, halfW, cardH, 12);
    ctx.fillStyle = '#FAF9F6';
    ctx.fill();
    ctx.strokeStyle = '#E2DFD7';
    ctx.lineWidth = 1.5;
    ctx.stroke();

    ctx.textAlign = 'right';
    ctx.fillStyle = '#6B7280';
    ctx.font = `600 14px ${FONT_BODY}`;
    ctx.fillText('الجهة المصدرة', PAGE_W - MARGIN - 20, y + 30);
    ctx.fillStyle = '#121619';
    ctx.font = `700 20px ${FONT_HEAD}`;
    ctx.fillText(spec.issuerName, PAGE_W - MARGIN - 20, y + 62);
    if (spec.issuerSub) {
      ctx.fillStyle = '#4B5563';
      ctx.font = `400 15px ${FONT_BODY}`;
      ctx.fillText(spec.issuerSub, PAGE_W - MARGIN - 20, y + 92);
    }

    // Left card: Recipient / Meta
    drawRoundedRect(ctx, MARGIN, y, halfW, cardH, 12);
    ctx.fillStyle = '#FAF9F6';
    ctx.fill();
    ctx.strokeStyle = '#E2DFD7';
    ctx.stroke();

    ctx.fillStyle = '#6B7280';
    ctx.font = `600 14px ${FONT_BODY}`;
    ctx.fillText('الطرف المستلم / الموضوع', MARGIN + halfW - 20, y + 30);
    ctx.fillStyle = '#121619';
    ctx.font = `700 20px ${FONT_HEAD}`;
    ctx.fillText(spec.recipientName || 'سجل عام', MARGIN + halfW - 20, y + 62);
    if (spec.recipientPhone) {
      ctx.fillStyle = '#4B5563';
      ctx.font = `400 15px ${FONT_BODY}`;
      ctx.fillText(`هاتف: ${spec.recipientPhone}`, MARGIN + halfW - 20, y + 92);
    }

    y += cardH + 16;

    // Meta Pairs row
    if (spec.metaPairs.length > 0) {
      const cols = Math.min(4, spec.metaPairs.length);
      const rowsNeeded = Math.ceil(spec.metaPairs.length / cols);
      const boxH = 54 * rowsNeeded + 16;
      drawRoundedRect(ctx, MARGIN, y, CONTENT_W, boxH, 12);
      ctx.fillStyle = '#F7F6F2';
      ctx.fill();
      ctx.strokeStyle = '#E2DFD7';
      ctx.stroke();

      const colW = CONTENT_W / cols;
      spec.metaPairs.forEach((pair, idx) => {
        const rIdx = Math.floor(idx / cols);
        const cIdx = idx % cols;
        const cellRightX = PAGE_W - MARGIN - cIdx * colW - 18;
        const cellTopY = y + 18 + rIdx * 52;
        ctx.textAlign = 'right';
        ctx.fillStyle = '#6B7280';
        ctx.font = `600 13px ${FONT_BODY}`;
        ctx.fillText(pair.label, cellRightX, cellTopY + 12);
        ctx.fillStyle = '#121619';
        ctx.font = `700 15px ${FONT_BODY}`;
        ctx.fillText(pair.value.slice(0, 32), cellRightX, cellTopY + 34);
      });
      y += boxH + 16;
    }

    // Summary KPI Boxes
    if (spec.summaryBoxes && spec.summaryBoxes.length > 0) {
      const count = Math.min(4, spec.summaryBoxes.length);
      const gap = 12;
      const boxW = (CONTENT_W - gap * (count - 1)) / count;
      spec.summaryBoxes.slice(0, 4).forEach((box, idx) => {
        const bx = PAGE_W - MARGIN - (idx + 1) * boxW - idx * gap;
        drawRoundedRect(ctx, bx, y, boxW, 82, 12);
        ctx.fillStyle =
          box.tone === 'emerald'
            ? '#ECFDF5'
            : box.tone === 'amber'
            ? '#FFFBEB'
            : box.tone === 'rose'
            ? '#FFF1F2'
            : '#FAF9F6';
        ctx.fill();
        ctx.strokeStyle =
          box.tone === 'emerald'
            ? '#A7F3D0'
            : box.tone === 'amber'
            ? '#FDE68A'
            : box.tone === 'rose'
            ? '#FECDD3'
            : '#E2DFD7';
        ctx.stroke();

        ctx.textAlign = 'right';
        ctx.fillStyle = '#4B5563';
        ctx.font = `600 14px ${FONT_BODY}`;
        ctx.fillText(box.label, bx + boxW - 16, y + 30);
        ctx.fillStyle =
          box.tone === 'emerald'
            ? '#047857'
            : box.tone === 'amber'
            ? '#B45309'
            : box.tone === 'rose'
            ? '#BE123C'
            : '#121619';
        ctx.font = `700 20px ${FONT_BODY}`;
        ctx.fillText(box.value, bx + boxW - 16, y + 64);
      });
      y += 98;
    }

    return y;
  };

  let curY = drawHeaderOnFirstPage();

  // Compute column layout RTL (first column sits on the RIGHT edge)
  const totalWeight = spec.columns.reduce((acc, c) => acc + (c.weight || 1), 0) || 1;
  const colRects: {
    col: PdfTableColumn;
    x: number;
    w: number;
  }[] = [];
  let cursorRight = PAGE_W - MARGIN;
  for (const col of spec.columns) {
    const w = (CONTENT_W * (col.weight || 1)) / totalWeight;
    cursorRight -= w;
    colRects.push({ col, x: cursorRight, w });
  }

  const drawTableHeader = (yPos: number) => {
    const { ctx } = page;
    drawRoundedRect(ctx, MARGIN, yPos, CONTENT_W, 44, 8);
    ctx.fillStyle = '#121619';
    ctx.fill();

    ctx.fillStyle = '#FFFFFF';
    ctx.font = `700 15px ${FONT_BODY}`;
    for (const cr of colRects) {
      const align = cr.col.align || 'right';
      ctx.textAlign = align;
      const tx =
        align === 'right'
          ? cr.x + cr.w - 12
          : align === 'left'
          ? cr.x + 12
          : cr.x + cr.w / 2;
      ctx.fillText(cr.col.label, tx, yPos + 28);
    }
    return yPos + 48;
  };

  const startNewPage = (includeTableHeader: boolean) => {
    page = makePageCanvas();
    pages.push(page);
    const { ctx } = page;
    ctx.textAlign = 'right';
    ctx.fillStyle = '#0E7C5B';
    ctx.font = `700 18px ${FONT_HEAD}`;
    ctx.fillText(`${spec.title} (${spec.docNumber}) — تابع`, PAGE_W - MARGIN, MARGIN + 26);
    ctx.strokeStyle = '#E2DFD7';
    ctx.beginPath();
    ctx.moveTo(MARGIN, MARGIN + 42);
    ctx.lineTo(PAGE_W - MARGIN, MARGIN + 42);
    ctx.stroke();

    curY = MARGIN + 58;
    if (includeTableHeader && spec.columns.length > 0) {
      curY = drawTableHeader(curY);
    }
  };

  if (spec.columns.length > 0) {
    if (curY + 120 > FOOTER_Y - 30) {
      startNewPage(true);
    } else {
      curY = drawTableHeader(curY);
    }

    if (spec.rows.length === 0) {
      const { ctx } = page;
      drawRoundedRect(ctx, MARGIN, curY, CONTENT_W, 56, 8);
      ctx.fillStyle = '#FAF9F6';
      ctx.fill();
      ctx.textAlign = 'center';
      ctx.fillStyle = '#6B7280';
      ctx.font = `500 16px ${FONT_BODY}`;
      ctx.fillText('لا توجد بنود أو حركات مسجلة في هذا النطاق.', PAGE_W / 2, curY + 35);
      curY += 68;
    } else {
      spec.rows.forEach((row, rowIdx) => {
        const { ctx } = page;
        ctx.font = `400 15px ${FONT_BODY}`;
        const cellLines = colRects.map((cr) =>
          wrapRtlText(ctx, String(row[cr.col.key] ?? '—'), Math.max(40, cr.w - 22))
        );
        const maxLines = Math.max(1, ...cellLines.map((l) => l.length));
        const rowH = Math.max(40, maxLines * 22 + 18);

        if (curY + rowH > FOOTER_Y - 24) {
          startNewPage(true);
        }

        const activeCtx = page.ctx;
        activeCtx.fillStyle = rowIdx % 2 === 0 ? '#FFFFFF' : '#FAF9F6';
        activeCtx.fillRect(MARGIN, curY, CONTENT_W, rowH);
        activeCtx.strokeStyle = '#EAE7E0';
        activeCtx.lineWidth = 1;
        activeCtx.beginPath();
        activeCtx.moveTo(MARGIN, curY + rowH);
        activeCtx.lineTo(PAGE_W - MARGIN, curY + rowH);
        activeCtx.stroke();

        activeCtx.fillStyle = '#121619';
        colRects.forEach((cr, colIdx) => {
          const lines = cellLines[colIdx];
          const align = cr.col.align || 'right';
          activeCtx.textAlign = align;
          activeCtx.font = cr.col.isNumeric
            ? `600 15px ${FONT_BODY}`
            : `400 15px ${FONT_BODY}`;
          const tx =
            align === 'right'
              ? cr.x + cr.w - 12
              : align === 'left'
              ? cr.x + 12
              : cr.x + cr.w / 2;
          lines.forEach((ln, lnIdx) => {
            activeCtx.fillText(ln, tx, curY + 25 + lnIdx * 22);
          });
        });

        curY += rowH;
      });
    }
  }

  // Totals & Notes block
  const totalsCount = spec.totals?.length || 0;
  const neededBottomH = (totalsCount > 0 ? totalsCount * 36 + 34 : 0) + (spec.notes ? 72 : 0) + 20;
  if (neededBottomH > 20 && curY + neededBottomH > FOOTER_Y - 20) {
    startNewPage(false);
  }

  curY += 18;
  if (spec.totals && spec.totals.length > 0) {
    const boxW = Math.min(480, CONTENT_W);
    const boxH = spec.totals.length * 36 + 24;
    const { ctx } = page;
    drawRoundedRect(ctx, MARGIN, curY, boxW, boxH, 12);
    ctx.fillStyle = '#F7F6F2';
    ctx.fill();
    ctx.strokeStyle = '#D6D2C9';
    ctx.stroke();

    spec.totals.forEach((tot, idx) => {
      const ty = curY + 34 + idx * 36;
      if (tot.highlight) {
        ctx.fillStyle = '#0E7C5B';
        ctx.font = `700 18px ${FONT_HEAD}`;
      } else {
        ctx.fillStyle = '#121619';
        ctx.font = `600 15px ${FONT_BODY}`;
      }
      ctx.textAlign = 'right';
      ctx.fillText(tot.label, MARGIN + boxW - 20, ty);
      ctx.textAlign = 'left';
      ctx.fillText(tot.value, MARGIN + 20, ty);
    });
    curY += boxH + 16;
  }

  if (spec.notes) {
    const { ctx } = page;
    ctx.font = `400 15px ${FONT_BODY}`;
    const noteLines = wrapRtlText(ctx, `ملاحظات: ${spec.notes}`, CONTENT_W - 36);
    const noteH = Math.max(54, noteLines.length * 22 + 24);
    if (curY + noteH > FOOTER_Y - 16) {
      startNewPage(false);
    }
    const nCtx = page.ctx;
    drawRoundedRect(nCtx, MARGIN, curY, CONTENT_W, noteH, 10);
    nCtx.fillStyle = '#FFFDF7';
    nCtx.fill();
    nCtx.strokeStyle = '#E2DFD7';
    nCtx.stroke();
    nCtx.textAlign = 'right';
    nCtx.fillStyle = '#374151';
    nCtx.font = `400 15px ${FONT_BODY}`;
    noteLines.forEach((ln, idx) => {
      nCtx.fillText(ln, PAGE_W - MARGIN - 18, curY + 28 + idx * 22);
    });
  }

  // Stamp consistent footers & page numbers on all pages
  const totalPages = pages.length;
  pages.forEach((p, idx) => {
    const { ctx } = p;
    ctx.strokeStyle = '#E2DFD7';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(MARGIN, FOOTER_Y - 18);
    ctx.lineTo(PAGE_W - MARGIN, FOOTER_Y - 18);
    ctx.stroke();

    ctx.fillStyle = '#6B7280';
    ctx.font = `400 13px ${FONT_BODY}`;
    ctx.textAlign = 'right';
    ctx.fillText(
      spec.footerNote || 'صادر إلكترونياً عبر منصة كنز اليمن — كنز أعمال',
      PAGE_W - MARGIN,
      FOOTER_Y + 6
    );
    ctx.textAlign = 'left';
    ctx.fillText(`صفحة ${idx + 1} من ${totalPages}`, MARGIN, FOOTER_Y + 6);
  });

  const jpegPages: JpegPdfPageInput[] = pages.map((p) => ({
    jpegBytes: dataUrlToUint8Array(p.canvas.toDataURL('image/jpeg', 0.92)),
    widthPx: PAGE_W,
    heightPx: PAGE_H,
  }));

  const pdfBytes = assembleJpegPagesToPdfBytes(jpegPages);
  const pdfCopy = new Uint8Array(pdfBytes.byteLength);
  pdfCopy.set(pdfBytes);
  return new Blob([pdfCopy.buffer], { type: 'application/pdf' });
}

export function triggerBlobDownload(blob: Blob, fileName: string): void {
  const safeName = fileName.endsWith('.pdf') ? fileName : `${fileName}.pdf`;
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = safeName;
  a.rel = 'noopener';
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}

// ==========================================
// 14 Structured Document Specs across the App
// ==========================================

const INVOICE_TYPE_AR: Record<BusinessInvoice['invoiceType'], string> = {
  sale: 'فاتورة مبيعات',
  purchase: 'فاتورة مشتريات',
  credit_note: 'إشعار دائن / مرتجع بيع',
  return_purchase: 'مرتجع مشتريات',
};

const INVOICE_STATUS_AR: Record<BusinessInvoice['status'], string> = {
  paid: 'مدفوعة بالكامل',
  partial: 'مدفوعة جزئياً',
  credit: 'آجلة (ذمة)',
  returned: 'مرتجعة',
  cancelled: 'ملغاة',
};

const PAYMENT_METHOD_AR: Record<string, string> = {
  cod: 'نقداً',
  jaib: 'محفظة جيب',
  onecash: 'ون كاش',
  floosak: 'فلوسك',
  jawali: 'جوالي',
  sabacash: 'سبأ كاش',
  kuraimi: 'بنك الكريمي',
};

export function buildBusinessInvoicePdfSpec(
  invoice: BusinessInvoice,
  store: Pick<StoreVendor, 'id' | 'name' | 'governorate' | 'district' | 'businessSettings'>
): PdfDocumentSpec {
  const docTitle = INVOICE_TYPE_AR[invoice.invoiceType] || 'فاتورة أعمال';
  return {
    id: `pdf-inv-${invoice.id}`,
    fileName: `${invoice.invoiceNumber}.pdf`,
    kind: 'invoice',
    brandTitle: 'كنز اليمن · كنز أعمال',
    brandSubtitle: `${store.governorate} - ${store.district}`,
    title: docTitle,
    subtitle: `حالة السداد: ${INVOICE_STATUS_AR[invoice.status] || invoice.status}`,
    docNumber: invoice.invoiceNumber,
    dateLabel: formatDateTimeAr(invoice.createdAt),
    issuerName: store.name,
    issuerSub: `المحرر: ${invoice.createdByName}`,
    recipientName: invoice.contactName,
    recipientPhone: invoice.contactPhone,
    metaPairs: [
      { label: 'طريقة الدفع', value: PAYMENT_METHOD_AR[invoice.paymentMethod] || invoice.paymentMethod },
      { label: 'المدفوع', value: formatMoneyYer(invoice.paidAmount) },
      { label: 'المتبقي (الذمة)', value: formatMoneyYer(invoice.dueAmount) },
      { label: 'تاريخ الاستحقاق', value: invoice.dueDate || 'فوري' },
    ],
    columns: [
      { key: 'idx', label: '#', weight: 0.5, align: 'center', isNumeric: true },
      { key: 'title', label: 'الصنف', weight: 3.0, align: 'right' },
      { key: 'unit', label: 'الوحدة', weight: 1.0, align: 'center' },
      { key: 'qty', label: 'الكمية', weight: 0.8, align: 'center', isNumeric: true },
      { key: 'unitPrice', label: 'سعر الوحدة', weight: 1.3, align: 'left', isNumeric: true },
      { key: 'lineTotal', label: 'الإجمالي', weight: 1.4, align: 'left', isNumeric: true },
    ],
    rows: invoice.items.map((it, idx) => ({
      idx: idx + 1,
      title: it.title,
      unit: it.unitName,
      qty: it.qty,
      unitPrice: formatMoneyYer(it.unitPrice),
      lineTotal: formatMoneyYer(it.lineTotal),
    })),
    totals: [
      { label: 'المجموع الفرعي', value: formatMoneyYer(invoice.subtotal) },
      ...(invoice.discountTotal > 0
        ? [{ label: 'إجمالي الخصم', value: `- ${formatMoneyYer(invoice.discountTotal)}` }]
        : []),
      ...(invoice.taxAmount > 0
        ? [{ label: `الضريبة (${(invoice.taxRateBps / 100).toFixed(1)}%)`, value: formatMoneyYer(invoice.taxAmount) }]
        : []),
      ...(invoice.extraFee > 0
        ? [{ label: 'رسوم إضافية', value: formatMoneyYer(invoice.extraFee) }]
        : []),
      { label: 'الإجمالي النهائي', value: formatMoneyYer(invoice.grandTotal), highlight: true },
      { label: 'المبلغ المدفوع', value: formatMoneyYer(invoice.paidAmount) },
      { label: 'الرصيد المتبقي', value: formatMoneyYer(invoice.dueAmount) },
    ],
    notes: invoice.notes,
    footerNote:
      store.businessSettings?.receiptFooterNote ||
      `شكراً لتعاملكم مع ${store.name} عبر منصة كنز اليمن`,
    whatsappDefaultPhone: invoice.contactPhone,
    metadata: {
      storeId: store.id,
      totalAmount: invoice.grandTotal,
    },
  };
}

export function buildPlatformOrderPdfSpec(
  order: PlatformOrder,
  viewerRole: 'customer' | 'merchant' | 'driver' | 'admin' = 'customer'
): PdfDocumentSpec {
  const statusAr: Record<string, string> = {
    pending_review: 'قيد المراجعة',
    merchant_confirmed: 'مؤكد من المتجر',
    awaiting_driver: 'بانتظار الكابتن',
    driver_assigned: 'تم تعيين الكابتن',
    picked_up: 'تم الاستلام من المتجر',
    in_transit: 'في الطريق للعميل',
    delivered: 'تم التسليم بنجاح',
    cancelled: 'ملغي',
  };
  const showCommission = viewerRole === 'merchant' || viewerRole === 'admin';
  const showDriver = viewerRole === 'driver' || viewerRole === 'admin';
  return {
    id: `pdf-ord-${order.id}`,
    fileName: `order-${order.trackingCode}.pdf`,
    kind: 'invoice',
    brandTitle: 'كنز اليمن · فاتورة طلب منصة',
    brandSubtitle: `${order.pickupGovernorate} ← ${order.dropoffGovernorate}`,
    title: order.vendorType === 'craftsman' ? 'فاتورة خدمة مهنية' : 'فاتورة طلب توصيل',
    subtitle: `حالة الطلب: ${statusAr[order.status] || order.status}`,
    docNumber: order.trackingCode,
    dateLabel: formatDateTimeAr(order.createdAt),
    issuerName: order.storeName,
    issuerSub: `${order.pickupGovernorate} - ${order.pickupDistrict}`,
    recipientName: order.customerName,
    recipientPhone: order.customerPhone,
    metaPairs: [
      { label: 'عنوان التسليم', value: `${order.dropoffGovernorate} - ${order.dropoffDistrict}` },
      { label: 'طريقة الدفع', value: PAYMENT_METHOD_AR[order.paymentMethod] || order.paymentMethod },
      { label: 'التحقق / الضمان', value: order.paidFromWallet ? 'مدفوع من المحفظة' : 'دفع عند الاستلام / حوالة' },
      { label: 'الكابتن', value: order.driverName || 'غير معين بعد' },
    ],
    columns: [
      { key: 'idx', label: '#', weight: 0.5, align: 'center', isNumeric: true },
      { key: 'title', label: 'البند / الخدمة', weight: 3.4, align: 'right' },
      { key: 'qty', label: 'الكمية', weight: 0.8, align: 'center', isNumeric: true },
      { key: 'unitPrice', label: 'السعر', weight: 1.3, align: 'left', isNumeric: true },
      { key: 'lineTotal', label: 'الإجمالي', weight: 1.4, align: 'left', isNumeric: true },
    ],
    rows: order.items.map((it, idx) => ({
      idx: idx + 1,
      title: it.title,
      qty: it.qty,
      unitPrice: formatMoneyYer(it.unitPrice),
      lineTotal: formatMoneyYer(Math.round(it.qty * it.unitPrice)),
    })),
    totals: [
      { label: 'قيمة الأصناف / الخدمة', value: formatMoneyYer(order.financials.orderSubtotal) },
      { label: 'رسوم التوصيل / التنقل', value: formatMoneyYer(order.financials.deliveryFee) },
      { label: 'الإجمالي على العميل', value: formatMoneyYer(order.financials.totalCustomerPayable), highlight: true },
      ...(showCommission
        ? [
            { label: 'عمولة منصة كنز اليمن', value: formatMoneyYer(order.financials.platformOrderCommission) },
            { label: 'صافي مستحق التاجر / المهني', value: formatMoneyYer(order.financials.merchantNetPayout) },
          ]
        : []),
      ...(showDriver
        ? [{ label: 'صافي أرباح الكابتن', value: formatMoneyYer(order.financials.driverNetEarnings) }]
        : []),
    ],
    notes: order.dropoffAddress,
    whatsappDefaultPhone:
      viewerRole === 'driver' ? order.customerPhone : order.customerPhone || order.driverPhone,
    metadata: {
      storeId: order.storeId,
      orderId: order.id,
      totalAmount: order.financials.totalCustomerPayable,
    },
  };
}

export function buildCraftQuotePdfSpec(quote: CraftQuote): PdfDocumentSpec {
  const stMap: Record<string, string> = {
    pending_quote: 'بانتظار التسعير',
    quoted: 'تم إرسال عرض السعر',
    accepted: 'مقبول من العميل',
    in_progress: 'قيد التنفيذ',
    completed: 'مكتمل',
    declined: 'مرفوض',
    cancelled: 'ملغي',
  };
  return {
    id: `pdf-quote-${quote.id}`,
    fileName: `quote-${quote.id}.pdf`,
    kind: 'invoice',
    brandTitle: 'كنز اليمن · المهن والخدمات',
    brandSubtitle: `${quote.governorate} - ${quote.district}`,
    title: 'عرض سعر خدمة مهنية',
    subtitle: `الحالة: ${stMap[quote.status] || quote.status}`,
    docNumber: quote.id.toUpperCase(),
    dateLabel: formatDateTimeAr(quote.updatedAt || quote.createdAt),
    issuerName: quote.storeName,
    issuerSub: `التصنيف: ${quote.serviceCategory}`,
    recipientName: quote.customerName,
    recipientPhone: quote.customerPhone,
    metaPairs: [
      { label: 'الموعد المفضل', value: quote.preferredDate || 'مرن' },
      { label: 'المدة المقدرة', value: quote.estimatedDurationMinutes ? `${quote.estimatedDurationMinutes} دقيقة` : 'تحدد ميدانياً' },
      { label: 'الضمان', value: quote.warrantyDays ? `${quote.warrantyDays} يوم` : 'حسب الاتفاق' },
      { label: 'الأولوية', value: quote.urgency === 'emergency' ? 'طوارئ' : quote.urgency === 'urgent' ? 'عاجل' : 'عادي' },
    ],
    columns: [
      { key: 'field', label: 'البيان', weight: 1.5, align: 'right' },
      { key: 'detail', label: 'التفاصيل', weight: 3.5, align: 'right' },
    ],
    rows: [
      { field: 'عنوان الخدمة', detail: quote.problemTitle },
      { field: 'وصف العمل المطلوب', detail: quote.problemDescription },
      { field: 'العنوان', detail: `${quote.governorate} - ${quote.district} · ${quote.address}` },
      ...(quote.craftsmanNotes ? [{ field: 'ملاحظات المهني', detail: quote.craftsmanNotes }] : []),
    ],
    totals: [
      {
        label: 'التكلفة التقديرية المعتمدة',
        value: quote.quotedAmount ? formatMoneyYer(quote.quotedAmount) : 'قيد التسعير',
        highlight: true,
      },
    ],
    whatsappDefaultPhone: quote.customerPhone,
  };
}

export function buildWholesaleOrderPdfSpec(order: WholesaleOrder): PdfDocumentSpec {
  const stMap: Record<string, string> = {
    requested: 'طلب جديد',
    quoted: 'تم التسعير',
    accepted: 'معتمد',
    in_delivery: 'قيد التوصيل عبر كنز',
    completed: 'مكتمل',
    rejected: 'مرفوض',
    cancelled: 'ملغي',
  };
  return {
    id: `pdf-ws-${order.id}`,
    fileName: `${order.orderNumber}.pdf`,
    kind: 'invoice',
    brandTitle: 'كنز اليمن · كنز جملة B2B',
    title: 'فاتورة / أمر توريد جملة بين التجار',
    subtitle: `الحالة: ${stMap[order.status] || order.status}`,
    docNumber: order.orderNumber,
    dateLabel: formatDateTimeAr(order.createdAt),
    issuerName: order.sellerStoreName,
    issuerSub: 'متجر المورّد (البائع)',
    recipientName: order.buyerStoreName,
    metaPairs: [
      { label: 'التوصيل عبر كنز', value: order.requiresDelivery ? 'مطلوب توصيل' : 'استلام مباشر' },
      { label: 'عمولة المنصة', value: `${order.platformCommissionPercent}% (${formatMoneyYer(order.platformCommissionAmount)})` },
      { label: 'رسوم التوصيل', value: formatMoneyYer(order.deliveryFee) },
      { label: 'رقم شحنة التوصيل', value: order.linkedPlatformOrderId || '—' },
    ],
    columns: [
      { key: 'title', label: 'الصنف', weight: 2.8, align: 'right' },
      { key: 'unitName', label: 'الوحدة', weight: 1.0, align: 'center' },
      { key: 'qty', label: 'الكمية', weight: 0.8, align: 'center', isNumeric: true },
      { key: 'unitPrice', label: 'سعر الجملة', weight: 1.3, align: 'left', isNumeric: true },
      { key: 'lineTotal', label: 'الإجمالي', weight: 1.4, align: 'left', isNumeric: true },
    ],
    rows: order.items.map((it) => ({
      title: it.title,
      unitName: it.unitName,
      qty: it.qty,
      unitPrice: formatMoneyYer(it.unitPrice),
      lineTotal: formatMoneyYer(it.lineTotal),
    })),
    totals: [
      { label: 'إجمالي البضاعة', value: formatMoneyYer(order.subtotal) },
      { label: 'رسوم التوصيل', value: formatMoneyYer(order.deliveryFee) },
      { label: 'إجمالي الفاتورة على المشتري', value: formatMoneyYer(order.buyerTotalPayable), highlight: true },
      { label: 'عمولة منصة كنز اليمن', value: formatMoneyYer(order.platformCommissionAmount) },
      { label: 'صافي مستحق البائع', value: formatMoneyYer(order.sellerNetPayout) },
    ],
    notes: order.notes,
  };
}

export function buildFinancialReportPdfSpec(
  store: Pick<StoreVendor, 'id' | 'name' | 'governorate' | 'district'>,
  summary: StoreFinancialSummary,
  fromDate: string,
  toDate: string,
  expenses: BusinessExpense[],
  products: ProductItem[] = []
): PdfDocumentSpec {
  const periodLabel =
    fromDate || toDate
      ? `من ${fromDate || 'البداية'} إلى ${toDate || 'اليوم'}`
      : 'كامل الفترة المسجلة';
  const netDirectSales = Math.max(0, summary.directSalesTotal - summary.salesReturnsTotal);
  const inventoryValuationCost = products.reduce(
    (s, p) =>
      p.isService
        ? s
        : s + Math.max(0, Math.round(p.stockQty ?? 0)) * Math.round(p.purchasePrice ?? p.price),
    0
  );
  return {
    id: `pdf-fin-${store.id}-${Date.now()}`,
    fileName: `financial-report-${store.id}.pdf`,
    kind: 'report',
    brandTitle: 'كنز اليمن · كنز أعمال',
    brandSubtitle: `${store.governorate} - ${store.district}`,
    title: 'التقرير المالي التفصيلي للمتجر',
    subtitle: `النطاق الزمني: ${periodLabel}`,
    docNumber: `FIN-${store.id.toUpperCase()}`,
    dateLabel: formatDateTimeAr(new Date().toISOString()),
    issuerName: store.name,
    recipientName: 'إدارة المتجر والمحاسبة',
    metaPairs: [
      { label: 'مبيعات الفواتير', value: formatMoneyYer(summary.directSalesTotal) },
      { label: 'المرتجعات', value: formatMoneyYer(summary.salesReturnsTotal) },
      {
        label: 'تكلفة البضاعة المباعة (COGS)',
        value:
          summary.estimatedCogsForInvoices !== null
            ? formatMoneyYer(summary.estimatedCogsForInvoices)
            : 'غير مكتملة لبعض الأصناف',
      },
      {
        label: 'تقييم المخزون الحالي',
        value: products.length > 0 ? formatMoneyYer(inventoryValuationCost) : 'حسب سجل الجرد',
      },
    ],
    summaryBoxes: [
      { label: 'صافي مبيعات الأعمال', value: formatMoneyYer(netDirectSales), tone: 'emerald' },
      { label: 'المصروفات التشغيلية', value: formatMoneyYer(summary.expensesTotal), tone: 'rose' },
      { label: 'ذمم العملاء (لك)', value: formatMoneyYer(summary.directSalesReceivables), tone: 'amber' },
      { label: 'صافي مستحق المتجر من المنصة', value: formatMoneyYer(summary.platformOrdersMerchantNet), tone: 'emerald' },
    ],
    columns: [
      { key: 'section', label: 'البند المالي', weight: 3.0, align: 'right' },
      { key: 'details', label: 'التوضيح / الصافي', weight: 2.2, align: 'right' },
      { key: 'amount', label: 'المبلغ', weight: 1.5, align: 'left', isNumeric: true },
    ],
    rows: [
      { section: 'إجمالي فواتير البيع ونقطة البيع', details: `محصّل: ${formatMoneyYer(summary.directSalesCollected)}`, amount: formatMoneyYer(summary.directSalesTotal) },
      { section: 'إشعارات الدائن ومرتجعات البيع', details: 'تُطرح من المبيعات', amount: `- ${formatMoneyYer(summary.salesReturnsTotal)}` },
      { section: 'إجمالي المشتريات', details: `مدفوع: ${formatMoneyYer(summary.purchasesPaid)}`, amount: formatMoneyYer(summary.purchasesTotal) },
      { section: 'المصروفات التشغيلية', details: `${expenses.length} مصروف مسجل`, amount: formatMoneyYer(summary.expensesTotal) },
      { section: 'مبيعات متجر كنز الإلكتروني (قيمة البضاعة)', details: 'منفصلة عن رسوم التوصيل', amount: formatMoneyYer(summary.platformOrdersSubtotal) },
      { section: 'عمولة منصة كنز اليمن', details: 'مفصولة تدقيقياً', amount: `- ${formatMoneyYer(summary.platformOrdersCommission)}` },
      { section: 'رسوم التوصيل (خاصة بالكباتن/التوصيل)', details: 'لا تدخل في صافي التاجر', amount: formatMoneyYer(summary.platformOrdersDeliveryFees) },
      { section: 'صافي مستحق المتجر من طلبات المنصة', details: 'بعد خصم عمولة المنصة', amount: formatMoneyYer(summary.platformOrdersMerchantNet) },
      { section: 'مستحقات الموردين (عليك)', details: 'ذمم دائنة مفتوحة', amount: formatMoneyYer(summary.supplierPayables) },
    ],
    totals: [
      {
        label: 'صافي الفائض / التدفق التشغيلي المسجل',
        value: formatMoneyYer(summary.grossOperatingSurplusOrDeficit),
        highlight: true,
      },
    ],
    notes: summary.documentedGrossMarginNote,
  };
}

export function buildInventoryReportPdfSpec(
  store: Pick<StoreVendor, 'id' | 'name' | 'governorate' | 'district'>,
  products: ProductItem[],
  movements: StockMovement[]
): PdfDocumentSpec {
  const totalCostVal = products.reduce(
    (s, p) => s + Math.max(0, Math.round(p.stockQty ?? 0)) * Math.round(p.purchasePrice ?? p.price),
    0
  );
  const lowCount = products.filter(
    (p) => !p.isService && (p.stockQty ?? 0) <= (p.minStock ?? 5)
  ).length;

  return {
    id: `pdf-invrep-${store.id}-${Date.now()}`,
    fileName: `inventory-report-${store.id}.pdf`,
    kind: 'report',
    brandTitle: 'كنز اليمن · كنز أعمال',
    brandSubtitle: `${store.governorate} - ${store.district}`,
    title: 'تقرير جرد وتقييم المخزون الموحد',
    subtitle: `إجمالي الأصناف: ${products.length} · منخفضة المخزون: ${lowCount}`,
    docNumber: `INV-STK-${store.id.toUpperCase()}`,
    dateLabel: formatDateTimeAr(new Date().toISOString()),
    issuerName: store.name,
    recipientName: 'إدارة المخزون والمستودع',
    metaPairs: [
      { label: 'عدد الأصناف', value: `${products.length} صنف` },
      { label: 'أصناف تحت الحد الأدنى', value: `${lowCount} صنف` },
      { label: 'الحركات المخزنية المسجلة', value: `${movements.length} حركة` },
      { label: 'تقييم المخزون بالتكلفة', value: formatMoneyYer(totalCostVal) },
    ],
    columns: [
      { key: 'title', label: 'اسم الصنف', weight: 2.6, align: 'right' },
      { key: 'barcode', label: 'الباركود', weight: 1.4, align: 'center', isNumeric: true },
      { key: 'stock', label: 'الرصيد', weight: 1.0, align: 'center', isNumeric: true },
      { key: 'minStock', label: 'الحد الأدنى', weight: 0.9, align: 'center', isNumeric: true },
      { key: 'cost', label: 'سعر الشراء', weight: 1.2, align: 'left', isNumeric: true },
      { key: 'sale', label: 'سعر البيع', weight: 1.2, align: 'left', isNumeric: true },
    ],
    rows: products.map((p) => ({
      title: p.title,
      barcode: p.barcode || '—',
      stock: p.isService ? 'خدمة' : `${Math.round(p.stockQty ?? 0)} ${p.baseUnit || p.unitLabel}`,
      minStock: p.isService ? '—' : Math.round(p.minStock ?? 5),
      cost: formatMoneyYer(p.purchasePrice ?? 0),
      sale: formatMoneyYer(p.price),
    })),
    totals: [
      { label: 'القيمة الإجمالية للمخزون (بالتكلفة)', value: formatMoneyYer(totalCostVal), highlight: true },
    ],
  };
}

export function buildStocktakePdfSpec(
  store: Pick<StoreVendor, 'id' | 'name' | 'governorate' | 'district'>,
  session: StocktakeSession
): PdfDocumentSpec {
  const varianceCount = session.items.filter((i) => i.varianceQty !== 0).length;
  return {
    id: `pdf-stk-${session.id}`,
    fileName: `${session.sessionNumber}.pdf`,
    kind: 'report',
    brandTitle: 'كنز اليمن · كنز أعمال',
    brandSubtitle: `${store.governorate} - ${store.district}`,
    title: 'محضر جلسة جرد المخزون',
    subtitle: session.status === 'approved' ? 'معتمدة ومُرحّلة للمخزون' : 'مسودة قيد المراجعة',
    docNumber: session.sessionNumber,
    dateLabel: formatDateTimeAr(session.approvedAt || session.createdAt),
    issuerName: store.name,
    issuerSub: `أُعد بواسطة: ${session.createdByName}`,
    recipientName: session.approvedByName ? `المعتمد: ${session.approvedByName}` : 'بانتظار الاعتماد',
    metaPairs: [
      { label: 'عدد الأصناف المجرودة', value: `${session.items.length} صنف` },
      { label: 'أصناف بفارق جرد', value: `${varianceCount} صنف` },
      { label: 'الحالة', value: session.status === 'approved' ? 'معتمدة' : 'مسودة' },
      { label: 'تاريخ الاعتماد', value: session.approvedAt ? formatDateTimeAr(session.approvedAt) : '—' },
    ],
    columns: [
      { key: 'product', label: 'الصنف', weight: 2.5, align: 'right' },
      { key: 'recorded', label: 'الكمية الدفترية', weight: 1.1, align: 'center', isNumeric: true },
      { key: 'actual', label: 'الكمية الفعلية', weight: 1.1, align: 'center', isNumeric: true },
      { key: 'variance', label: 'الفارق', weight: 1.0, align: 'center', isNumeric: true },
      { key: 'reason', label: 'سبب التسوية', weight: 2.0, align: 'right' },
    ],
    rows: session.items.map((it) => ({
      product: `${it.productTitle} (${it.baseUnit})`,
      recorded: it.recordedQty,
      actual: it.actualQty,
      variance: `${it.varianceQty > 0 ? '+' : ''}${it.varianceQty}`,
      reason: it.reason || 'مطابق',
    })),
    notes: session.notes,
  };
}

export function buildContactStatementPdfSpec(
  store: Pick<StoreVendor, 'id' | 'name' | 'governorate' | 'district'>,
  contact: BusinessContact,
  storeInvoices: BusinessInvoice[]
): PdfDocumentSpec {
  const related = storeInvoices
    .filter((i) => i.contactId === contact.id || (i.contactPhone && i.contactPhone === contact.phone))
    .slice()
    .sort((a, b) => Date.parse(a.createdAt) - Date.parse(b.createdAt));

  let runningMinor = 0n;
  const ledgerRows: Record<string, string | number>[] = [];

  for (const inv of related) {
    const isSale = inv.invoiceType === 'sale';
    const isPurchase = inv.invoiceType === 'purchase';
    const isCn = inv.invoiceType === 'credit_note';
    const isRetPurch = inv.invoiceType === 'return_purchase';

    // Convention: Positive balance = receivable (they owe store), Negative balance = payable (store owes them)
    const docMinor = parseMoneyToMinor(inv.grandTotal);
    const paidMinor = parseMoneyToMinor(inv.paidAmount);
    if (isSale) {
      runningMinor += docMinor;
    } else if (isPurchase) {
      runningMinor -= docMinor;
    } else if (isCn) {
      runningMinor -= docMinor;
    } else if (isRetPurch) {
      runningMinor += docMinor;
    }

    ledgerRows.push({
      date: formatDateAr(inv.createdAt),
      ref: inv.invoiceNumber,
      desc: `${INVOICE_TYPE_AR[inv.invoiceType]} (${INVOICE_STATUS_AR[inv.status]})`,
      debit: isSale || isRetPurch ? formatMoneyYer(inv.grandTotal) : '—',
      credit: isPurchase || isCn ? formatMoneyYer(inv.grandTotal) : '—',
      balance: formatMoneyYer(minorToYerInt(runningMinor)),
    });

    // If payments recorded at creation or later:
    for (const pay of inv.payments) {
      const pMinor = parseMoneyToMinor(pay.amount);
      if (isSale) {
        runningMinor -= pMinor;
      } else if (isPurchase) {
        runningMinor += pMinor;
      }
      ledgerRows.push({
        date: formatDateAr(pay.createdAt),
        ref: pay.referenceCode || inv.invoiceNumber,
        desc: `سداد / تحصيل (${PAYMENT_METHOD_AR[pay.paymentMethod] || pay.paymentMethod})${pay.note ? ` · ${pay.note}` : ''}`,
        debit: isPurchase ? formatMoneyYer(pay.amount) : '—',
        credit: isSale ? formatMoneyYer(pay.amount) : '—',
        balance: formatMoneyYer(minorToYerInt(runningMinor)),
      });
    }
    if (inv.payments.length === 0 && paidMinor > 0n && (isSale || isPurchase)) {
      if (isSale) runningMinor -= paidMinor;
      else runningMinor += paidMinor;
      ledgerRows.push({
        date: formatDateAr(inv.createdAt),
        ref: inv.invoiceNumber,
        desc: `دفعة مقدمة عند الإصدار (${PAYMENT_METHOD_AR[inv.paymentMethod] || inv.paymentMethod})`,
        debit: isPurchase ? formatMoneyYer(inv.paidAmount) : '—',
        credit: isSale ? formatMoneyYer(inv.paidAmount) : '—',
        balance: formatMoneyYer(minorToYerInt(runningMinor)),
      });
    }
  }

  return {
    id: `pdf-stmt-cnt-${contact.id}`,
    fileName: `statement-${contact.name.replace(/\s+/g, '-')}.pdf`,
    kind: 'statement',
    brandTitle: 'كنز اليمن · كنز أعمال',
    brandSubtitle: `${store.governorate} - ${store.district}`,
    title: 'كشف حساب تفصيلي',
    subtitle:
      contact.contactType === 'supplier'
        ? 'كشف حساب مورد'
        : contact.contactType === 'both'
        ? 'كشف حساب عميل ومورد'
        : 'كشف حساب عميل',
    docNumber: `STMT-${contact.id.slice(-6).toUpperCase()}`,
    dateLabel: formatDateTimeAr(new Date().toISOString()),
    issuerName: store.name,
    recipientName: contact.name,
    recipientPhone: contact.phone,
    metaPairs: [
      { label: 'الشركة / المؤسسة', value: contact.companyName || '—' },
      { label: 'سقف الائتمان', value: contact.creditLimit ? formatMoneyYer(contact.creditLimit) : 'غير محدد' },
      { label: 'ذمة له علينا (مورد)', value: formatMoneyYer(contact.payableBalance) },
      { label: 'ذمة لنا عليه (عميل)', value: formatMoneyYer(contact.receivableBalance) },
    ],
    summaryBoxes: [
      { label: 'عدد المستندات المرتبطة', value: `${related.length}`, tone: 'default' },
      { label: 'مستحق لنا (مدين)', value: formatMoneyYer(contact.receivableBalance), tone: 'amber' },
      { label: 'مستحق له (دائن)', value: formatMoneyYer(contact.payableBalance), tone: 'rose' },
    ],
    columns: [
      { key: 'date', label: 'التاريخ', weight: 1.0, align: 'center', isNumeric: true },
      { key: 'ref', label: 'المرجع', weight: 1.1, align: 'center', isNumeric: true },
      { key: 'desc', label: 'البيان', weight: 2.5, align: 'right' },
      { key: 'debit', label: 'عليه (مدين)', weight: 1.2, align: 'left', isNumeric: true },
      { key: 'credit', label: 'له (دائن)', weight: 1.2, align: 'left', isNumeric: true },
      { key: 'balance', label: 'الرصيد التراكمي', weight: 1.3, align: 'left', isNumeric: true },
    ],
    rows: ledgerRows,
    totals: [
      { label: 'إجمالي الذمم المستحقة للمتجر', value: formatMoneyYer(contact.receivableBalance), highlight: contact.receivableBalance > 0 },
      { label: 'إجمالي المستحق للجهة', value: formatMoneyYer(contact.payableBalance), highlight: contact.payableBalance > 0 },
    ],
    notes: contact.notes,
    whatsappDefaultPhone: contact.phone,
  };
}

export function buildLedgerAccountStatementPdfSpec(
  store: Pick<StoreVendor, 'id' | 'name' | 'governorate' | 'district'>,
  account: StoreAccount,
  allEntries: StoreAccountEntry[]
): PdfDocumentSpec {
  const entries = allEntries
    .filter((e) => e.accountId === account.id)
    .slice()
    .sort((a, b) => Date.parse(a.createdAt) - Date.parse(b.createdAt));

  let debitTotal = 0n;
  let creditTotal = 0n;
  const rows = entries.map((e) => {
    const amtMinor = parseMoneyToMinor(e.amount);
    if (e.direction === 'debit') debitTotal += amtMinor;
    else creditTotal += amtMinor;
    return {
      date: formatDateTimeAr(e.createdAt),
      desc: e.description,
      actor: e.createdByName,
      debit: e.direction === 'debit' ? formatMoneyYer(e.amount) : '—',
      credit: e.direction === 'credit' ? formatMoneyYer(e.amount) : '—',
    };
  });

  return {
    id: `pdf-acc-${account.id}`,
    fileName: `account-${account.code}.pdf`,
    kind: 'statement',
    brandTitle: 'كنز اليمن · نظام الحسابات',
    brandSubtitle: `${store.governorate} - ${store.district}`,
    title: `كشف حساب: ${account.name}`,
    subtitle: `رمز الحساب المحاسبي: ${account.code}`,
    docNumber: `ACC-${account.code}`,
    dateLabel: formatDateTimeAr(new Date().toISOString()),
    issuerName: store.name,
    recipientName: `حساب ${account.code} — ${account.name}`,
    metaPairs: [
      { label: 'نوع الحساب', value: account.accountType },
      { label: 'عدد القيود', value: `${entries.length}` },
      { label: 'مجموع المدين', value: formatMoneyYer(minorToYerInt(debitTotal)) },
      { label: 'مجموع الدائن', value: formatMoneyYer(minorToYerInt(creditTotal)) },
    ],
    columns: [
      { key: 'date', label: 'التاريخ', weight: 1.3, align: 'center', isNumeric: true },
      { key: 'desc', label: 'البيان المحاسبي', weight: 2.8, align: 'right' },
      { key: 'actor', label: 'بواسطة', weight: 1.2, align: 'right' },
      { key: 'debit', label: 'مدين', weight: 1.2, align: 'left', isNumeric: true },
      { key: 'credit', label: 'دائن', weight: 1.2, align: 'left', isNumeric: true },
    ],
    rows,
    totals: [
      { label: 'الرصيد الحالي للحساب', value: formatMoneyYer(account.balance), highlight: true },
    ],
  };
}

export function buildStoreJournalPdfSpec(
  store: Pick<StoreVendor, 'id' | 'name' | 'governorate' | 'district'>,
  accounts: StoreAccount[],
  entries: StoreAccountEntry[]
): PdfDocumentSpec {
  return {
    id: `pdf-jrn-${store.id}`,
    fileName: `journal-${store.id}.pdf`,
    kind: 'report',
    brandTitle: 'كنز اليمن · دفتر القيود والأرصدة',
    brandSubtitle: `${store.governorate} - ${store.district}`,
    title: 'كشف دليل الحسابات ودفتر القيود اليومية',
    docNumber: `JRN-${store.id.toUpperCase()}`,
    dateLabel: formatDateTimeAr(new Date().toISOString()),
    issuerName: store.name,
    recipientName: 'إدارة المتجر',
    metaPairs: accounts.slice(0, 4).map((a) => ({
      label: `${a.code} ${a.name}`,
      value: formatMoneyYer(a.balance),
    })),
    columns: [
      { key: 'date', label: 'التاريخ', weight: 1.2, align: 'center', isNumeric: true },
      { key: 'account', label: 'الحساب', weight: 1.6, align: 'right' },
      { key: 'desc', label: 'البيان', weight: 2.4, align: 'right' },
      { key: 'dir', label: 'الاتجاه', weight: 0.8, align: 'center' },
      { key: 'amount', label: 'المبلغ', weight: 1.2, align: 'left', isNumeric: true },
    ],
    rows: entries.slice(0, 120).map((e) => ({
      date: formatDateTimeAr(e.createdAt),
      account: e.accountName,
      desc: e.description,
      dir: e.direction === 'debit' ? 'مدين' : 'دائن',
      amount: formatMoneyYer(e.amount),
    })),
  };
}

export function buildWalletStatementPdfSpec(
  user: Pick<PlatformUser, 'id' | 'name' | 'phone' | 'role' | 'walletBalance' | 'preferredWallet' | 'walletNumber' | 'governorate' | 'district'>,
  transactions: WalletTransaction[]
): PdfDocumentSpec {
  const userTxs = transactions
    .filter(
      (t) =>
        t.actorUserId === user.id ||
        t.targetUserId === user.id ||
        t.fromUser === user.name ||
        t.toUser === user.name
    )
    .slice()
    .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));

  const txTypeAr: Record<string, string> = {
    customer_payment: 'دفعة طلب عميل',
    order_commission: 'عمولة منصة',
    delivery_transfer: 'أجرة توصيل',
    merchant_payout: 'تحويل مستحق تاجر / مهني',
    driver_settlement: 'تصفية كابتن',
    wallet_topup: 'شحن / إيداع محفظة',
    order_refund: 'استرداد مبلغ',
  };

  return {
    id: `pdf-wal-${user.id}`,
    fileName: `wallet-statement-${user.phone}.pdf`,
    kind: 'statement',
    brandTitle: 'كنز اليمن · كشف حساب المحفظة',
    brandSubtitle: `${user.governorate} - ${user.district}`,
    title: 'كشف حساب المحفظة والحوالات المالية',
    subtitle: `محفظة ${PAYMENT_METHOD_AR[user.preferredWallet] || user.preferredWallet} (${user.walletNumber})`,
    docNumber: `WAL-${user.id.slice(-6).toUpperCase()}`,
    dateLabel: formatDateTimeAr(new Date().toISOString()),
    issuerName: 'منصة كنز اليمن المالية',
    recipientName: user.name,
    recipientPhone: user.phone,
    metaPairs: [
      { label: 'نوع الحساب', value: user.role },
      { label: 'الرصيد الحالي', value: formatMoneyYer(user.walletBalance) },
      { label: 'رقم المحفظة', value: user.walletNumber },
      { label: 'عدد الحركات', value: `${userTxs.length} حركة` },
    ],
    columns: [
      { key: 'date', label: 'التاريخ', weight: 1.2, align: 'center', isNumeric: true },
      { key: 'type', label: 'نوع العملية', weight: 1.5, align: 'right' },
      { key: 'party', label: 'من / إلى', weight: 1.8, align: 'right' },
      { key: 'ref', label: 'المرجع', weight: 1.2, align: 'center', isNumeric: true },
      { key: 'amount', label: 'المبلغ', weight: 1.2, align: 'left', isNumeric: true },
    ],
    rows: userTxs.map((t) => ({
      date: formatDateTimeAr(t.createdAt),
      type: txTypeAr[t.txType] || t.txType,
      party: `${t.fromUser} ← ${t.toUser}`,
      ref: t.referenceCode,
      amount: formatMoneyYer(t.amount),
    })),
    totals: [
      { label: 'الرصيد المتاح في المحفظة', value: formatMoneyYer(user.walletBalance), highlight: true },
    ],
    whatsappDefaultPhone: user.phone,
  };
}

export function buildDriverReportPdfSpec(
  driver: PlatformUser,
  orders: PlatformOrder[],
  transactions: WalletTransaction[]
): PdfDocumentSpec {
  const myOrders = orders.filter((o) => o.driverId === driver.id);
  const delivered = myOrders.filter((o) => o.status === 'delivered');
  const totalEarnings = delivered.reduce(
    (s, o) => s + (o.financials?.driverNetEarnings || 0),
    0
  );
  const codPending = delivered
    .filter((o) => o.paymentMethod === 'cod' && o.settlementStatus === 'pending')
    .reduce((s, o) => s + (o.financials?.totalCustomerPayable || 0), 0);

  return {
    id: `pdf-drv-${driver.id}`,
    fileName: `driver-report-${driver.phone}.pdf`,
    kind: 'report',
    brandTitle: 'كنز اليمن · كشوفات الكباتن',
    brandSubtitle: `${driver.governorate} - ${driver.district}`,
    title: 'تقرير رحلات وأرباح الكابتن وعهدة COD',
    subtitle: `المركبة: ${driver.vehicleType || 'دراجة / سيارة توصيل'}`,
    docNumber: `DRV-${driver.id.slice(-6).toUpperCase()}`,
    dateLabel: formatDateTimeAr(new Date().toISOString()),
    issuerName: 'إدارة أسطول كنز اليمن',
    recipientName: driver.name,
    recipientPhone: driver.phone,
    metaPairs: [
      { label: 'الرحلات المكتملة', value: `${delivered.length} رحلة` },
      { label: 'إجمالي أرباح التوصيل', value: formatMoneyYer(totalEarnings) },
      { label: 'عهدة COD للتسليم', value: formatMoneyYer(codPending) },
      { label: 'رصيد المحفظة', value: formatMoneyYer(driver.walletBalance) },
    ],
    columns: [
      { key: 'code', label: 'رقم التتبع', weight: 1.2, align: 'center', isNumeric: true },
      { key: 'route', label: 'المسار', weight: 2.3, align: 'right' },
      { key: 'pay', label: 'الدفع', weight: 1.0, align: 'center' },
      { key: 'status', label: 'الحالة', weight: 1.0, align: 'center' },
      { key: 'earning', label: 'صافي الكابتن', weight: 1.3, align: 'left', isNumeric: true },
    ],
    rows: myOrders.map((o) => ({
      code: o.trackingCode,
      route: `${o.pickupDistrict} ← ${o.dropoffDistrict}`,
      pay: o.paymentMethod === 'cod' ? 'COD' : 'إلكتروني',
      status: o.status === 'delivered' ? 'مسلم' : 'نشط',
      earning: formatMoneyYer(o.financials?.driverNetEarnings || 0),
    })),
    totals: [
      { label: 'إجمالي الأرباح المكتسبة', value: formatMoneyYer(totalEarnings), highlight: true },
      { label: 'عهدة نقدية مستحقة للتصفية', value: formatMoneyYer(codPending) },
      { label: 'حوالات مسجلة', value: `${transactions.filter((t) => t.actorUserId === driver.id || t.targetUserId === driver.id).length}` },
    ],
    whatsappDefaultPhone: driver.phone,
  };
}

export function buildAdminPlatformReportPdfSpec(
  orders: PlatformOrder[],
  transactions: WalletTransaction[],
  config: CommissionConfig,
  filterLabel?: string
): PdfDocumentSpec {
  const totalSales = orders.reduce((s, o) => s + (o.financials?.orderSubtotal || 0), 0);
  const totalDelivery = orders.reduce((s, o) => s + (o.financials?.deliveryFee || 0), 0);
  const totalRev = orders.reduce((s, o) => s + (o.financials?.totalPlatformRevenue || 0), 0);
  const codCustody = orders
    .filter((o) => o.status === 'delivered' && o.paymentMethod === 'cod' && o.settlementStatus === 'pending')
    .reduce((s, o) => s + (o.financials?.totalCustomerPayable || 0), 0);

  return {
    id: `pdf-admin-${Date.now()}`,
    fileName: `kanz-platform-report-${new Date().toISOString().slice(0, 10)}.pdf`,
    kind: 'report',
    brandTitle: 'كنز اليمن · الإدارة العليا والمالية',
    title: 'التقرير المالي الشامل للمنصة والعمولات والحوالات',
    subtitle: filterLabel || 'ملخص الحوالات والضمان المالي (Escrow)',
    docNumber: `ADM-${new Date().toISOString().slice(0, 10)}`,
    dateLabel: formatDateTimeAr(new Date().toISOString()),
    issuerName: 'إدارة منصة كنز اليمن',
    recipientName: 'المدير العام والمحاسبة المركزية',
    metaPairs: [
      { label: 'إجمالي مبيعات الطلبات', value: formatMoneyYer(totalSales) },
      { label: 'إجمالي أجور التوصيل', value: formatMoneyYer(totalDelivery) },
      { label: 'صافي عمولة كنز', value: formatMoneyYer(totalRev) },
      { label: 'عهدة COD لدى الكباتن', value: formatMoneyYer(codCustody) },
    ],
    columns: [
      { key: 'date', label: 'التاريخ', weight: 1.2, align: 'center', isNumeric: true },
      { key: 'party', label: 'من ← إلى', weight: 2.2, align: 'right' },
      { key: 'ref', label: 'المرجع', weight: 1.2, align: 'center', isNumeric: true },
      { key: 'status', label: 'الحالة', weight: 1.0, align: 'center' },
      { key: 'amount', label: 'المبلغ', weight: 1.2, align: 'left', isNumeric: true },
    ],
    rows: transactions.slice(0, 120).map((tx) => ({
      date: formatDateTimeAr(tx.createdAt),
      party: `${tx.fromUser} ← ${tx.toUser}`,
      ref: tx.referenceCode,
      status: tx.status,
      amount: formatMoneyYer(tx.amount),
    })),
    totals: [
      { label: 'إجمالي إيراد عمولات المنصة', value: formatMoneyYer(totalRev), highlight: true },
      { label: 'نسبة عمولة التجار', value: `${config.merchantCommissionPercent}%` },
    ],
    whatsappDefaultPhone: config.supportWhatsappNumber,
  };
}

export function buildInvoicesRegistryPdfSpec(
  store: Pick<StoreVendor, 'id' | 'name' | 'governorate' | 'district'>,
  invoices: BusinessInvoice[],
  filterLabel: string
): PdfDocumentSpec {
  const totalAmt = invoices.reduce((s, i) => s + i.grandTotal, 0);
  const totalDue = invoices.reduce((s, i) => s + i.dueAmount, 0);
  return {
    id: `pdf-invreg-${store.id}-${Date.now()}`,
    fileName: `invoices-${store.id}.pdf`,
    kind: 'report',
    brandTitle: 'كنز اليمن · كنز أعمال',
    brandSubtitle: `${store.governorate} - ${store.district}`,
    title: 'كشف وسجل الفواتير',
    subtitle: `التصفية: ${filterLabel}`,
    docNumber: `REG-${store.id.toUpperCase()}`,
    dateLabel: formatDateTimeAr(new Date().toISOString()),
    issuerName: store.name,
    recipientName: 'إدارة المبيعات والمشتريات',
    metaPairs: [
      { label: 'عدد الفواتير', value: `${invoices.length}` },
      { label: 'إجمالي القيمة', value: formatMoneyYer(totalAmt) },
      { label: 'المتبقي (الذمم)', value: formatMoneyYer(totalDue) },
    ],
    columns: [
      { key: 'num', label: 'رقم الفاتورة', weight: 1.2, align: 'center', isNumeric: true },
      { key: 'type', label: 'النوع', weight: 1.1, align: 'center' },
      { key: 'contact', label: 'الطرف', weight: 2.0, align: 'right' },
      { key: 'status', label: 'الحالة', weight: 1.1, align: 'center' },
      { key: 'total', label: 'الإجمالي', weight: 1.2, align: 'left', isNumeric: true },
      { key: 'due', label: 'المتبقي', weight: 1.2, align: 'left', isNumeric: true },
    ],
    rows: invoices.slice(0, 120).map((inv) => ({
      num: inv.invoiceNumber,
      type: INVOICE_TYPE_AR[inv.invoiceType],
      contact: inv.contactName,
      status: INVOICE_STATUS_AR[inv.status],
      total: formatMoneyYer(inv.grandTotal),
      due: formatMoneyYer(inv.dueAmount),
    })),
    totals: [
      { label: 'إجمالي الفواتير المفلترة', value: formatMoneyYer(totalAmt), highlight: true },
      { label: 'إجمالي المتبقي غير المسدد', value: formatMoneyYer(totalDue) },
    ],
    metadata: {
      storeId: store.id,
      totalAmount: totalAmt,
    },
  };
}

export function buildStoreTrialBalancePdfSpec(
  store: Pick<StoreVendor, 'id' | 'name' | 'governorate' | 'district'>,
  trial: TrialBalanceReport
): PdfDocumentSpec {
  const typeAr: Record<StoreAccount['accountType'], string> = {
    asset: 'أصول',
    liability: 'التزامات',
    equity: 'حقوق ملكية',
    revenue: 'إيرادات',
    expense: 'مصروفات',
  };
  return {
    id: `pdf-tb-${store.id}-${Date.now()}`,
    fileName: `trial-balance-${store.id}.pdf`,
    kind: 'report',
    brandTitle: 'كنز اليمن · نظام المحاسبة المزدوجة',
    brandSubtitle: `${store.governorate} - ${store.district}`,
    title: 'ميزان المراجعة بالأرصدة والحركات',
    subtitle: trial.isBalanced
      ? `ميزان متوازن تدقيقياً (${trial.entryCount} قيد)`
      : `تنبيه فرق بقيمة ${formatMoneyYer(trial.difference)}`,
    docNumber: `TB-${store.id.toUpperCase()}`,
    dateLabel: formatDateTimeAr(new Date().toISOString()),
    issuerName: store.name,
    recipientName: 'إدارة المتجر والمحاسبة المركزية',
    metaPairs: [
      { label: 'مجموع المدين', value: formatMoneyYer(trial.totalDebits) },
      { label: 'مجموع الدائن', value: formatMoneyYer(trial.totalCredits) },
      { label: 'الفارق', value: formatMoneyYer(trial.difference) },
      { label: 'حالة التوازن', value: trial.isBalanced ? 'متوازن 100%' : 'يوجد فارق' },
    ],
    summaryBoxes: [
      { label: 'إجمالي المدين', value: formatMoneyYer(trial.totalDebits), tone: 'emerald' },
      { label: 'إجمالي الدائن', value: formatMoneyYer(trial.totalCredits), tone: 'emerald' },
      { label: 'عدد الحسابات', value: `${trial.rows.length}`, tone: 'default' },
      { label: 'التطابق', value: trial.isBalanced ? 'متطابق' : 'غير متطابق', tone: trial.isBalanced ? 'emerald' : 'rose' },
    ],
    columns: [
      { key: 'code', label: 'الرمز', weight: 0.8, align: 'center', isNumeric: true },
      { key: 'name', label: 'الحساب', weight: 2.3, align: 'right' },
      { key: 'type', label: 'التصنيف', weight: 1.0, align: 'center' },
      { key: 'debit', label: 'حركة مدين', weight: 1.2, align: 'left', isNumeric: true },
      { key: 'credit', label: 'حركة دائن', weight: 1.2, align: 'left', isNumeric: true },
      { key: 'balance', label: 'الرصيد الحالي', weight: 1.3, align: 'left', isNumeric: true },
    ],
    rows: trial.rows.map((r) => ({
      code: r.code,
      name: r.name,
      type: typeAr[r.accountType] || r.accountType,
      debit: formatMoneyYer(r.debitTotal),
      credit: formatMoneyYer(r.creditTotal),
      balance: formatMoneyYer(r.closingBalance),
    })),
    totals: [
      { label: 'مجموع الحركات المدينة', value: formatMoneyYer(trial.totalDebits) },
      { label: 'مجموع الحركات الدائنة', value: formatMoneyYer(trial.totalCredits), highlight: true },
    ],
    metadata: {
      storeId: store.id,
      totalAmount: trial.totalDebits,
    },
  };
}

export function buildMerchantSalesReportPdfSpec(
  store: Pick<StoreVendor, 'id' | 'name' | 'governorate' | 'district'>,
  orders: PlatformOrder[],
  products: ProductItem[]
): PdfDocumentSpec {
  const validOrders = orders.filter((o) => o.status !== 'cancelled');
  const gross = validOrders.reduce((s, o) => s + (o.financials?.orderSubtotal || 0), 0);
  const comm = validOrders.reduce((s, o) => s + (o.financials?.platformOrderCommission || 0), 0);
  const net = validOrders.reduce((s, o) => s + (o.financials?.merchantNetPayout || 0), 0);
  return {
    id: `pdf-mer-${store.id}-${Date.now()}`,
    fileName: `merchant-report-${store.id}.pdf`,
    kind: 'report',
    brandTitle: 'كنز اليمن · تقارير التجار',
    brandSubtitle: `${store.governorate} - ${store.district}`,
    title: 'تقرير مبيعات وطلبات المتجر',
    subtitle: `إجمالي المنتجات المسجلة: ${products.length} · الطلبات النشطة والمكتملة: ${validOrders.length}`,
    docNumber: `MER-${store.id.toUpperCase()}`,
    dateLabel: formatDateTimeAr(new Date().toISOString()),
    issuerName: store.name,
    recipientName: 'إدارة المتجر ومنصة كنز اليمن',
    metaPairs: [
      { label: 'عدد الطلبات', value: `${validOrders.length}` },
      { label: 'إجمالي المبيعات', value: formatMoneyYer(gross) },
      { label: 'عمولة المنصة', value: formatMoneyYer(comm) },
      { label: 'صافي مستحق المتجر', value: formatMoneyYer(net) },
    ],
    summaryBoxes: [
      { label: 'إجمالي المبيعات', value: formatMoneyYer(gross), tone: 'default' },
      { label: 'عمولة المنصة', value: formatMoneyYer(comm), tone: 'rose' },
      { label: 'صافي التاجر', value: formatMoneyYer(net), tone: 'emerald' },
    ],
    columns: [
      { key: 'code', label: 'رقم الطلب', weight: 1.2, align: 'center', isNumeric: true },
      { key: 'customer', label: 'العميل', weight: 1.8, align: 'right' },
      { key: 'status', label: 'الحالة', weight: 1.0, align: 'center' },
      { key: 'sub', label: 'المبيعات', weight: 1.2, align: 'left', isNumeric: true },
      { key: 'net', label: 'صافي المتجر', weight: 1.2, align: 'left', isNumeric: true },
    ],
    rows: validOrders.slice(0, 120).map((o) => ({
      code: o.trackingCode,
      customer: o.customerName,
      status: o.status === 'delivered' ? 'تم التسليم' : o.status,
      sub: formatMoneyYer(o.financials?.orderSubtotal || 0),
      net: formatMoneyYer(o.financials?.merchantNetPayout || 0),
    })),
    totals: [
      { label: 'صافي المستحق للمتجر', value: formatMoneyYer(net), highlight: true },
    ],
    metadata: {
      storeId: store.id,
      totalAmount: net,
    },
  };
}

export function buildCraftServicesReportPdfSpec(
  store: Pick<StoreVendor, 'id' | 'name' | 'governorate' | 'district'>,
  services: ProductItem[],
  quotes: CraftQuote[],
  orders: PlatformOrder[]
): PdfDocumentSpec {
  const activeOrders = orders.filter((o) => o.status !== 'cancelled');
  const net = activeOrders.reduce((s, o) => s + (o.financials?.merchantNetPayout || 0), 0);
  return {
    id: `pdf-crft-${store.id}-${Date.now()}`,
    fileName: `craftsman-report-${store.id}.pdf`,
    kind: 'report',
    brandTitle: 'كنز اليمن · تقارير أصحاب المهن',
    brandSubtitle: `${store.governorate} - ${store.district}`,
    title: 'تقرير باقات الخدمات وطلبات التسعير والأعمال',
    subtitle: `الباقات: ${services.length} · طلبات التسعير: ${quotes.length} · الطلبات المفعلة: ${activeOrders.length}`,
    docNumber: `CRFT-${store.id.toUpperCase()}`,
    dateLabel: formatDateTimeAr(new Date().toISOString()),
    issuerName: store.name,
    recipientName: 'حساب المهني / إدارة كنز اليمن',
    metaPairs: [
      { label: 'عدد الباقات', value: `${services.length}` },
      { label: 'طلبات التسعير', value: `${quotes.length}` },
      { label: 'أوامر العمل', value: `${activeOrders.length}` },
      { label: 'صافي العائد', value: formatMoneyYer(net) },
    ],
    columns: [
      { key: 'title', label: 'الخدمة / الطلب', weight: 2.5, align: 'right' },
      { key: 'unit', label: 'الوحدة', weight: 1.0, align: 'center' },
      { key: 'duration', label: 'المدة المقدرة', weight: 1.0, align: 'center', isNumeric: true },
      { key: 'price', label: 'السعر المعتمد', weight: 1.3, align: 'left', isNumeric: true },
    ],
    rows: services.map((s) => ({
      title: s.title,
      unit: s.unitLabel,
      duration: s.estimatedDurationMinutes ? `${s.estimatedDurationMinutes} د` : '—',
      price: formatMoneyYer(s.price),
    })),
    totals: [
      { label: 'إجمالي صافي مستحقات الأعمال', value: formatMoneyYer(net), highlight: true },
    ],
    metadata: {
      storeId: store.id,
      totalAmount: net,
    },
  };
}

export function buildCustomerOrdersSummaryPdfSpec(
  user: Pick<PlatformUser, 'id' | 'name' | 'phone' | 'governorate' | 'district'>,
  orders: PlatformOrder[]
): PdfDocumentSpec {
  const totalSpent = orders
    .filter((o) => o.status !== 'cancelled')
    .reduce((s, o) => s + (o.financials?.totalCustomerPayable || 0), 0);
  return {
    id: `pdf-cust-${user.id}-${Date.now()}`,
    fileName: `customer-orders-${user.phone}.pdf`,
    kind: 'statement',
    brandTitle: 'كنز اليمن · كشف مشتريات وطلبات العميل',
    brandSubtitle: `${user.governorate} - ${user.district}`,
    title: 'كشف طلبات ومشتريات العميل',
    docNumber: `CUST-${user.id.slice(-6).toUpperCase()}`,
    dateLabel: formatDateTimeAr(new Date().toISOString()),
    issuerName: 'منصة كنز اليمن',
    recipientName: user.name,
    recipientPhone: user.phone,
    metaPairs: [
      { label: 'عدد الطلبات', value: `${orders.length}` },
      { label: 'إجمالي المشتريات', value: formatMoneyYer(totalSpent) },
    ],
    columns: [
      { key: 'code', label: 'رقم التتبع', weight: 1.2, align: 'center', isNumeric: true },
      { key: 'store', label: 'المتجر / المهني', weight: 2.0, align: 'right' },
      { key: 'status', label: 'الحالة', weight: 1.1, align: 'center' },
      { key: 'total', label: 'الإجمالي', weight: 1.3, align: 'left', isNumeric: true },
    ],
    rows: orders.slice(0, 100).map((o) => ({
      code: o.trackingCode,
      store: o.storeName,
      status: o.status,
      total: formatMoneyYer(o.financials?.totalCustomerPayable || 0),
    })),
    totals: [
      { label: 'إجمالي قيمة الطلبات غير الملغاة', value: formatMoneyYer(totalSpent), highlight: true },
    ],
    whatsappDefaultPhone: user.phone,
    metadata: {
      totalAmount: totalSpent,
    },
  };
}

export function buildVoucherPdfSpec(params: {
  store: StoreVendor;
  voucherType: 'receipt' | 'payment';
  voucherNumber: string;
  partyName: string;
  amount: number;
  paymentMethod: string;
  contraAccountName: string;
  description: string;
  referenceCode?: string;
  actorName: string;
  createdAt: string;
}): PdfDocumentSpec {
  const isReceipt = params.voucherType === 'receipt';
  const title = isReceipt ? 'سند توريد نقدي / بنكي (قبض)' : 'سند سحب نقدي / بنكي (صرف)';
  return {
    id: `pdf-vch-${params.voucherNumber}-${Date.now()}`,
    fileName: `${isReceipt ? 'receipt-voucher' : 'payment-voucher'}-${params.voucherNumber}.pdf`,
    kind: 'statement',
    brandTitle: `كنز أعمال · متجر ${params.store.name}`,
    brandSubtitle: `${params.store.governorate} - ${params.store.district}`,
    title,
    subtitle: isReceipt ? 'إشعار استلام وتوريد مالي رسمي' : 'إشعار صرف وسحب مالي رسمي',
    docNumber: params.voucherNumber,
    dateLabel: formatDateTimeAr(params.createdAt),
    issuerName: params.store.name,
    issuerSub: `المسؤول: ${params.actorName}`,
    recipientName: params.partyName,
    metaPairs: [
      { label: 'نوع السند', value: isReceipt ? 'سند توريد (قبض)' : 'سند سحب (صرف)' },
      { label: isReceipt ? 'استلمنا من' : 'صرفنا إلى', value: params.partyName },
      { label: 'طريقة الدفع / الصندوق', value: params.paymentMethod },
      { label: 'الحساب المقابل', value: params.contraAccountName },
      ...(params.referenceCode ? [{ label: 'رقم المرجع', value: params.referenceCode }] : []),
    ],
    summaryBoxes: [
      {
        label: 'المبلغ الإجمالي للسند',
        value: formatMoneyYer(params.amount),
        tone: isReceipt ? 'emerald' : 'amber',
      },
    ],
    columns: [
      { key: 'item', label: 'البيان والتفاصيل', weight: 3.5, align: 'right' },
      { key: 'amount', label: 'المبلغ', weight: 1.5, align: 'left', isNumeric: true },
    ],
    rows: [
      {
        item: params.description,
        amount: formatMoneyYer(params.amount),
      },
    ],
    totals: [
      {
        label: isReceipt ? 'إجمالي المبلغ المقبوض' : 'إجمالي المبلغ المصروف',
        value: formatMoneyYer(params.amount),
        highlight: true,
      },
    ],
    notes: `تم تقييد هذا السند في دليل حسابات متجر ${params.store.name} وسجل التدقيق المحاسبي الموحد.`,
    footerNote: 'كنز أعمال · منصة كنز اليمن للتجارة والخدمات المتكاملة',
    metadata: {
      storeId: params.store.id,
      totalAmount: params.amount,
    },
  };
}


