import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { PDFDocument, StandardFonts, rgb } from 'pdf-lib';

const OUT_DIR = path.resolve('public/samples');
fs.mkdirSync(OUT_DIR, { recursive: true });

// ---------------------------------------------------------------------------
// 1. Pure-JS PNG generator with smooth vector-stroke sans-serif glyphs + scan noise
//    Produces realistic scanned paper invoices that Tesseract OCR reads accurately
//    while still testing skew, paper fold lines, speckle, and O/0 lookalikes.
// ---------------------------------------------------------------------------
const VECTOR_GLYPHS = {
  ' ': [],
  '.': [[[4.5, 13], [5.5, 13]]],
  ',': [[[5, 12.5], [4, 14.2]]],
  ':': [[[5, 4.5], [5, 5.2]], [[5, 11.5], [5, 12.2]]],
  '-': [[[2, 7.5], [8, 7.5]]],
  '/': [[[8, 1], [2, 13]]],
  '(': [[[7, 1], [4, 4.5], [4, 9.5], [7, 13]]],
  ')': [[[3, 1], [6, 4.5], [6, 9.5], [3, 13]]],
  '%': [[[2, 13], [8, 1]], [[2.5, 1.5], [4, 3], [2.5, 4.5], [1, 3], [2.5, 1.5]], [[7.5, 9.5], [9, 11], [7.5, 12.5], [6, 11], [7.5, 9.5]]],
  '&': [[[8, 13], [2.5, 6], [2.5, 2.5], [4.5, 1], [6.5, 2.5], [2, 8.5], [2, 11.5], [4.5, 13], [8, 9]]],
  '£': [[[8, 2.5], [6, 1], [3.5, 2], [3.5, 13]], [[1.5, 13], [8.5, 13]], [[2, 7.5], [7, 7.5]]],
  '0': [[[5, 1], [8, 3], [8, 11], [5, 13], [2, 11], [2, 3], [5, 1]]],
  '1': [[[3, 3.5], [5.5, 1], [5.5, 13]], [[2.5, 13], [8.5, 13]]],
  '2': [[[2, 3.5], [4, 1], [7, 1], [8.5, 3.5], [8, 6.5], [2, 13], [8.5, 13]]],
  '3': [[[2, 2.5], [4.5, 1], [7.5, 2.5], [7.5, 5.5], [4.5, 7], [7.5, 8.5], [7.5, 11.5], [4.5, 13], [2, 11.5]]],
  '4': [[[7, 13], [7, 1], [1.5, 9], [8.5, 9]]],
  '5': [[[8, 1], [2.5, 1], [2.5, 6.5], [6.5, 6.5], [8.5, 8.5], [8.5, 11.5], [5.5, 13], [2, 11.5]]],
  '6': [[[7.5, 2], [5, 1], [2, 3.5], [2, 11], [4.5, 13], [7.5, 11], [7.5, 8], [4.5, 6.5], [2, 8]]],
  '7': [[[2, 1], [8.5, 1], [4, 13]]],
  '8': [[[5, 7], [2.5, 5], [2.5, 2.5], [5, 1], [7.5, 2.5], [7.5, 5], [5, 7], [2, 9], [2, 11.5], [5, 13], [8, 11.5], [8, 9], [5, 7]]],
  '9': [[[8, 6], [5, 7.5], [2, 5.5], [2, 2.5], [5, 1], [8, 3], [8, 11], [5, 13], [2.5, 12]]],
  A: [[[1.5, 13], [5, 1], [8.5, 13]], [[2.7, 9], [7.3, 9]]],
  B: [[[2, 13], [2, 1], [6.5, 1], [8, 2.5], [8, 5.5], [6.5, 7], [2, 7]], [[6.5, 7], [8.5, 8.5], [8.5, 11.5], [6.5, 13], [2, 13]]],
  C: [[[8.5, 3], [6, 1], [3.5, 1.5], [1.8, 4], [1.8, 10], [3.5, 12.5], [6, 13], [8.5, 11]]],
  D: [[[2, 13], [2, 1], [5.8, 1], [8.2, 3.5], [8.2, 10.5], [5.8, 13], [2, 13]]],
  E: [[[8, 1], [2, 1], [2, 13], [8, 13]], [[2, 7], [7, 7]]],
  F: [[[8, 1], [2, 1], [2, 13]], [[2, 7], [7, 7]]],
  G: [[[8.5, 3], [6, 1], [3.5, 1.5], [1.8, 4], [1.8, 10], [3.5, 12.5], [6.5, 13], [8.5, 11], [8.5, 7.5], [5.5, 7.5]]],
  H: [[[2, 1], [2, 13]], [[8, 1], [8, 13]], [[2, 7], [8, 7]]],
  I: [[[3, 1], [7, 1]], [[5, 1], [5, 13]], [[3, 13], [7, 13]]],
  J: [[[7.5, 1], [7.5, 10.5], [5.5, 13], [3, 12.5], [2, 10.5]]],
  K: [[[2, 1], [2, 13]], [[8.5, 1], [2, 7.5], [8.5, 13]]],
  L: [[[2, 1], [2, 13], [8.5, 13]]],
  M: [[[1.5, 13], [1.5, 1], [5, 8], [8.5, 1], [8.5, 13]]],
  N: [[[2, 13], [2, 1], [8, 13], [8, 1]]],
  O: [[[5, 1], [8.2, 3.5], [8.2, 10.5], [5, 13], [1.8, 10.5], [1.8, 3.5], [5, 1]]],
  P: [[[2, 13], [2, 1], [6.5, 1], [8.5, 2.8], [8.5, 5.5], [6.5, 7.3], [2, 7.3]]],
  Q: [[[5, 1], [8.2, 3.5], [8.2, 10.5], [5, 13], [1.8, 10.5], [1.8, 3.5], [5, 1]], [[5.5, 9.5], [8.8, 13.5]]],
  R: [[[2, 13], [2, 1], [6.5, 1], [8.5, 2.8], [8.5, 5.5], [6.5, 7.3], [2, 7.3]], [[5.5, 7.3], [8.5, 13]]],
  S: [[[8, 2.5], [5.5, 1], [2.5, 2.2], [2.5, 5.2], [7.5, 8], [8, 11], [5, 13], [2, 11.5]]],
  T: [[[1, 1], [9, 1]], [[5, 1], [5, 13]]],
  U: [[[2, 1], [2, 10.5], [4.5, 13], [5.5, 13], [8, 10.5], [8, 1]]],
  V: [[[1.5, 1], [5, 13], [8.5, 1]]],
  W: [[[1, 1], [3, 13], [5, 5], [7, 13], [9, 1]]],
  X: [[[1.5, 1], [8.5, 13]], [[8.5, 1], [1.5, 13]]],
  Y: [[[1.5, 1], [5, 7], [8.5, 1]], [[5, 7], [5, 13]]],
  Z: [[[1.5, 1], [8.5, 1], [1.5, 13], [8.5, 13]]],
};

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c ^= buf[i];
    for (let k = 0; k < 8; k++) {
      c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
  }
  return (c ^ 0xffffffff) >>> 0;
}

function pngChunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const typeBuf = Buffer.from(type, 'ascii');
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])), 0);
  return Buffer.concat([len, typeBuf, data, crcBuf]);
}

function encodeGrayscalePng(width, height, pixels) {
  const signature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8;
  ihdr[9] = 0;
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  const raw = Buffer.alloc((width + 1) * height);
  for (let y = 0; y < height; y++) {
    const rowStart = y * (width + 1);
    raw[rowStart] = 0;
    pixels.copy(raw, rowStart + 1, y * width, (y + 1) * width);
  }

  const idat = zlib.deflateSync(raw, { level: 6 });
  return Buffer.concat([
    signature,
    pngChunk('IHDR', ihdr),
    pngChunk('IDAT', idat),
    pngChunk('IEND', Buffer.alloc(0)),
  ]);
}

function drawAntiAliasedSegment(buf, width, height, x0, y0, x1, y1, radius, darkness) {
  const minX = Math.max(0, Math.floor(Math.min(x0, x1) - radius - 1));
  const maxX = Math.min(width - 1, Math.ceil(Math.max(x0, x1) + radius + 1));
  const minY = Math.max(0, Math.floor(Math.min(y0, y1) - radius - 1));
  const maxY = Math.min(height - 1, Math.ceil(Math.max(y0, y1) + radius + 1));

  const dx = x1 - x0;
  const dy = y1 - y0;
  const lenSq = dx * dx + dy * dy;

  for (let y = minY; y <= maxY; y++) {
    for (let x = minX; x <= maxX; x++) {
      let t = 0;
      if (lenSq > 0) {
        t = ((x - x0) * dx + (y - y0) * dy) / lenSq;
        if (t < 0) t = 0;
        else if (t > 1) t = 1;
      }
      const px = x0 + t * dx;
      const py = y0 + t * dy;
      const dist = Math.hypot(x - px, y - py);
      if (dist <= radius + 0.8) {
        const cov = Math.max(0, Math.min(1, radius + 0.8 - dist));
        const idx = y * width + x;
        const target = Math.round(buf[idx] * (1 - cov) + darkness * cov);
        if (target < buf[idx]) buf[idx] = target;
      }
    }
  }
}

