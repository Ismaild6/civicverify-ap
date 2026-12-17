import { describe, expect, it } from 'vitest';
import { SEED_LEDGER } from '../data/seedLedger';
import { homoglyphInvoiceKey, normalizeDate, normalizeVendorName, parseMoney } from '../engine/normalize';
import { verifyInvoice } from '../engine/verifier';
import { InvoiceData } from '../types/invoice';

function baseInvoice(overrides: Partial<InvoiceData> = {}): InvoiceData {
  return {
    vendorName: 'Oakwood Timber & Fencing Ltd',
    invoiceNumber: 'INV-2026-3310',
    poNumber: 'PO-77412',
    invoiceDate: '2026-12-12',
    dueDate: '2027-01-11',
    currency: 'GBP',
    isCreditNote: false,
    lineItems: [
      {
        id: 'li-1',
        description: 'Park Perimeter Post & Rail Pack',
        quantity: 10,
        unitPrice: 85,
        vatRate: 20,
        lineTotal: 850,
      },
      {
        id: 'li-2',
        description: 'Galvanised Gate Hardware Set',
        quantity: 4,
        unitPrice: 62.5,
        vatRate: 20,
        lineTotal: 250,
      },
    ],
    subtotal: 1100,
    taxTotal: 220,
    grandTotal: 1320,
    ...overrides,
  };
}

describe('normalize helpers', () => {
  it('normalizes vendor suffixes and punctuation', () => {
    expect(normalizeVendorName('Thames Water Utilities Ltd')).toBe('thames water');
    expect(normalizeVendorName('THAMES WATER LTD.')).toBe('thames water');
  });

  it('collapses OCR homoglyphs (O/0, I/L/1, S/5, B/8)', () => {
    expect(homoglyphInvoiceKey('MR-2O26-88O1')).toBe(
      homoglyphInvoiceKey('MR-2026-8801')
    );
    expect(homoglyphInvoiceKey('1NV-2026-0412')).toBe(
      homoglyphInvoiceKey('INV-2026-0412')
    );
  });

  it('parses UK dates and CR / parenthesized money formats', () => {
    expect(normalizeDate('14/12/2026')).toBe('2026-12-14');
    expect(normalizeDate('14 Nov 2026')).toBe('2026-11-14');
    expect(parseMoney('£1,842.60')).toBe(1842.6);
    expect(parseMoney('£450.00 CR')).toBe(-450);
    expect(parseMoney('(£125.50)')).toBe(-125.5);
  });
});

describe('verifyInvoice deterministic triage engine', () => {
  it('approves a clean, reconciled invoice with valid PO and no duplicate', () => {
    const res = verifyInvoice(baseInvoice(), {
      ledger: SEED_LEDGER,
      policy: { referenceDate: '2026-12-17' },
    });
    expect(res.verdict).toBe('SAFE_TO_APPROVE');
    expect(res.checks.some((c) => c.severity === 'fail')).toBe(false);
    expect(res.checks.some((c) => c.severity === 'warn')).toBe(false);
  });

  it('blocks an invoice whose subtotal + VAT does not equal grand total', () => {
    const res = verifyInvoice(
      baseInvoice({ grandTotal: 1420 }), // 1100 + 220 = 1320, not 1420
      { ledger: SEED_LEDGER, policy: { referenceDate: '2026-12-17' } }
    );
    expect(res.verdict).toBe('BLOCKED_HOLD');
    expect(res.checks.some((c) => c.id === 'math-grand-total' && c.severity === 'fail')).toBe(true);
  });

  it('blocks an invoice whose line items do not sum to subtotal', () => {
    const res = verifyInvoice(
      baseInvoice({ subtotal: 1200, taxTotal: 240, grandTotal: 1440 }),
      { ledger: SEED_LEDGER, policy: { referenceDate: '2026-12-17' } }
    );
    expect(res.verdict).toBe('BLOCKED_HOLD');
    expect(res.checks.some((c) => c.id === 'math-lines-subtotal' && c.severity === 'fail')).toBe(true);
  });

  it('blocks an exact duplicate invoice already in the paid ledger', () => {
    const res = verifyInvoice(
      baseInvoice({
        vendorName: 'Thames Water Utilities Ltd',
        invoiceNumber: 'INV-2026-0412',
        invoiceDate: '2026-11-18',
        lineItems: [{ id: '1', description: 'Water', quantity: 1, unitPrice: 1535.5, lineTotal: 1535.5 }],
        subtotal: 1535.5,
        taxTotal: 307.1,
        grandTotal: 1842.6,
      }),
      { ledger: SEED_LEDGER, policy: { referenceDate: '2026-12-17' } }
    );
    expect(res.verdict).toBe('BLOCKED_HOLD');
    expect(res.checks.some((c) => c.id === 'dup-exact' && c.severity === 'fail')).toBe(true);
  });

  it('blocks an OCR lookalike duplicate (O vs 0) against the paid ledger', () => {
    const res = verifyInvoice(
      baseInvoice({
        vendorName: 'Midland Roadmarkings PLC',
        invoiceNumber: 'MR-2O26-88O1', // letter O instead of 0
        invoiceDate: '2026-11-24',
        lineItems: [{ id: '1', description: 'Line marking', quantity: 1, unitPrice: 3600, lineTotal: 3600 }],
        subtotal: 3600,
        taxTotal: 720,
        grandTotal: 4320,
      }),
      { ledger: SEED_LEDGER, policy: { referenceDate: '2026-12-17' } }
    );
    expect(res.verdict).toBe('BLOCKED_HOLD');
    expect(res.checks.some((c) => c.id === 'dup-homoglyph' && c.severity === 'fail')).toBe(true);
  });

  it('flags NEEDS_HUMAN_LOOK when PO is missing above £1,000 threshold', () => {
    const res = verifyInvoice(
      baseInvoice({ poNumber: undefined }),
      { ledger: SEED_LEDGER, policy: { referenceDate: '2026-12-17' } }
    );
    expect(res.verdict).toBe('NEEDS_HUMAN_LOOK');
    expect(res.checks.some((c) => c.id === 'policy-missing-po' && c.severity === 'warn')).toBe(true);
  });

  it('flags NEEDS_HUMAN_LOOK for low OCR confidence scans', () => {
    const res = verifyInvoice(baseInvoice(), {
      ledger: SEED_LEDGER,
      ocrConfidence: 54,
      policy: { referenceDate: '2026-12-17' },
    });
    expect(res.verdict).toBe('NEEDS_HUMAN_LOOK');
    expect(res.checks.some((c) => c.id === 'ocr-low' && c.severity === 'warn')).toBe(true);
  });
});
