/**
 * Normalization helpers for vendor names, OCR homoglyph invoice numbers,
 * currency strings, and dates. Kept deterministic and free of side effects.
 */

const COMPANY_SUFFIXES = new Set([
  'ltd',
  'limited',
  'plc',
  'inc',
  'incorporated',
  'llc',
  'llp',
  'co',
  'company',
  'corp',
  'corporation',
  'uk',
  'services',
  'utilities',
  'group',
]);

export function normalizeVendorName(raw: string): string {
  if (!raw) return '';
  const cleaned = raw
    .toLowerCase()
    .replace(/&/g, ' and ')
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter((token) => token.length > 0 && !COMPANY_SUFFIXES.has(token));
  return cleaned.join(' ').trim();
}

export function normalizeInvoiceNumber(raw: string): string {
  if (!raw) return '';
  return raw.toUpperCase().replace(/[^A-Z0-9]/g, '');
}

/**
 * Normalizes common OCR lookalike confusions (O/0, I/L/1, S/5, B/8, Z/2)
 * so a scanned duplicate like "INV-2O26-O412" matches "INV-2026-0412".
 */
export function homoglyphInvoiceKey(raw: string): string {
  const base = normalizeInvoiceNumber(raw);
  return base
    .replace(/[OQ]/g, '0')
    .replace(/[IL]/g, '1')
    .replace(/Z/g, '2')
    .replace(/S/g, '5')
    .replace(/B/g, '8');
}

export function parseMoney(value: unknown): number | null {
  if (typeof value === 'number') {
    return Number.isFinite(value) ? round2(value) : null;
  }
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  if (!trimmed) return null;

  // Handle parentheses negative format e.g. (£120.00) or (120.00)
  const isParenNegative = /^\(.*\)$/.test(trimmed);
  const cleaned = trimmed
    .replace(/[£$€,\s()]/g, '')
    .replace(/GBP|USD|EUR/gi, '')
    .replace(/CR$/i, '');
  const isCreditSuffix = /CR$/i.test(trimmed);

  const num = Number(cleaned);
  if (!Number.isFinite(num)) return null;
  const signed = isParenNegative || isCreditSuffix ? -Math.abs(num) : num;
  return round2(signed);
}

export function round2(n: number): number {
  return Math.round((n + Number.EPSILON) * 100) / 100;
}

const MONTHS: Record<string, string> = {
  jan: '01',
  january: '01',
  feb: '02',
  february: '02',
  mar: '03',
  march: '03',
  apr: '04',
  april: '04',
  may: '05',
  jun: '06',
  june: '06',
  jul: '07',
  july: '07',
  aug: '08',
  august: '08',
  sep: '09',
  sept: '09',
  september: '09',
  oct: '10',
  october: '10',
  nov: '11',
  november: '11',
  dec: '12',
  december: '12',
};

/**
 * Parses UK/ISO/text dates into YYYY-MM-DD.
 * Prioritizes UK DD/MM/YYYY format for council invoices when slash/dash separated.
 */
export function normalizeDate(raw: string | undefined): string {
  if (!raw) return '';
  const s = raw.trim();
  if (!s) return '';

  // ISO YYYY-MM-DD
  const isoMatch = s.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})$/);
  if (isoMatch) {
    const [, y, m, d] = isoMatch;
    return formatValidDate(Number(y), Number(m), Number(d)) ?? s;
  }

  // UK DD/MM/YYYY or DD-MM-YYYY or DD.MM.YYYY
  const ukMatch = s.match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{2,4})$/);
  if (ukMatch) {
    const [, dStr, mStr, yStr] = ukMatch;
    const year = yStr.length === 2 ? 2000 + Number(yStr) : Number(yStr);
    let day = Number(dStr);
    let month = Number(mStr);
    // If month > 12 and day <= 12, swap (US date format fallback)
    if (month > 12 && day <= 12) {
      [day, month] = [month, day];
    }
    return formatValidDate(year, month, day) ?? s;
  }

  // Text date: "14 Nov 2026" or "14th November 2026"
  const textMatch = s.match(/^(\d{1,2})(?:st|nd|rd|th)?\s+([A-Za-z]+),?\s+(\d{4})$/);
  if (textMatch) {
    const [, dStr, monStr, yStr] = textMatch;
    const month = MONTHS[monStr.toLowerCase()];
    if (month) {
      return formatValidDate(Number(yStr), Number(month), Number(dStr)) ?? s;
    }
  }

  // US text date: "Nov 14, 2026"
  const usTextMatch = s.match(/^([A-Za-z]+)\s+(\d{1,2})(?:st|nd|rd|th)?,?\s+(\d{4})$/);
  if (usTextMatch) {
    const [, monStr, dStr, yStr] = usTextMatch;
    const month = MONTHS[monStr.toLowerCase()];
    if (month) {
      return formatValidDate(Number(yStr), Number(month), Number(dStr)) ?? s;
    }
  }

  return s;
}

function formatValidDate(year: number, month: number, day: number): string | null {
  if (month < 1 || month > 12 || day < 1 || day > 31 || year < 1990 || year > 2100) {
    return null;
  }
  const dt = new Date(Date.UTC(year, month - 1, day));
  if (
    dt.getUTCFullYear() !== year ||
    dt.getUTCMonth() !== month - 1 ||
    dt.getUTCDate() !== day
  ) {
    return null;
  }
  const mm = String(month).padStart(2, '0');
  const dd = String(day).padStart(2, '0');
  return `${year}-${mm}-${dd}`;
}

export function isIsoDate(val: string | undefined): boolean {
  return Boolean(val && /^\d{4}-\d{2}-\d{2}$/.test(val));
}

export function daysBetweenIso(earlierIso: string, laterIso: string): number | null {
  if (!isIsoDate(earlierIso) || !isIsoDate(laterIso)) return null;
  const a = Date.parse(`${earlierIso}T00:00:00Z`);
  const b = Date.parse(`${laterIso}T00:00:00Z`);
  return Math.round((b - a) / 86_400_000);
}
