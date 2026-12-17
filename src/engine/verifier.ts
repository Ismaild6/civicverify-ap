import {
  CouncilPolicyConfig,
  InvoiceData,
  LedgerEntry,
  TriageStatus,
  TrustCheck,
} from '../types/invoice';
import {
  daysBetweenIso,
  homoglyphInvoiceKey,
  isIsoDate,
  normalizeInvoiceNumber,
  normalizeVendorName,
  round2,
} from './normalize';

export const DEFAULT_COUNCIL_POLICY: CouncilPolicyConfig = {
  poRequiredAbove: 1000,
  highValueApprovalThreshold: 10000,
  staleInvoiceDays: 90,
  nearDuplicateWindowDays: 14,
  mathTolerance: 0.02,
  expectedVatRates: [0, 5, 20],
  referenceDate: new Date().toISOString().slice(0, 10),
};

export interface VerifyContext {
  fileHash?: string;
  ocrConfidence?: number;
  ledger: LedgerEntry[];
  policy?: Partial<CouncilPolicyConfig>;
}

export interface VerificationResult {
  verdict: TriageStatus;
  checks: TrustCheck[];
}

export function verifyInvoice(
  invoice: InvoiceData,
  context: VerifyContext
): VerificationResult {
  const policy: CouncilPolicyConfig = {
    ...DEFAULT_COUNCIL_POLICY,
    ...context.policy,
  };
  const checks: TrustCheck[] = [];

  checks.push(checkCompleteness(invoice));
  checks.push(...checkMathReconciliation(invoice, policy));
  checks.push(...checkDuplicates(invoice, context.ledger, context.fileHash, policy));
  checks.push(...checkDates(invoice, policy));
  checks.push(...checkCouncilPolicy(invoice, policy));

  if (typeof context.ocrConfidence === 'number') {
    checks.push(checkOcrQuality(context.ocrConfidence, invoice));
  }

  const hasFail = checks.some((c) => c.severity === 'fail');
  const hasWarn = checks.some((c) => c.severity === 'warn');

  const verdict: TriageStatus = hasFail
    ? 'BLOCKED_HOLD'
    : hasWarn
      ? 'NEEDS_HUMAN_LOOK'
      : 'SAFE_TO_APPROVE';

  return { verdict, checks };
}

function checkCompleteness(inv: InvoiceData): TrustCheck {
  const missing: string[] = [];
  if (!inv.vendorName.trim()) missing.push('vendorName');
  if (!inv.invoiceNumber.trim()) missing.push('invoiceNumber');
  if (!inv.invoiceDate.trim()) missing.push('invoiceDate');
  if (inv.grandTotal === null || !Number.isFinite(inv.grandTotal)) {
    missing.push('grandTotal');
  }

  if (missing.length > 0) {
    return {
      id: 'completeness-required',
      category: 'completeness',
      title: 'Missing required payment fields',
      severity: 'fail',
      detail: `Cannot route to payment without: ${missing.join(', ')}.`,
      affectedFields: missing,
    };
  }

  return {
    id: 'completeness-required',
    category: 'completeness',
    title: 'Core invoice identity present',
    severity: 'pass',
    detail: 'Vendor, invoice number, invoice date, and grand total were extracted.',
    affectedFields: [],
  };
}