function renderScannedInvoicePng(lines, { skewRad = 0.006, noiseDensity = 0.004 } = {}) {
  const width = 1820;
  const height = 1600;
  const src = Buffer.alloc(width * height, 250);

  for (let x = 0; x < width; x++) {
    src[540 * width + x] = 234;
    src[1080 * width + x] = 236;
  }

  const charScale = 2.6;
  const advance = 11.2 * charScale;
  const strokeRadius = 1.65;

  const drawText = (text, startX, startY, darkness = 16) => {
    const upper = text.toUpperCase();
    for (let i = 0; i < upper.length; i++) {
      const strokes = VECTOR_GLYPHS[upper[i]] ?? [];
      const gx = startX + i * advance;
      for (const poly of strokes) {
        for (let p = 0; p < poly.length - 1; p++) {
          drawAntiAliasedSegment(
            src,
            width,
            height,
            gx + poly[p][0] * charScale,
            startY + poly[p][1] * charScale,
            gx + poly[p + 1][0] * charScale,
            startY + poly[p + 1][1] * charScale,
            strokeRadius,
            darkness
          );
        }
      }
    }
  };

  lines.forEach((line, idx) => {
    if (!line) return;
    drawText(line, 70, 90 + idx * 62, idx === 0 ? 8 : 16);
  });

  const dst = Buffer.alloc(width * height, 248);
  const cx = width / 2;
  const cy = height / 2;
  const cos = Math.cos(skewRad);
  const sin = Math.sin(skewRad);

  let seed = 133742;
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const dx = x - cx;
      const dy = y - cy;
      const fx = cx + dx * cos + dy * sin;
      const fy = cy - dx * sin + dy * cos;
      const sx = Math.floor(fx);
      const sy = Math.floor(fy);
      let val = 247;
      if (sx >= 0 && sx < width - 1 && sy >= 0 && sy < height - 1) {
        const tx = fx - sx;
        const ty = fy - sy;
        const p00 = src[sy * width + sx];
        const p10 = src[sy * width + sx + 1];
        const p01 = src[(sy + 1) * width + sx];
        const p11 = src[(sy + 1) * width + sx + 1];
        val = Math.round(
          p00 * (1 - tx) * (1 - ty) +
            p10 * tx * (1 - ty) +
            p01 * (1 - tx) * ty +
            p11 * tx * ty
        );
      }
      const r = rand();
      if (r < noiseDensity * 0.35) val = Math.max(70, val - 75);
      else if (r < noiseDensity) val = Math.min(255, val + 10);
      dst[y * width + x] = val;
    }
  }

  return encodeGrayscalePng(width, height, dst);
}

