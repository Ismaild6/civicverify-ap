import { useEffect, useState } from 'react';
import {
  CheckCircle2,
  FileSearch,
  FlaskConical,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import { DocumentViewer } from './components/DocumentViewer';
import { Header } from './components/Header';
import { LedgerDrawer } from './components/LedgerDrawer';
import { SettingsModal } from './components/SettingsModal';
import { TriageWorkbench } from './components/TriageWorkbench';
import { UploadQueue } from './components/UploadQueue';
import { SEED_LEDGER } from './data/seedLedger';
import { extractInvoiceFromFile } from './engine/aiExtractor';
import { buildPaymentBatchCsv, triggerFileDownload } from './engine/exportBatch';
import { homoglyphInvoiceKey, normalizeVendorName } from './engine/normalize';
import { computeSha256Hex } from './engine/pdfAndOcr';
import { DEFAULT_COUNCIL_POLICY, verifyInvoice } from './engine/verifier';
import {
  CouncilPolicyConfig,
  InvoiceData,
  LedgerEntry,
  ProcessedInvoice,
} from './types/invoice';

const SAMPLE_FILES = [
  '01-clean-facilities-invoice.pdf',
  '02-messy-scan-highway-maintenance.png',
  '03-math-mismatch-it-services.pdf',
  '04-duplicate-trap-thames-water.pdf',
  '05-ocr-lookalike-duplicate-O-vs-0.png',
  '06-missing-po-high-value-catering.pdf',
  '07-credit-note-mixed-vat.pdf',
];

const STORAGE_LEDGER_KEY = 'civicverify_ledger_v1';
const STORAGE_APIKEY_KEY = 'civicverify_gemini_key_v1';

export function App() {
  const [ledger, setLedger] = useState<LedgerEntry[]>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_LEDGER_KEY);
      if (saved) return JSON.parse(saved);
    } catch {
      // ignore storage failure
    }
    return SEED_LEDGER;
  });

  const [geminiApiKey, setGeminiApiKey] = useState<string>(() => {
    try {
      return localStorage.getItem(STORAGE_APIKEY_KEY) ?? '';
    } catch {
      return '';
    }
  });

  const [policy, setPolicy] = useState<CouncilPolicyConfig>(DEFAULT_COUNCIL_POLICY);
  const [invoices, setInvoices] = useState<ProcessedInvoice[]>([]);
  const [pageImagesMap, setPageImagesMap] = useState<Record<string, string[]>>({});
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [processingMessage, setProcessingMessage] = useState<string | null>(null);
  const [ledgerOpen, setLedgerOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_LEDGER_KEY, JSON.stringify(ledger));
    } catch {
      // ignore
    }
  }, [ledger]);

  const selectedInvoice = invoices.find((i) => i.id === selectedId) ?? null;

  const processFiles = async (files: File[]) => {
    let firstAddedId: string | null = null;

    for (let idx = 0; idx < files.length; idx++) {
      const file = files[idx];
      setProcessingMessage(
        `(${idx + 1}/${files.length}) Processing ${file.name}...`
      );
      try {
        const buffer = await file.arrayBuffer();
        const fileHash = await computeSha256Hex(buffer);

        const extracted = await extractInvoiceFromFile(file, {
          geminiApiKey,
          onProgress: (msg) =>
            setProcessingMessage(`(${idx + 1}/${files.length}) ${file.name}: ${msg}`),
        });

        const verification = verifyInvoice(extracted.data, {
          fileHash,
          ocrConfidence: extracted.ocrConfidence,
          ledger,
          policy,
        });

        const id = `inv-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
        if (!firstAddedId) firstAddedId = id;

        const record: ProcessedInvoice = {
          id,
          fileName: file.name,
          fileSize: file.size,
          fileType: file.type,
          fileHash,
          previewUrl: extracted.pageImages[0],
          isPdf:
            file.type === 'application/pdf' ||
            file.name.toLowerCase().endsWith('.pdf'),
          extractionMethod: extracted.method,
          extractionMs: extracted.extractionMs,
          rawText: extracted.rawText,
          ocrConfidence: extracted.ocrConfidence,
          initialExtracted: extracted.data,
          currentData: extracted.data,
          verdict: verification.verdict,
          checks: verification.checks,
          clerkApproved: false,
          auditTrail: [
            {
              timestamp: new Date().toISOString(),
              actor: 'AI/Parser',
              action: `Extracted via ${extracted.method} in ${extracted.extractionMs}ms`,
              note: `Initial verdict: ${verification.verdict}`,
            },
          ],
          createdAt: new Date().toISOString(),
        };

        setPageImagesMap((prev) => ({
          ...prev,
          [id]: extracted.pageImages,
        }));
        setInvoices((prev) => [...prev, record]);
      } catch (err) {
        console.error(`Failed processing ${file.name}:`, err);
      }
    }

    if (firstAddedId && !selectedId) {
      setSelectedId(firstAddedId);
    } else if (firstAddedId) {
      setSelectedId(firstAddedId);
    }
    setProcessingMessage(null);
  };

  const handleLoadSamples = async () => {
    setProcessingMessage('Fetching 7 challenge test invoices...');
    try {
      const files: File[] = [];
      for (const name of SAMPLE_FILES) {
        const res = await fetch(`/samples/${name}`);
        if (!res.ok) continue;
        const blob = await res.blob();
        const mime = name.endsWith('.pdf') ? 'application/pdf' : 'image/png';
        files.push(new File([blob], name, { type: mime }));
      }
      if (files.length > 0) {
        await processFiles(files);
      } else {
        setProcessingMessage(null);
      }
    } catch (err) {
      console.error('Failed to load samples:', err);
      setProcessingMessage(null);
    }
  };

  const reverifyAllWith = (
    nextLedger: LedgerEntry[],
    nextPolicy: CouncilPolicyConfig
  ) => {
    setInvoices((prev) =>
      prev.map((inv) => {
        if (inv.clerkApproved) return inv;
        const v = verifyInvoice(inv.currentData, {
          fileHash: inv.fileHash,
          ocrConfidence: inv.ocrConfidence,
          ledger: nextLedger,
          policy: nextPolicy,
        });
        return { ...inv, verdict: v.verdict, checks: v.checks };
      })
    );
  };

  const handleUpdateInvoiceData = (
    id: string,
    updated: InvoiceData,
    fieldLabel?: string
  ) => {
    setInvoices((prev) =>
      prev.map((inv) => {
        if (inv.id !== id) return inv;
        const verification = verifyInvoice(updated, {
          fileHash: inv.fileHash,
          ocrConfidence: inv.ocrConfidence,
          ledger,
          policy,
        });
        return {
          ...inv,
          currentData: updated,
          verdict: verification.verdict,
          checks: verification.checks,
          clerkApproved: false,
          auditTrail: [
            ...inv.auditTrail,
            {
              timestamp: new Date().toISOString(),
              actor: 'Clerk',
              action: `Updated ${fieldLabel ?? 'invoice field'}`,
              note: `Verdict updated to ${verification.verdict}`,
            },
          ],
        };
      })
    );
  };

  const handleApproveInvoice = (id: string, overrideReason?: string) => {
    const target = invoices.find((i) => i.id === id);
    if (!target) return;

    const newLedgerEntry: LedgerEntry = {
      id: `BATCH-${target.id.slice(-5).toUpperCase()}`,
      vendorName: target.currentData.vendorName,
      normalizedVendor: normalizeVendorName(target.currentData.vendorName),
      invoiceNumber: target.currentData.invoiceNumber,
      homoglyphInvoiceKey: homoglyphInvoiceKey(target.currentData.invoiceNumber),
      invoiceDate: target.currentData.invoiceDate,
      grandTotal: target.currentData.grandTotal ?? 0,
      currency: target.currentData.currency,
      status: 'APPROVED_BATCH',
      paidAt: new Date().toISOString().slice(0, 10),
      department: 'Queued Batch',
      fileHash: target.fileHash,
    };

    const nextLedger = [newLedgerEntry, ...ledger];
    setLedger(nextLedger);

    setInvoices((prev) =>
      prev.map((inv) => {
        if (inv.id === id) {
          return {
            ...inv,
            clerkApproved: true,
            overrideReason,
            auditTrail: [
              ...inv.auditTrail,
              {
                timestamp: new Date().toISOString(),
                actor: 'Clerk',
                action: overrideReason
                  ? 'Approved with override note'
                  : 'Approved for payment batch',
                note: overrideReason,
              },
            ],
          };
        }
        // Re-verify remaining unapproved invoices against updated ledger
        if (!inv.clerkApproved) {
          const v = verifyInvoice(inv.currentData, {
            fileHash: inv.fileHash,
            ocrConfidence: inv.ocrConfidence,
            ledger: nextLedger,
            policy,
          });
          return { ...inv, verdict: v.verdict, checks: v.checks };
        }
        return inv;
      })
    );
  };

  const handleUnapproveInvoice = (id: string) => {
    const batchId = `BATCH-${id.slice(-5).toUpperCase()}`;
    const nextLedger = ledger.filter((e) => e.id !== batchId);
    setLedger(nextLedger);

    setInvoices((prev) =>
      prev.map((inv) => {
        if (inv.id === id) {
          const v = verifyInvoice(inv.currentData, {
            fileHash: inv.fileHash,
            ocrConfidence: inv.ocrConfidence,
            ledger: nextLedger,
            policy,
          });
          return {
            ...inv,
            clerkApproved: false,
            overrideReason: undefined,
            verdict: v.verdict,
            checks: v.checks,
            auditTrail: [
              ...inv.auditTrail,
              {
                timestamp: new Date().toISOString(),
                actor: 'Clerk',
                action: 'Reopened from payment batch',
              },
            ],
          };
        }
        if (!inv.clerkApproved) {
          const v = verifyInvoice(inv.currentData, {
            fileHash: inv.fileHash,
            ocrConfidence: inv.ocrConfidence,
            ledger: nextLedger,
            policy,
          });
          return { ...inv, verdict: v.verdict, checks: v.checks };
        }
        return inv;
      })
    );
  };

  const handleAddManualInvoice = () => {
    const id = `inv-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    const today = new Date().toISOString().slice(0, 10);
    const blankData: InvoiceData = {
      vendorName: '',
      invoiceNumber: '',
      poNumber: '',
      invoiceDate: today,
      currency: 'GBP',
      isCreditNote: false,
      lineItems: [
        {
          id: `li-${Date.now()}`,
          description: 'Service / Item',
          quantity: 1,
          unitPrice: 0,
          vatRate: 20,
          lineTotal: 0,
        },
      ],
      subtotal: 0,
      taxTotal: 0,
      grandTotal: 0,
    };

    const verification = verifyInvoice(blankData, {
      ledger,
      policy,
    });

    const record: ProcessedInvoice = {
      id,
      fileName: 'Manual Entry',
      fileSize: 0,
      fileType: 'manual',
      fileHash: `manual-${id}`,
      isPdf: false,
      extractionMethod: 'manual',
      extractionMs: 0,
      rawText: 'Entered manually by clerk.',
      initialExtracted: blankData,
      currentData: blankData,
      verdict: verification.verdict,
      checks: verification.checks,
      clerkApproved: false,
      auditTrail: [
        {
          timestamp: new Date().toISOString(),
          actor: 'Clerk',
          action: 'Created manual invoice entry',
        },
      ],
      createdAt: new Date().toISOString(),
    };

    setInvoices((prev) => [record, ...prev]);
    setSelectedId(id);
  };

  const handleRemoveInvoice = (id: string) => {
    const batchId = `BATCH-${id.slice(-5).toUpperCase()}`;
    const hasBatch = ledger.some((e) => e.id === batchId);
    const nextLedger = hasBatch ? ledger.filter((e) => e.id !== batchId) : ledger;
    if (hasBatch) setLedger(nextLedger);

    setPageImagesMap((prev) => {
      const copy = { ...prev };
      delete copy[id];
      return copy;
    });

    setInvoices((prev) => {
      const remaining = prev
        .filter((i) => i.id !== id)
        .map((inv) => {
          if (!hasBatch || inv.clerkApproved) return inv;
          const v = verifyInvoice(inv.currentData, {
            fileHash: inv.fileHash,
            ocrConfidence: inv.ocrConfidence,
            ledger: nextLedger,
            policy,
          });
          return { ...inv, verdict: v.verdict, checks: v.checks };
        });

      if (selectedId === id) {
        setSelectedId(remaining[0]?.id ?? null);
      }
      return remaining;
    });
  };

  const handleClearAllInvoices = () => {
    const nextLedger = ledger.filter((e) => e.status !== 'APPROVED_BATCH');
    setLedger(nextLedger);
    setInvoices([]);
    setPageImagesMap({});
    setSelectedId(null);
  };

  const handleAddLedgerEntry = (input: {
    vendorName: string;
    invoiceNumber: string;
    invoiceDate: string;
    grandTotal: number;
    department: string;
  }) => {
    const newEntry: LedgerEntry = {
      id: `LED-${Date.now().toString().slice(-4)}`,
      vendorName: input.vendorName,
      normalizedVendor: normalizeVendorName(input.vendorName),
      invoiceNumber: input.invoiceNumber,
      homoglyphInvoiceKey: homoglyphInvoiceKey(input.invoiceNumber),
      invoiceDate: input.invoiceDate,
      grandTotal: input.grandTotal,
      currency: 'GBP',
      status: 'PAID',
      paidAt: new Date().toISOString().slice(0, 10),
      department: input.department || 'General',
    };
    const nextLedger = [newEntry, ...ledger];
    setLedger(nextLedger);
    reverifyAllWith(nextLedger, policy);
  };

  const handleRemoveLedgerEntry = (ledgerId: string) => {
    const nextLedger = ledger.filter((e) => e.id !== ledgerId);
    setLedger(nextLedger);
    reverifyAllWith(nextLedger, policy);
  };

  const approvedInvoices = invoices.filter((i) => i.clerkApproved);

  const handleExportBatch = () => {
    if (approvedInvoices.length === 0) return;
    const csv = buildPaymentBatchCsv(approvedInvoices);
    const stamp = new Date().toISOString().slice(0, 10);
    triggerFileDownload(
      csv,
      `council-payment-batch-${stamp}.csv`,
      'text/csv;charset=utf-8'
    );
  };

  return (
    <div className="flex h-screen flex-col overflow-hidden bg-slate-50">
      <Header
        approvedCount={approvedInvoices.length}
        ledgerCount={ledger.length}
        hasGeminiKey={Boolean(geminiApiKey)}
        onOpenLedger={() => setLedgerOpen(true)}
        onOpenSettings={() => setSettingsOpen(true)}
        onExportBatch={handleExportBatch}
      />

      <main className="grid min-h-0 flex-1 grid-cols-1 overflow-hidden lg:grid-cols-[300px_1fr_1.05fr]">
        <UploadQueue
          invoices={invoices}
          selectedId={selectedId}
          processingMessage={processingMessage}
          onFilesSelected={processFiles}
          onLoadSamples={handleLoadSamples}
          onAddManual={handleAddManualInvoice}
          onSelect={setSelectedId}
          onRemove={handleRemoveInvoice}
          onClearAll={handleClearAllInvoices}
        />

        {selectedInvoice ? (
          <>
            <DocumentViewer
              key={selectedInvoice.id}
              invoice={selectedInvoice}
              pageImages={pageImagesMap[selectedInvoice.id] ?? []}
            />
            <TriageWorkbench
              invoice={selectedInvoice}
              ledger={ledger}
              onUpdateData={(updated, field) =>
                handleUpdateInvoiceData(selectedInvoice.id, updated, field)
              }
              onApprove={(note) =>
                handleApproveInvoice(selectedInvoice.id, note)
              }
              onUnapprove={() => handleUnapproveInvoice(selectedInvoice.id)}
            />
          </>
        ) : (
          <div className="col-span-2 flex flex-col items-center justify-center p-8 text-center">
            <div className="max-w-lg rounded-2xl border border-slate-200 bg-white p-8 shadow-sm">
              <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-xl bg-slate-900 text-emerald-400">
                <ShieldCheck className="h-6 w-6" />
              </div>
              <h2 className="text-lg font-bold text-slate-900">
                Invoice Triage & Duplicate-Payment Shield
              </h2>
              <p className="mt-2 text-xs leading-relaxed text-slate-600">
                AI extracts vendor, invoice number, dates, PO, and line items — then a{' '}
                <strong>deterministic verification gate</strong> checks the math, flags
                missing POs, and blocks exact or OCR-lookalike duplicate invoices before
                any payment leaves the council.
              </p>

              <div className="mt-5 grid grid-cols-3 gap-2.5 text-left text-[11px]">
                <div className="rounded-lg border border-slate-200 bg-slate-50 p-2.5">
                  <Sparkles className="mb-1 h-4 w-4 text-indigo-600" />
                  <p className="font-semibold text-slate-900">1. Extract</p>
                  <p className="text-slate-500">
                    Local PDF/OCR or Gemini Vision
                  </p>
                </div>
                <div className="rounded-lg border border-slate-200 bg-slate-50 p-2.5">
                  <FileSearch className="mb-1 h-4 w-4 text-amber-600" />
                  <p className="font-semibold text-slate-900">2. Verify</p>
                  <p className="text-slate-500">
                    Math, VAT, PO & Duplicate Shield
                  </p>
                </div>
                <div className="rounded-lg border border-slate-200 bg-slate-50 p-2.5">
                  <CheckCircle2 className="mb-1 h-4 w-4 text-emerald-600" />
                  <p className="font-semibold text-slate-900">3. Approve</p>
                  <p className="text-slate-500">
                    Audit trail + ERP batch CSV
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={handleLoadSamples}
                disabled={Boolean(processingMessage)}
                className="mt-6 inline-flex items-center gap-2 rounded-xl bg-slate-900 px-5 py-2.5 text-xs font-semibold text-white shadow-sm transition hover:bg-slate-800 disabled:opacity-50"
              >
                <FlaskConical className="h-4 w-4 text-emerald-400" />
                <span>Load 7 Realistic & Messy Challenge Invoices</span>
              </button>
            </div>
          </div>
        )}
      </main>

      <LedgerDrawer
        open={ledgerOpen}
        ledger={ledger}
        onClose={() => setLedgerOpen(false)}
        onAddEntry={handleAddLedgerEntry}
        onRemoveEntry={handleRemoveLedgerEntry}
        onResetLedger={() => {
          setLedger(SEED_LEDGER);
          reverifyAllWith(SEED_LEDGER, policy);
        }}
      />

      <SettingsModal
        open={settingsOpen}
        geminiApiKey={geminiApiKey}
        policy={policy}
        onClose={() => setSettingsOpen(false)}
        onSave={(key, nextPolicy) => {
          setGeminiApiKey(key);
          try {
            if (key) localStorage.setItem(STORAGE_APIKEY_KEY, key);
            else localStorage.removeItem(STORAGE_APIKEY_KEY);
          } catch {
            // ignore
          }
          setPolicy(nextPolicy);
          reverifyAllWith(ledger, nextPolicy);
        }}
      />
    </div>
  );
}

export default App;