function checkMathReconciliation(
  inv: InvoiceData,
  policy: CouncilPolicyConfig
): TrustCheck[] {
  const results: TrustCheck[] = [];
  const tol = policy.mathTolerance;

  // 1. Line-item internal math (qty * unitPrice == lineTotal)
  if (inv.lineItems.length > 0) {
    const badRows: number[] = [];
    let lineSum = 0;

    inv.lineItems.forEach((item, idx) => {
      const expected = round2(item.quantity * item.unitPrice);
      if (Math.abs(expected - item.lineTotal) > tol) {
        badRows.push(idx + 1);
      }
      lineSum = round2(lineSum + item.lineTotal);
    });

    if (badRows.length > 0) {
      results.push({
        id: 'math-line-rows',
        category: 'math',
        title: 'Line-item quantity × unit price mismatch',
        severity: 'warn',
        detail: `Row(s) ${badRows.join(', ')} do not satisfy qty × unit price = line total.`,
        affectedFields: ['lineItems'],
      });
    }

    // 2. Sum(lineItems) vs subtotal (or grandTotal if subtotal omitted on 0-VAT)
    const compareTarget = inv.subtotal !== null ? inv.subtotal : inv.grandTotal;
    if (compareTarget !== null) {
      const targetVal = inv.subtotal !== null ? inv.subtotal : round2(compareTarget - (inv.taxTotal ?? 0));
      // Suppliers often print positive line totals on Credit Notes with a negative subtotal
      const effectiveLineSum =
        inv.isCreditNote && targetVal < 0 && lineSum > 0 ? -lineSum : lineSum;
      const diff = round2(Math.abs(effectiveLineSum - targetVal));
      if (diff > tol) {
        results.push({
          id: 'math-lines-subtotal',
          category: 'math',
          title: 'Line items do not sum to subtotal',
          severity: 'fail',
          detail: `Line items sum to ${formatAmt(inv.currency, effectiveLineSum)}, but invoice subtotal is ${formatAmt(inv.currency, targetVal)} (difference: ${formatAmt(inv.currency, diff)}).`,
          affectedFields: ['lineItems', 'subtotal'],
        });
      } else {
        results.push({
          id: 'math-lines-subtotal',
          category: 'math',
          title: 'Line items reconcile to subtotal',
          severity: 'pass',
          detail: `${inv.lineItems.length} line item(s) sum cleanly to ${formatAmt(inv.currency, targetVal)}.`,
          affectedFields: [],
        });
      }
    }
  } else {
    results.push({
      id: 'math-no-lines',
      category: 'math',
      title: 'No individual line items extracted',
      severity: 'warn',
      detail: 'Could not verify line-by-line breakdown; verify description against PO manually.',
      affectedFields: ['lineItems'],
    });
  }

  // 3. Subtotal + Tax == Grand Total
  if (inv.subtotal !== null && inv.grandTotal !== null) {
    const tax = inv.taxTotal ?? 0;
    const expectedGrand = round2(inv.subtotal + tax);
    const diff = round2(Math.abs(expectedGrand - inv.grandTotal));
    if (diff > tol) {
      results.push({
        id: 'math-grand-total',
        category: 'math',
        title: 'Subtotal + VAT does not match Grand Total',
        severity: 'fail',
        detail: `${formatAmt(inv.currency, inv.subtotal)} + ${formatAmt(inv.currency, tax)} = ${formatAmt(inv.currency, expectedGrand)}, but document shows ${formatAmt(inv.currency, inv.grandTotal)}.`,
        affectedFields: ['subtotal', 'taxTotal', 'grandTotal'],
      });
    } else {
      results.push({
        id: 'math-grand-total',
        category: 'math',
        title: 'Subtotal + VAT equals Grand Total',
        severity: 'pass',
        detail: `${formatAmt(inv.currency, inv.subtotal)} + ${formatAmt(inv.currency, tax)} = ${formatAmt(inv.currency, inv.grandTotal)}.`,
        affectedFields: [],
      });
    }

    // 4. Effective VAT rate sanity check (when subtotal != 0)
    if (Math.abs(inv.subtotal) > 0.01 && inv.taxTotal !== null) {
      const effectivePct = round2((inv.taxTotal / inv.subtotal) * 100);
      const matchesStandard = policy.expectedVatRates.some(
        (rate) => Math.abs(effectivePct - rate) <= 0.6
      );
      if (!matchesStandard && effectivePct > 0) {
        results.push({
          id: 'math-vat-rate',
          category: 'math',
          title: 'Non-standard or mixed VAT rate',
          severity: 'warn',
          detail: `Effective VAT rate is ${effectivePct.toFixed(1)}% (standard council rates: ${policy.expectedVatRates.join('%, ')}%). Confirm mixed zero/standard-rated lines.`,
          affectedFields: ['taxTotal'],
        });
      }
    }
  }

  return results;
}