// ---------------------------------------------------------------------------
// 2. Clean & Messy PDF Generator using pdf-lib
// ---------------------------------------------------------------------------
async function createInvoicePdf(outPath, spec) {
  const pdfDoc = await PDFDocument.create();
  const page = pdfDoc.addPage([595, 842]);
  const font = await pdfDoc.embedFont(StandardFonts.Helvetica);
  const bold = await pdfDoc.embedFont(StandardFonts.HelveticaBold);

  let y = 790;
  const draw = (text, x, size = 10, isBold = false, color = rgb(0.1, 0.12, 0.16)) => {
    page.drawText(text, { x, y, size, font: isBold ? bold : font, color });
  };

  draw(spec.vendor, 50, 16, true, rgb(0.06, 0.22, 0.42));
  draw(spec.docTitle || 'TAX INVOICE', 410, 16, true);
  y -= 18;
  draw(spec.vendorAddress || 'Supplier VAT Reg: ' + (spec.vatNumber || 'GB 412883910'), 50, 9.5);
  y -= 28;

  draw(`Bill To: Westborough City Council - Accounts Payable`, 50, 10, true);
  draw(`Invoice No: ${spec.invoiceNumber}`, 360, 10, true);
  y -= 15;
  draw(`Invoice Date: ${spec.invoiceDate}`, 360, 10);
  if (spec.poNumber) {
    draw(`PO Number: ${spec.poNumber}`, 50, 10, true);
  } else {
    draw(`PO Number: (Not Quoted)`, 50, 10, false, rgb(0.55, 0.25, 0.1));
  }
  y -= 15;
  if (spec.dueDate) {
    draw(`Due Date: ${spec.dueDate}`, 360, 10);
  }
  if (spec.terms) {
    draw(`Terms: ${spec.terms}`, 50, 9.5);
  }

  y -= 30;
  page.drawLine({ start: { x: 50, y: y + 12 }, end: { x: 545, y: y + 12 }, thickness: 1, color: rgb(0.75, 0.78, 0.82) });
  draw('Description', 50, 9.5, true);
  draw('Qty', 310, 9.5, true);
  draw('Unit Price', 370, 9.5, true);
  draw('VAT', 440, 9.5, true);
  draw('Line Total', 485, 9.5, true);
  y -= 10;
  page.drawLine({ start: { x: 50, y }, end: { x: 545, y }, thickness: 1, color: rgb(0.75, 0.78, 0.82) });
  y -= 18;

  for (const item of spec.items) {
    draw(item.description, 50, 9.5);
    draw(String(item.qty), 310, 9.5);
    draw(`£${item.unitPrice.toFixed(2)}`, 370, 9.5);
    draw(`${item.vatRate}%`, 440, 9.5);
    draw(`£${item.lineTotal.toFixed(2)}`, 485, 9.5);
    y -= 18;
  }

  y -= 16;
  page.drawLine({ start: { x: 340, y: y + 10 }, end: { x: 545, y: y + 10 }, thickness: 0.8, color: rgb(0.8, 0.8, 0.8) });
  draw(`Subtotal:`, 370, 10);
  draw(spec.subtotalStr, 485, 10);
  y -= 16;
  draw(`VAT Total:`, 370, 10);
  draw(spec.vatStr, 485, 10);
  y -= 18;
  draw(`Grand Total:`, 370, 11.5, true);
  draw(spec.grandTotalStr, 485, 11.5, true);

  if (spec.footerNote) {
    y -= 42;
    draw(spec.footerNote, 50, 9, false, rgb(0.35, 0.38, 0.42));
  }

  const bytes = await pdfDoc.save();
  fs.writeFileSync(outPath, bytes);
}

