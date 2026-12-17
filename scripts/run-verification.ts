/**
 * End-to-end verification runner:
 * Reads every generated PDF & scanned PNG in public/samples/, extracts text
 * via pdfjs-dist (for PDFs) or Tesseract OCR (for PNGs), runs parseInvoiceText
 * + verifyInvoice against SEED_LEDGER, and prints a structured verification report.
 */
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import * as pdfjsLib from 'pdfjs-dist/legacy/build/pdf.mjs';
import { createWorker } from 'tesseract.js';
import { SEED_LEDGER } from '../src/data/seedLedger';
import { parseInvoiceText } from '../src/engine/parser';
import { verifyInvoice } from '../src/engine/verifier';

const SAMPLES_DIR = path.resolve('public/samples');

async function extractTextFromPdfNode(filePath: string): Promise<string> {
  const data = new Uint8Array(fs.readFileSync(filePath));
  const pdf = await pdfjsLib.getDocument({ data, verbosity: 0 }).promise;
  const pages: string[] = [];

  for (let p = 1; p <= pdf.numPages; p++) {
    const page = await pdf.getPage(p);
    const content = await page.getTextContent();
    const rows = new Map<number, Array<{ x: number; str: string }>>();

    for (const item of content.items) {
      if ('str' in item && item.str.trim()) {
        const y = Math.round(item.transform[5] / 4) * 4;
        const x = item.transform[4];
        const row = rows.get(y) ?? [];
        row.push({ x, str: item.str });
        rows.set(y, row);
      }
    }

    const sortedY = Array.from(rows.keys()).sort((a, b) => b - a);
    pages.push(
      sortedY
        .map((y) =>
          (rows.get(y) ?? [])
            .sort((a, b) => a.x - b.x)
            .map((c) => c.str)
            .join(' ')
        )
        .join('\n')
    );
  }
  return pages.join('\n\n');
}

async function run() {
  const files = fs.readdirSync(SAMPLES_DIR).sort();
  const worker = await createWorker('eng');

  console.log(`\n=== CivicVerify AP — Verification Run (${files.length} sample invoices) ===\n`);

  const expectedVerdicts: Record<string, string> = {
    '01-clean-facilities-invoice.pdf': 'SAFE_TO_APPROVE',
    '02-messy-scan-highway-maintenance.png': 'SAFE_TO_APPROVE',
    '03-math-mismatch-it-services.pdf': 'BLOCKED_HOLD',
    '04-duplicate-trap-thames-water.pdf': 'BLOCKED_HOLD',
    '05-ocr-lookalike-duplicate-O-vs-0.png': 'BLOCKED_HOLD',
    '06-missing-po-high-value-catering.pdf': 'NEEDS_HUMAN_LOOK',
    '07-credit-note-mixed-vat.pdf': 'NEEDS_HUMAN_LOOK',
  };

  let allMatched = true;

  try {
    for (const file of files) {
      const fullPath = path.join(SAMPLES_DIR, file);
      const buf = fs.readFileSync(fullPath);
      const fileHash = crypto.createHash('sha256').update(buf).digest('hex');

      let text = '';
      let ocrConfidence: number | undefined;

      if (file.endsWith('.pdf')) {
        text = await extractTextFromPdfNode(fullPath);
      } else {
        const res = await worker.recognize(fullPath);
        text = res.data.text;
        ocrConfidence = res.data.confidence;
      }

      const parsed = parseInvoiceText(text, file);
      const result = verifyInvoice(parsed, {
        fileHash,
        ocrConfidence,
        ledger: SEED_LEDGER,
        policy: { referenceDate: '2026-12-17' },
      });

      const expected = expectedVerdicts[file];
      const ok = !expected || result.verdict === expected;
      if (!ok) allMatched = false;

      console.log(
        `[${ok ? 'PASS' : 'MISMATCH'}] ${file}\n` +
          `  Vendor: ${parsed.vendorName || '(missing)'} | Inv#: ${parsed.invoiceNumber || '(missing)'} | Date: ${parsed.invoiceDate || '(missing)'} | Total: ${parsed.grandTotal ?? 'null'}\n` +
          `  Line items: ${parsed.lineItems.length}${ocrConfidence !== undefined ? ` | OCR conf: ${Math.round(ocrConfidence)}%` : ''}\n` +
          `  Verdict: ${result.verdict} (expected: ${expected ?? 'any'})\n` +
          `  Flags: ${
            result.checks
              .filter((c) => c.severity !== 'pass')
              .map((c) => `[${c.severity.toUpperCase()}] ${c.title}`)
              .join('; ') || 'All checks passed'
          }\n`
      );
    }
  } finally {
    await worker.terminate();
  }

  if (!allMatched) {
    console.error('One or more verification expectations did not match!');
    process.exit(1);
  }
  console.log('All 7 sample invoices verified with expected triage outcomes.');
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