function checkDuplicates(
  inv: InvoiceData,
  ledger: LedgerEntry[],
  fileHash: string | undefined,
  policy: CouncilPolicyConfig
): TrustCheck[] {
  const results: TrustCheck[] = [];
  const normVendor = normalizeVendorName(inv.vendorName);
  const normInv = normalizeInvoiceNumber(inv.invoiceNumber);
  const homoKey = homoglyphInvoiceKey(inv.invoiceNumber);

  // 1. Exact file hash match
  if (fileHash) {
    const hashMatch = ledger.find((e) => e.fileHash && e.fileHash === fileHash);
    if (hashMatch) {
      results.push({
        id: 'dup-file-hash',
        category: 'duplicate',
        title: 'Identical file already paid',
        severity: 'fail',
        detail: `This exact document file matches ledger entry ${hashMatch.id} (${hashMatch.vendorName} · ${hashMatch.invoiceNumber}, paid ${hashMatch.paidAt}).`,
        affectedFields: ['invoiceNumber', 'vendorName'],
        matchedLedgerId: hashMatch.id,
      });
      return results;
    }
  }

  // 2. Exact invoice number + vendor match
  const exactMatch = ledger.find(
    (e) =>
      normInv &&
      normalizeInvoiceNumber(e.invoiceNumber) === normInv &&
      (e.normalizedVendor === normVendor ||
        e.normalizedVendor.includes(normVendor) ||
        normVendor.includes(e.normalizedVendor))
  );

  if (exactMatch) {
    results.push({
      id: 'dup-exact',
      category: 'duplicate',
      title: 'Duplicate invoice already in payment ledger',
      severity: 'fail',
      detail: `Matches ${exactMatch.status} entry ${exactMatch.id}: ${exactMatch.vendorName} invoice ${exactMatch.invoiceNumber} for ${formatAmt(exactMatch.currency, exactMatch.grandTotal)} (paid ${exactMatch.paidAt}).`,
      affectedFields: ['invoiceNumber', 'vendorName', 'grandTotal'],
      matchedLedgerId: exactMatch.id,
    });
    return results;
  }

  // 3. OCR homoglyph trap (e.g., INV-2O26-O412 vs INV-2026-0412)
  const homoglyphMatch = ledger.find(
    (e) =>
      homoKey &&
      e.homoglyphInvoiceKey === homoKey &&
      (e.normalizedVendor === normVendor ||
        e.normalizedVendor.includes(normVendor) ||
        normVendor.includes(e.normalizedVendor))
  );

  if (homoglyphMatch) {
    results.push({
      id: 'dup-homoglyph',
      category: 'duplicate',
      title: 'OCR lookalike duplicate detected',
      severity: 'fail',
      detail: `"${inv.invoiceNumber}" matches previously paid "${homoglyphMatch.invoiceNumber}" (${homoglyphMatch.vendorName}, ${formatAmt(homoglyphMatch.currency, homoglyphMatch.grandTotal)}) after normalizing O/0 and I/1 lookalikes.`,
      affectedFields: ['invoiceNumber'],
      matchedLedgerId: homoglyphMatch.id,
    });
    return results;
  }

  // 4. Fuzzy near-duplicate: same vendor + identical amount within window
  if (inv.grandTotal !== null && normVendor) {
    const nearMatch = ledger.find((e) => {
      const sameVendor =
        e.normalizedVendor === normVendor ||
        (normVendor.length >= 4 && e.normalizedVendor.includes(normVendor));
      const sameAmount = Math.abs(e.grandTotal - (inv.grandTotal ?? 0)) <= 0.05;
      const dayDiff =
        isIsoDate(inv.invoiceDate) && isIsoDate(e.invoiceDate)
          ? Math.abs(daysBetweenIso(e.invoiceDate, inv.invoiceDate) ?? 999)
          : 0;
      return sameVendor && sameAmount && dayDiff <= policy.nearDuplicateWindowDays;
    });

    if (nearMatch) {
      results.push({
        id: 'dup-near',
        category: 'duplicate',
        title: 'Potential near-duplicate billing',
        severity: 'warn',
        detail: `Same vendor & amount (${formatAmt(nearMatch.currency, nearMatch.grandTotal)}) as paid invoice ${nearMatch.invoiceNumber} (${nearMatch.invoiceDate}). Confirm this is a separate billing period.`,
        affectedFields: ['vendorName', 'grandTotal', 'invoiceDate'],
        matchedLedgerId: nearMatch.id,
      });
      return results;
    }
  }

  results.push({
    id: 'dup-clear',
    category: 'duplicate',
    title: 'No duplicate found in council ledger',
    severity: 'pass',
    detail: `Checked against ${ledger.length} historical & queued council payments (exact, OCR lookalike, file hash, and near-duplicate).`,
    affectedFields: [],
  });

  return results;
}

