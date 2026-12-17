import { LedgerEntry } from '../types/invoice';
import { homoglyphInvoiceKey, normalizeVendorName } from '../engine/normalize';

function makeSeedEntry(
  id: string,
  vendorName: string,
  invoiceNumber: string,
  invoiceDate: string,
  grandTotal: number,
  paidAt: string,
  department: string,
  currency = 'GBP'
): LedgerEntry {
  return {
    id,
    vendorName,
    normalizedVendor: normalizeVendorName(vendorName),
    invoiceNumber,
    homoglyphInvoiceKey: homoglyphInvoiceKey(invoiceNumber),
    invoiceDate,
    grandTotal,
    currency,
    status: 'PAID',
    paidAt,
    department,
  };
}

/**
 * Realistic historical City Council AP ledger used by the Duplicate Payment Shield.
 * Includes Thames Water Utilities (INV-2026-0412) and Midland Roadmarkings (MR-8801)
 * so both exact duplicates and OCR lookalike duplicates are caught immediately.
 */
export const SEED_LEDGER: LedgerEntry[] = [
  makeSeedEntry(
    'LED-1001',
    'Thames Water Utilities Ltd',
    'INV-2026-0412',
    '2026-11-18',
    1842.60,
    '2026-11-29',
    'Parks & Estates'
  ),
  makeSeedEntry(
    'LED-1002',
    'Midland Roadmarkings Plc',
    'MR-2026-8801',
    '2026-11-24',
    4320.00,
    '2026-12-03',
    'Highways & Transport'
  ),
  makeSeedEntry(
    'LED-1003',
    'CivicClean Facilities Ltd',
    'CC-99104',
    '2026-10-30',
    2160.00,
    '2026-11-12',
    'Town Hall Operations'
  ),
  makeSeedEntry(
    'LED-1004',
    'Northbridge IT Support Co',
    'NB-4410',
    '2026-11-10',
    3600.00,
    '2026-11-21',
    'Digital & ICT'
  ),
  makeSeedEntry(
    'LED-1005',
    'GreenLeaf Grounds Maintenance Ltd',
    'GL-2026-119',
    '2026-12-01',
    950.00,
    '2026-12-10',
    'Parks & Estates'
  ),
];
