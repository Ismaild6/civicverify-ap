import { InvoiceData, LineItem } from '../types/invoice';
import { normalizeDate, parseMoney } from './normalize';

/**
 * Parses raw text extracted from a PDF or OCR engine into structured InvoiceData.
 * Designed conservatively: extracts values literally as printed on the document so
 * the deterministic verification engine catches math mismatches or OCR errors
 * instead of silently "fixing" them.
 */
export function parseInvoiceText(rawText: string, fileName = ''): InvoiceData {
  const lines = rawText
    .split(/\r?\n/)
    .map((l) => l.replace(/\s+/g, ' ').trim())
    .filter(Boolean);

  const joined = lines.join('\n');
  const isCreditNote =
    /\bCREDIT\s*NOTE\b/i.test(joined) || /\bCR\s*MEMO\b/i.test(joined);

  const currency = detectCurrency(joined);
  const vendorName = extractVendor(lines, fileName);
  const vendorVatNumber = extractMatch(joined, [
    /VAT\s*(?:Reg(?:istration)?|No\.?|Number|#)?\s*[:#-]?\s*(GB\s*\d{9}|[A-Z]{2}\d{8,12})/i,
  ]);

  const invoiceNumber = extractMatch(joined, [
    /(?:Invoice|Credit\s*Note|Inv)\s*(?:No\.?|Number|#|Ref\.?)\s*[:#-]?\s*([A-Z0-9][A-Z0-9\-/]{2,24})/i,
    /\b(INV-[A-Z0-9-]{3,20})\b/i,
    /\b([A-Z]{2,4}-\d{4}-\d{3,6})\b/,
  ]);

  const poNumber = extractMatch(joined, [
    /(?:Purchase\s*Order|P\.?O\.?|Order\s*Ref(?:erence)?)\s*(?:No\.?|Number|#)?\s*[:#-]\s*(?!None\b|N\/A\b|Not\b)([A-Z0-9][A-Z0-9-]{2,19})/i,
  ]);
  const validPoNumber = poNumber && /\d/.test(poNumber) ? poNumber : '';

  const rawInvDate = extractMatch(joined, [
    /(?:Invoice\s*Date|Tax\s*Point|Issue\s*Date|Date\s*Issued|Date)\s*[:#-]?\s*(\d{4}[-/]\d{1,2}[-/]\d{1,2}|\d{1,2}[-/.]\d{1,2}[-/.]\d{2,4}|\d{1,2}(?:st|nd|rd|th)?\s+[A-Za-z]+,?\s+\d{4}|[A-Za-z]+\s+\d{1,2},?\s+\d{4})/i,
  ]);

  const rawDueDate = extractMatch(joined, [
    /(?:Due\s*Date|Payment\s*Due|Pay\s*By)\s*[:#-]?\s*(\d{4}[-/]\d{1,2}[-/]\d{1,2}|\d{1,2}[-/.]\d{1,2}[-/.]\d{2,4}|\d{1,2}(?:st|nd|rd|th)?\s+[A-Za-z]+,?\s+\d{4}|[A-Za-z]+\s+\d{1,2},?\s+\d{4})/i,
  ]);

  const paymentTerms = extractMatch(joined, [
    /(?:Terms|Payment\s*Terms)\s*[:#-]?\s*([^\n]{3,40})/i,
  ]);

  const subtotal = extractAmount(lines, [
    /^(?:Sub[\s-]*total|Net\s*(?:Amount|Total)|Total\s*Excl\.?\s*VAT)\b/i,
    /\b(?:Sub[\s-]*total|Net\s*Total)\s*[:#-]?\s*([£$€]?\s*-?\(?[\d,]+\.\d{2}\)?)/i,
  ]);

  const taxTotal = extractAmount(lines, [
    /^(?:VAT|Tax|Total\s*VAT|VAT\s*@?\s*\d+%?)\b/i,
    /\b(?:VAT(?:\s*\(\d+%\))?|Tax\s*Total)\s*[:#-]?\s*([£$€]?\s*-?\(?[\d,]+\.\d{2}\)?)/i,
  ]);

  const grandTotal = extractAmount(lines, [
    /^(?:Grand\s*Total|Total\s*Due|Amount\s*Due|Balance\s*Due|Total\s*(?:Inc\.?|Incl\.?)\s*VAT|Credit\s*Total|Total\s*Payable)\b/i,
    /\b(?:Grand\s*Total|Amount\s*Due|Total\s*Payable|Balance\s*Due)\s*[:#-]?\s*([£$€]?\s*-?\(?[\d,]+\.\d{2}\)?(?:\s*CR)?)/i,
    /^Total\b/i,
  ]);

  const lineItems = extractLineItems(lines);

  return {
    vendorName,
    vendorVatNumber: vendorVatNumber || undefined,
    invoiceNumber,
    poNumber: validPoNumber || undefined,
    invoiceDate: normalizeDate(rawInvDate),
    dueDate: rawDueDate ? normalizeDate(rawDueDate) : undefined,
    currency,
    isCreditNote,
    lineItems,
    subtotal,
    taxTotal,
    grandTotal:
      isCreditNote && grandTotal !== null && grandTotal > 0
        ? -grandTotal
        : grandTotal,
    paymentTerms: paymentTerms || undefined,
  };
}

function detectCurrency(text: string): string {
  if (/£|\bGBP\b/i.test(text)) return 'GBP';
  if (/€|\bEUR\b/i.test(text)) return 'EUR';
  if (/\$|\bUSD\b/i.test(text)) return 'USD';
  return 'GBP';
}

function extractVendor(lines: string[], fileName: string): string {
  for (const line of lines) {
    const labeled = line.match(
      /^(?:Supplier|Vendor|From|Billed\s*By)\s*[:#-]\s*(.+)$/i
    );
    if (labeled && labeled[1].trim().length > 2) {
      return labeled[1].trim();
    }
  }

  // Fallback: top lines before "INVOICE" / "BILL TO" that aren't metadata labels
  const skipPattern =
    /^(?:invoice|tax\s*invoice|credit\s*note|bill\s*to|deliver\s*to|council|page\s*\d|date|vat|tel|email|www\.|http)/i;
  for (const line of lines.slice(0, 6)) {
    const cleaned = line
      .replace(/\s+(?:TAX\s+INVOICE|CREDIT\s+NOTE|INVOICE)\s*$/i, '')
      .replace(/\s+\|.*$/, '')
      .trim();
    if (
      cleaned.length >= 4 &&
      cleaned.length <= 70 &&
      !skipPattern.test(cleaned) &&
      /[A-Za-z]{3,}/.test(cleaned)
    ) {
      return cleaned;
    }
  }

  return fileName ? fileName.replace(/\.[^.]+$/, '') : '';
}

function extractMatch(text: string, patterns: RegExp[]): string {
  for (const pat of patterns) {
    const m = text.match(pat);
    if (m && m[1]) {
      return m[1].trim();
    }
  }
  return '';
}

function extractAmount(lines: string[], patterns: RegExp[]): number | null {
  for (const pat of patterns) {
    for (const line of lines) {
      const m = line.match(pat);
      if (m) {
        if (m[1]) {
          const parsed = parseMoney(m[1]);
          if (parsed !== null) return parsed;
        }
        // Fallback: take the last monetary number on that matching line
        const nums = line.match(/-?\(?[£$€]?\s*[\d,]+\.\d{2}\)?(?:\s*CR)?/g);
        if (nums && nums.length > 0) {
          const parsed = parseMoney(nums[nums.length - 1]);
          if (parsed !== null) return parsed;
        }
      }
    }
  }
  return null;
}

function extractLineItems(lines: string[]): LineItem[] {
  const items: LineItem[] = [];
  const skipHeader =
    /^(?:description|item|qty|quantity|subtotal|sub-total|vat|tax|total|amount\s*due|grand\s*total|balance)/i;

  for (const line of lines) {
    if (skipHeader.test(line)) continue;

    // Pattern A: "Description text   qty   £unitPrice   [vat%]   £lineTotal"
    const rowMatch = line.match(
      /^(.{3,65}?)\s+(\d+(?:\.\d+)?)\s+[£$€]?\s*(-?[\d,]+\.\d{2})\s+(?:(\d{1,2})%?\s+)?[£$€]?\s*(-?[\d,]+\.\d{2})$/
    );
    if (rowMatch) {
      const [, desc, qtyStr, unitStr, vatStr, totalStr] = rowMatch;
      const quantity = Number(qtyStr);
      const unitPrice = parseMoney(unitStr);
      const lineTotal = parseMoney(totalStr);
      if (
        Number.isFinite(quantity) &&
        unitPrice !== null &&
        lineTotal !== null &&
        !/subtotal|vat|total/i.test(desc)
      ) {
        items.push({
          id: `li-${items.length + 1}`,
          description: desc.trim(),
          quantity,
          unitPrice,
          vatRate: vatStr ? Number(vatStr) : undefined,
          lineTotal,
        });
        continue;
      }
    }

    // Pattern B: "Description text   qty x £unitPrice   £lineTotal"
    const xMatch = line.match(
      /^(.{3,65}?)\s+(\d+(?:\.\d+)?)\s*[x×]\s*[£$€]?\s*(-?[\d,]+\.\d{2})\s+[£$€]?\s*(-?[\d,]+\.\d{2})$/i
    );
    if (xMatch) {
      const [, desc, qtyStr, unitStr, totalStr] = xMatch;
      const quantity = Number(qtyStr);
      const unitPrice = parseMoney(unitStr);
      const lineTotal = parseMoney(totalStr);
      if (Number.isFinite(quantity) && unitPrice !== null && lineTotal !== null) {
        items.push({
          id: `li-${items.length + 1}`,
          description: desc.trim(),
          quantity,
          unitPrice,
          lineTotal,
        });
      }
    }
  }

  return items;
}
