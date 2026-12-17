export type ExtractionMethod = 'gemini-vision' | 'local-pdf-parser' | 'local-ocr-tesseract' | 'manual';

export type TriageStatus = 'SAFE_TO_APPROVE' | 'NEEDS_HUMAN_LOOK' | 'BLOCKED_HOLD';

export type CheckSeverity = 'pass' | 'warn' | 'fail';

export type CheckCategory =
  | 'math'
  | 'duplicate'
  | 'completeness'
  | 'policy'
  | 'dates'
  | 'ocr_quality';

export interface LineItem {
  id: string;
  description: string;
  quantity: number;
  unitPrice: number;
  vatRate?: number; // e.g. 20, 5, 0
  lineTotal: number;
}

export interface InvoiceData {
  vendorName: string;
  vendorVatNumber?: string;
  invoiceNumber: string;
  poNumber?: string;
  invoiceDate: string; // ISO YYYY-MM-DD when normalized, or raw string if invalid
  dueDate?: string;
  currency: string; // e.g. GBP, USD, EUR
  isCreditNote: boolean;
  lineItems: LineItem[];
  subtotal: number | null;
  taxTotal: number | null;
  grandTotal: number | null;
  paymentTerms?: string;
  bankLast4?: string;
}

export interface TrustCheck {
  id: string;
  category: CheckCategory;
  title: string;
  severity: CheckSeverity;
  detail: string;
  affectedFields: string[];
  matchedLedgerId?: string;
}

export interface AuditEntry {
  timestamp: string;
  actor: 'AI/Parser' | 'Clerk';
  action: string;
  field?: string;
  fromValue?: string;
  toValue?: string;
  note?: string;
}

export interface LedgerEntry {
  id: string;
  vendorName: string;
  normalizedVendor: string;
  invoiceNumber: string;
  homoglyphInvoiceKey: string;
  invoiceDate: string;
  grandTotal: number;
  currency: string;
  status: 'PAID' | 'APPROVED_BATCH';
  paidAt: string;
  department: string;
  fileHash?: string;
}

export interface CouncilPolicyConfig {
  poRequiredAbove: number; // e.g. 1000 GBP
  highValueApprovalThreshold: number; // e.g. 10000 GBP
  staleInvoiceDays: number; // e.g. 90 days
  nearDuplicateWindowDays: number; // e.g. 14 days
  mathTolerance: number; // e.g. 0.02
  expectedVatRates: number[]; // e.g. [0, 5, 20]
  referenceDate: string; // YYYY-MM-DD for deterministic checks
}

export interface ProcessedInvoice {
  id: string;
  fileName: string;
  fileSize: number;
  fileType: string;
  fileHash: string;
  previewUrl?: string;
  isPdf: boolean;
  extractionMethod: ExtractionMethod;
  extractionMs: number;
  rawText: string;
  ocrConfidence?: number; // 0-100 when Tesseract ran
  initialExtracted: InvoiceData;
  currentData: InvoiceData;
  verdict: TriageStatus;
  checks: TrustCheck[];
  clerkApproved: boolean;
  overrideReason?: string;
  auditTrail: AuditEntry[];
  createdAt: string;
}