async function main() {
  // 1. Clean invoice (passes all checks)
  await createInvoicePdf(path.join(OUT_DIR, '01-clean-facilities-invoice.pdf'), {
    vendor: 'Oakwood Timber & Fencing Ltd',
    vatNumber: 'GB 774120933',
    invoiceNumber: 'INV-2026-3310',
    poNumber: 'PO-77412',
    invoiceDate: '12/12/2026',
    dueDate: '11/01/2027',
    terms: 'Net 30 Days',
    items: [
      { description: 'Park Perimeter Post & Rail Pack', qty: 10, unitPrice: 85.0, vatRate: 20, lineTotal: 850.0 },
      { description: 'Galvanised Gate Hardware Set', qty: 4, unitPrice: 62.5, vatRate: 20, lineTotal: 250.0 },
    ],
    subtotalStr: '£1100.00',
    vatStr: '£220.00',
    grandTotalStr: '£1320.00',
    footerNote: 'Thank you for your business. Remit via BACS to Oakwood Timber & Fencing Ltd.',
  });

  // 2. Messy scanned PNG (skewed + speckle noise)
  const messyScanPng = renderScannedInvoicePng(
    [
      'SEVERN VALLEY SURFACING LTD',
      'TAX INVOICE',
      'INVOICE NO: SVS-2026-091',
      'INVOICE DATE: 10/12/2026',
      'DUE DATE: 09/01/2027',
      'PO NUMBER: PO-88301',
      'VAT REG: GB 551029384',
      '',
      'POTHOLE COLD PATCH 25KG   20   35.00   20%   700.00',
      'TRAFFIC CONE HIRE PACK     2  175.00   20%   350.00',
      '',
      'SUBTOTAL: 1050.00',
      'VAT TOTAL: 210.00',
      'GRAND TOTAL: 1260.00',
    ],
    { skewRad: 0.005, noiseDensity: 0.003 }
  );
  fs.writeFileSync(path.join(OUT_DIR, '02-messy-scan-highway-maintenance.png'), messyScanPng);

  // 3. Math mismatch PDF (overcharge £100 error on Grand Total)
  await createInvoicePdf(path.join(OUT_DIR, '03-math-mismatch-it-services.pdf'), {
    vendor: 'Apex Cloud & Network Systems Ltd',
    vatNumber: 'GB 882019442',
    invoiceNumber: 'ACN-2026-512',
    poNumber: 'PO-90211',
    invoiceDate: '14/12/2026',
    dueDate: '13/01/2027',
    terms: 'Net 30 Days',
    items: [
      { description: 'Council Firewall Appliance Renewal', qty: 2, unitPrice: 500.0, vatRate: 20, lineTotal: 1000.0 },
      { description: 'On-Site Switch Configuration', qty: 4, unitPrice: 100.0, vatRate: 20, lineTotal: 400.0 },
    ],
    subtotalStr: '£1400.00',
    vatStr: '£280.00',
    grandTotalStr: '£1780.00',
  });

  // 4. Exact Duplicate Trap (matches LED-1001 in seedLedger)
  await createInvoicePdf(path.join(OUT_DIR, '04-duplicate-trap-thames-water.pdf'), {
    vendor: 'Thames Water Utilities Ltd',
    vatNumber: 'GB 537456915',
    invoiceNumber: 'INV-2026-0412',
    poNumber: 'PO-66104',
    invoiceDate: '18/11/2026',
    dueDate: '18/12/2026',
    items: [
      { description: 'Civic Gardens Metered Supply Q3', qty: 1, unitPrice: 1535.5, vatRate: 20, lineTotal: 1535.5 },
    ],
    subtotalStr: '£1535.50',
    vatStr: '£307.10',
    grandTotalStr: '£1842.60',
    footerNote: 'Duplicate copy sent by supplier chasing remittance.',
  });

  // 5. OCR Lookalike Duplicate PNG (MR-2O26-88O1 vs paid MR-2026-8801)
  const homoglyphPng = renderScannedInvoicePng(
    [
      'MIDLAND ROADMARKINGS PLC',
      'TAX INVOICE',
      'INVOICE NO: MR-2O26-88O1',
      'INVOICE DATE: 24/11/2026',
      'PO NUMBER: PO-71022',
      '',
      'THERMOPLASTIC LINE MARKING   1   3600.00   20%   3600.00',
      '',
      'SUBTOTAL: 3600.00',
      'VAT TOTAL: 720.00',
      'GRAND TOTAL: 4320.00',
    ],
    { skewRad: -0.004, noiseDensity: 0.003 }
  );
  fs.writeFileSync(path.join(OUT_DIR, '05-ocr-lookalike-duplicate-O-vs-0.png'), homoglyphPng);

  // 6. Missing PO on High-Value Invoice (> £1,000 policy warning)
  await createInvoicePdf(path.join(OUT_DIR, '06-missing-po-high-value-catering.pdf'), {
    vendor: 'Beacon Civic Catering Ltd',
    vatNumber: 'GB 619220318',
    invoiceNumber: 'BCC-2026-774',
    poNumber: '',
    invoiceDate: '15/12/2026',
    dueDate: '14/01/2027',
    items: [
      { description: 'Full Council Annual Assembly Buffet', qty: 120, unitPrice: 15.0, vatRate: 20, lineTotal: 1800.0 },
      { description: 'AV & Hospitality Staff Cover', qty: 4, unitPrice: 50.0, vatRate: 20, lineTotal: 200.0 },
    ],
    subtotalStr: '£2000.00',
    vatStr: '£400.00',
    grandTotalStr: '£2400.00',
  });

  // 7. Credit Note + Mixed VAT
  await createInvoicePdf(path.join(OUT_DIR, '07-credit-note-mixed-vat.pdf'), {
    vendor: 'GreenLeaf Grounds Maintenance Ltd',
    docTitle: 'CREDIT NOTE',
    vatNumber: 'GB 330192841',
    invoiceNumber: 'CR-2026-504',
    poNumber: 'PO-70112',
    invoiceDate: '11/12/2026',
    items: [
      { description: 'Returned Winter Salt Pallets', qty: 5, unitPrice: 75.0, vatRate: 20, lineTotal: 375.0 },
    ],
    subtotalStr: '-£375.00',
    vatStr: '-£75.00',
    grandTotalStr: '£450.00 CR',
    footerNote: 'Credit Note for returned winter maintenance stock.',
  });

  console.log(`Generated 7 test invoices in ${OUT_DIR}`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