function checkDates(
  inv: InvoiceData,
  policy: CouncilPolicyConfig
): TrustCheck[] {
  const results: TrustCheck[] = [];

  if (!inv.invoiceDate) return results;

  if (!isIsoDate(inv.invoiceDate)) {
    results.push({
      id: 'date-format',
      category: 'dates',
      title: 'Unrecognized invoice date format',
      severity: 'fail',
      detail: `Date "${inv.invoiceDate}" could not be parsed cleanly. Please enter YYYY-MM-DD.`,
      affectedFields: ['invoiceDate'],
    });
    return results;
  }

  const ageDays = daysBetweenIso(inv.invoiceDate, policy.referenceDate);
  if (ageDays !== null && ageDays < -2) {
    results.push({
      id: 'date-future',
      category: 'dates',
      title: 'Future-dated invoice',
      severity: 'fail',
      detail: `Invoice date (${inv.invoiceDate}) is ${Math.abs(ageDays)} day(s) in the future relative to ${policy.referenceDate}.`,
      affectedFields: ['invoiceDate'],
    });
  } else if (ageDays !== null && ageDays > policy.staleInvoiceDays) {
    results.push({
      id: 'date-stale',
      category: 'dates',
      title: 'Stale invoice (>90 days old)',
      severity: 'warn',
      detail: `Invoice is ${ageDays} days old (${inv.invoiceDate}). Verify it was not already settled in a prior ledger cycle.`,
      affectedFields: ['invoiceDate'],
    });
  } else {
    results.push({
      id: 'date-valid',
      category: 'dates',
      title: 'Invoice date within normal window',
      severity: 'pass',
      detail: `Invoice date ${inv.invoiceDate} is valid and current.`,
      affectedFields: [],
    });
  }

  if (inv.dueDate && isIsoDate(inv.dueDate)) {
    const termDays = daysBetweenIso(inv.invoiceDate, inv.dueDate);
    if (termDays !== null && termDays < 0) {
      results.push({
        id: 'date-due-order',
        category: 'dates',
        title: 'Due date is earlier than invoice date',
        severity: 'warn',
        detail: `Due date (${inv.dueDate}) precedes invoice date (${inv.invoiceDate}). Check for OCR date swap.`,
        affectedFields: ['invoiceDate', 'dueDate'],
      });
    }
  }

  return results;
}

function checkCouncilPolicy(
  inv: InvoiceData,
  policy: CouncilPolicyConfig
): TrustCheck[] {
  const results: TrustCheck[] = [];

  if (inv.isCreditNote || (inv.grandTotal !== null && inv.grandTotal < 0)) {
    results.push({
      id: 'policy-credit-note',
      category: 'policy',
      title: 'Credit note detected',
      severity: 'warn',
      detail: 'Document appears to be a credit note. Match against an open supplier debit balance before batching.',
      affectedFields: ['isCreditNote', 'grandTotal'],
    });
  }

  if (
    inv.grandTotal !== null &&
    Math.abs(inv.grandTotal) > policy.poRequiredAbove &&
    !inv.poNumber?.trim()
  ) {
    results.push({
      id: 'policy-missing-po',
      category: 'policy',
      title: `Missing Purchase Order above ${formatAmt(inv.currency, policy.poRequiredAbove)}`,
      severity: 'warn',
      detail: `Council standing orders require a PO reference for invoices over ${formatAmt(inv.currency, policy.poRequiredAbove)}. Request budget-holder sign-off or add PO.`,
      affectedFields: ['poNumber', 'grandTotal'],
    });
  } else if (inv.poNumber?.trim()) {
    results.push({
      id: 'policy-po-present',
      category: 'policy',
      title: 'Purchase Order number captured',
      severity: 'pass',
      detail: `PO reference "${inv.poNumber}" attached for 3-way matching.`,
      affectedFields: [],
    });
  }

  if (
    inv.grandTotal !== null &&
    Math.abs(inv.grandTotal) >= policy.highValueApprovalThreshold
  ) {
    results.push({
      id: 'policy-high-value',
      category: 'policy',
      title: 'High-value dual sign-off required',
      severity: 'warn',
      detail: `Total exceeds ${formatAmt(inv.currency, policy.highValueApprovalThreshold)} — requires Finance Manager countersignature.`,
      affectedFields: ['grandTotal'],
    });
  }

  return results;
}

function checkOcrQuality(confidence: number, inv: InvoiceData): TrustCheck {
  if (confidence < 65) {
    return {
      id: 'ocr-low',
      category: 'ocr_quality',
      title: `Low scan legibility (${Math.round(confidence)}% OCR confidence)`,
      severity: 'warn',
      detail: `Scan was noisy or skewed; inspect invoice number "${inv.invoiceNumber || '?'}" and totals directly against the image.`,
      affectedFields: ['invoiceNumber', 'grandTotal'],
    };
  }
  return {
    id: 'ocr-good',
    category: 'ocr_quality',
    title: `Readable scan (${Math.round(confidence)}% OCR confidence)`,
    severity: 'pass',
    detail: 'Optical character recognition completed cleanly.',
    affectedFields: [],
  };
}

export function formatAmt(currency: string, val: number): string {
  const sym = currency === 'USD' ? '$' : currency === 'EUR' ? '€' : '£';
  const sign = val < 0 ? '-' : '';
  return `${sign}${sym}${Math.abs(val).toFixed(2)}`;
}
