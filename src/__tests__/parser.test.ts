import { describe, expect, it } from 'vitest';
import { parseInvoiceText } from '../engine/parser';

describe('parseInvoiceText', () => {
  it('extracts structured fields and line items from messy council invoice text', () => {
    const text = `
      SEVERN VALLEY SURFACING LTD
      TAX INVOICE
      Invoice No: SVS-2026-091
      Invoice Date: 10/12/2026
      Due Date: 09/01/2027
      PO Number: PO-88301
      VAT Reg: GB 551029384
      Pothole Cold Patch 25kg   20   35.00   20%   700.00
      Traffic Cone Hire Pack     2  175.00   20%   350.00
      Subtotal: £1,050.00
      VAT Total: £210.00
      Grand Total: £1,260.00
    `;
    const parsed = parseInvoiceText(text);
    expect(parsed.vendorName).toBe('SEVERN VALLEY SURFACING LTD');
    expect(parsed.invoiceNumber).toBe('SVS-2026-091');
    expect(parsed.poNumber).toBe('PO-88301');
    expect(parsed.invoiceDate).toBe('2026-12-10');
    expect(parsed.lineItems).toHaveLength(2);
    expect(parsed.subtotal).toBe(1050);
    expect(parsed.taxTotal).toBe(210);
    expect(parsed.grandTotal).toBe(1260);
  });

  it('preserves negative credit note total when marked CR', () => {
    const text = `
      GreenLeaf Grounds Maintenance Ltd
      CREDIT NOTE
      Invoice No: CR-2026-504
      Date: 11/12/2026
      PO Number: PO-70112
      Returned Winter Salt Pallets   5   75.00   20%   375.00
      Subtotal: -£375.00
      VAT Total: -£75.00
      Grand Total: £450.00 CR
    `;
    const parsed = parseInvoiceText(text);
    expect(parsed.isCreditNote).toBe(true);
    expect(parsed.grandTotal).toBe(-450);
  });
});
