import { ProcessedInvoice } from '../types/invoice';

/**
 * Generates an ERP-ready City Council Payment Batch CSV for clerk-approved invoices.
 */
export function buildPaymentBatchCsv(invoices: ProcessedInvoice[]): string {
  const headers = [
    'BatchRow',
    'VendorName',
    'VendorVAT',
    'InvoiceNumber',
    'PurchaseOrder',
    'InvoiceDate',
    'DueDate',
    'Currency',
    'IsCreditNote',
    'Subtotal',
    'VAT',
    'GrandTotal',
    'SystemVerdict',
    'ExtractionMethod',
    'ClerkOverrideReason',
    'SourceFile',
    'ApprovedAt',
  ];

  const escapeCsv = (val: unknown): string => {
    const s = val === null || val === undefined ? '' : String(val);
    if (/[",\n\r]/.test(s)) {
      return `"${s.replace(/"/g, '""')}"`;
    }
    return s;
  };

  const rows = invoices.map((inv, idx) =>
    [
      idx + 1,
      inv.currentData.vendorName,
      inv.currentData.vendorVatNumber ?? '',
      inv.currentData.invoiceNumber,
      inv.currentData.poNumber ?? '',
      inv.currentData.invoiceDate,
      inv.currentData.dueDate ?? '',
      inv.currentData.currency,
      inv.currentData.isCreditNote ? 'YES' : 'NO',
      inv.currentData.subtotal ?? '',
      inv.currentData.taxTotal ?? '',
      inv.currentData.grandTotal ?? '',
      inv.verdict,
      inv.extractionMethod,
      inv.overrideReason ?? '',
      inv.fileName,
      new Date().toISOString(),
    ]
      .map(escapeCsv)
      .join(',')
  );

  return [headers.join(','), ...rows].join('\n');
}

export function triggerFileDownload(
  content: string,
  filename: string,
  mimeType: string
): void {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
