import React, { useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  History,
  Lock,
  OctagonAlert,
  Plus,
  ShieldAlert,
  Trash2,
  Undo2,
} from 'lucide-react';
import { formatAmt } from '../engine/verifier';
import { round2 } from '../engine/normalize';
import {
  InvoiceData,
  LedgerEntry,
  LineItem,
  ProcessedInvoice,
  TrustCheck,
} from '../types/invoice';

interface TriageWorkbenchProps {
  invoice: ProcessedInvoice;
  ledger: LedgerEntry[];
  onUpdateData: (updated: InvoiceData, fieldLabel?: string) => void;
  onApprove: (overrideReason?: string) => void;
  onUnapprove: () => void;
}

export const TriageWorkbench: React.FC<TriageWorkbenchProps> = ({
  invoice,
  ledger,
  onUpdateData,
  onApprove,
  onUnapprove,
}) => {
  const [overrideNote, setOverrideNote] = useState('');
  const [showPassedChecks, setShowPassedChecks] = useState(false);
  const [showAuditTrail, setShowAuditTrail] = useState(false);

  const d = invoice.currentData;
  const init = invoice.initialExtracted;

  const flaggedFields = new Map<string, 'fail' | 'warn'>();
  for (const chk of invoice.checks) {
    if (chk.severity === 'pass') continue;
    for (const f of chk.affectedFields) {
      if (flaggedFields.get(f) !== 'fail') {
        flaggedFields.set(f, chk.severity);
      }
    }
  }

  const failAndWarnChecks = invoice.checks.filter((c) => c.severity !== 'pass');
  const passChecks = invoice.checks.filter((c) => c.severity === 'pass');

  const updateField = <K extends keyof InvoiceData>(
    key: K,
    value: InvoiceData[K],
    label: string
  ) => {
    onUpdateData({ ...d, [key]: value }, label);
  };

  const updateLineItem = (idx: number, patch: Partial<LineItem>) => {
    const next = d.lineItems.map((item, i) =>
      i === idx ? { ...item, ...patch } : item
    );
    onUpdateData({ ...d, lineItems: next }, `Line item #${idx + 1}`);
  };

  const addLineItem = () => {
    const next: LineItem[] = [
      ...d.lineItems,
      {
        id: `li-${Date.now()}`,
        description: 'Additional item',
        quantity: 1,
        unitPrice: 0,
        vatRate: 20,
        lineTotal: 0,
      },
    ];
    onUpdateData({ ...d, lineItems: next }, 'Added line item');
  };

  const removeLineItem = (idx: number) => {
    const next = d.lineItems.filter((_, i) => i !== idx);
    onUpdateData({ ...d, lineItems: next }, `Removed line item #${idx + 1}`);
  };

  const needsOverrideReason = invoice.verdict !== 'SAFE_TO_APPROVE';
  const canSubmitApproval =
    !needsOverrideReason || overrideNote.trim().length >= 5;

  return (
    <section className="flex h-full min-h-0 flex-col overflow-y-auto bg-white">
      {/* Verdict Banner */}
      <div className="border-b border-slate-200 p-4">
        <VerdictBanner
          invoice={invoice}
          failCount={invoice.checks.filter((c) => c.severity === 'fail').length}
          warnCount={invoice.checks.filter((c) => c.severity === 'warn').length}
        />

        {/* Actionable Checks */}
        <div className="mt-3 space-y-2">
          {failAndWarnChecks.map((chk) => (
            <CheckCard key={chk.id} check={chk} ledger={ledger} />
          ))}

          {passChecks.length > 0 && (
            <div>
              <button
                type="button"
                onClick={() => setShowPassedChecks((s) => !s)}
                className="inline-flex items-center gap-1 text-xs font-medium text-emerald-700 hover:text-emerald-800"
              >
                {showPassedChecks ? (
                  <ChevronUp className="h-3.5 w-3.5" />
                ) : (
                  <ChevronDown className="h-3.5 w-3.5" />
                )}
                <span>
                  {passChecks.length} deterministic verification check
                  {passChecks.length > 1 ? 's' : ''} passed
                </span>
              </button>
              {showPassedChecks && (
                <div className="mt-2 space-y-1.5">
                  {passChecks.map((chk) => (
                    <CheckCard key={chk.id} check={chk} ledger={ledger} />
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Extracted & Editable Fields */}
      <div className="space-y-5 p-4">
        <div className="flex items-center justify-between">
          <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
            Extracted Invoice Fields (Click to Edit)
          </h2>
          <label className="inline-flex cursor-pointer items-center gap-1.5 text-xs font-medium text-slate-700">
            <input
              type="checkbox"
              checked={d.isCreditNote}
              onChange={(e) =>
                updateField('isCreditNote', e.target.checked, 'Credit Note flag')
              }
              className="rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
            />
            <span>Credit Note</span>
          </label>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <FieldInput
            label="Vendor / Supplier Name"
            value={d.vendorName}
            initialValue={init.vendorName}
            flag={flaggedFields.get('vendorName')}
            onChange={(v) => updateField('vendorName', v, 'Vendor Name')}
          />
          <FieldInput
            label="Invoice Number"
            value={d.invoiceNumber}
            initialValue={init.invoiceNumber}
            flag={flaggedFields.get('invoiceNumber')}
            mono
            onChange={(v) => updateField('invoiceNumber', v, 'Invoice Number')}
          />
          <FieldInput
            label="Purchase Order (PO #)"
            value={d.poNumber ?? ''}
            initialValue={init.poNumber ?? ''}
            flag={flaggedFields.get('poNumber')}
            placeholder="e.g. PO-77412"
            mono
            onChange={(v) =>
              updateField('poNumber', v.trim() ? v : undefined, 'PO Number')
            }
          />
          <FieldInput
            label="Supplier VAT Number"
            value={d.vendorVatNumber ?? ''}
            initialValue={init.vendorVatNumber ?? ''}
            placeholder="e.g. GB 123456789"
            mono
            onChange={(v) =>
              updateField(
                'vendorVatNumber',
                v.trim() ? v : undefined,
                'VAT Number'
              )
            }
          />
          <FieldInput
            label="Invoice Date (YYYY-MM-DD)"
            value={d.invoiceDate}
            initialValue={init.invoiceDate}
            flag={flaggedFields.get('invoiceDate')}
            mono
            onChange={(v) => updateField('invoiceDate', v, 'Invoice Date')}
          />
          <FieldInput
            label="Due Date (YYYY-MM-DD)"
            value={d.dueDate ?? ''}
            initialValue={init.dueDate ?? ''}
            flag={flaggedFields.get('dueDate')}
            mono
            onChange={(v) =>
              updateField('dueDate', v.trim() ? v : undefined, 'Due Date')
            }
          />
        </div>

        {/* Totals Grid */}
        <div className="grid grid-cols-2 gap-3 rounded-xl border border-slate-200 bg-slate-50/70 p-3 sm:grid-cols-4">
          <div>
            <label className="block text-[11px] font-medium text-slate-600">
              Currency
            </label>
            <select
              value={d.currency}
              onChange={(e) =>
                updateField('currency', e.target.value, 'Currency')
              }
              className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-900 focus:border-indigo-500 focus:outline-none"
            >
              <option value="GBP">GBP (£)</option>
              <option value="EUR">EUR (€)</option>
              <option value="USD">USD ($)</option>
            </select>
          </div>

          <NumberFieldInput
            label="Subtotal"
            value={d.subtotal}
            initialValue={init.subtotal}
            flag={flaggedFields.get('subtotal')}
            onChange={(v) => updateField('subtotal', v, 'Subtotal')}
          />
          <NumberFieldInput
            label="VAT / Tax"
            value={d.taxTotal}
            initialValue={init.taxTotal}
            flag={flaggedFields.get('taxTotal')}
            onChange={(v) => updateField('taxTotal', v, 'VAT Total')}
          />
          <NumberFieldInput
            label="Grand Total"
            value={d.grandTotal}
            initialValue={init.grandTotal}
            flag={flaggedFields.get('grandTotal')}
            bold
            onChange={(v) => updateField('grandTotal', v, 'Grand Total')}
          />
        </div>

        {/* Line Items Table */}
        <div>
          <div className="mb-2 flex items-center justify-between">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              Line Items ({d.lineItems.length})
            </h3>
            <button
              type="button"
              onClick={addLineItem}
              className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-50"
            >
              <Plus className="h-3 w-3" />
              <span>Add row</span>
            </button>
          </div>

          <div className="overflow-x-auto rounded-lg border border-slate-200">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold text-slate-600">
                <tr>
                  <th className="px-2.5 py-2">Description</th>
                  <th className="w-16 px-2 py-2 text-right">Qty</th>
                  <th className="w-24 px-2 py-2 text-right">Unit</th>
                  <th className="w-24 px-2 py-2 text-right">Total</th>
                  <th className="w-8 px-1 py-2"></th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {d.lineItems.length === 0 ? (
                  <tr>
                    <td
                      colSpan={5}
                      className="px-3 py-4 text-center text-xs text-slate-400"
                    >
                      No line items extracted. Add rows manually if required for PO matching.
                    </td>
                  </tr>
                ) : (
                  d.lineItems.map((item, idx) => {
                    const mathOk =
                      Math.abs(
                        round2(item.quantity * item.unitPrice) - item.lineTotal
                      ) <= 0.02;
                    return (
                      <tr
                        key={item.id}
                        className={mathOk ? 'bg-white' : 'bg-amber-50/70'}
                      >
                        <td className="px-2 py-1.5">
                          <input
                            type="text"
                            value={item.description}
                            onChange={(e) =>
                              updateLineItem(idx, { description: e.target.value })
                            }
                            className="w-full rounded border border-transparent bg-transparent px-1 py-0.5 text-xs text-slate-800 focus:border-slate-300 focus:bg-white focus:outline-none"
                          />
                        </td>
                        <td className="px-1.5 py-1.5">
                          <input
                            type="number"
                            step="any"
                            value={item.quantity}
                            onChange={(e) =>
                              updateLineItem(idx, {
                                quantity: Number(e.target.value) || 0,
                              })
                            }
                            className="w-full rounded border border-transparent bg-transparent px-1 py-0.5 text-right font-mono text-xs focus:border-slate-300 focus:bg-white focus:outline-none"
                          />
                        </td>
                        <td className="px-1.5 py-1.5">
                          <input
                            type="number"
                            step="0.01"
                            value={item.unitPrice}
                            onChange={(e) =>
                              updateLineItem(idx, {
                                unitPrice: Number(e.target.value) || 0,
                              })
                            }
                            className="w-full rounded border border-transparent bg-transparent px-1 py-0.5 text-right font-mono text-xs focus:border-slate-300 focus:bg-white focus:outline-none"
                          />
                        </td>
                        <td className="px-1.5 py-1.5">
                          <input
                            type="number"
                            step="0.01"
                            value={item.lineTotal}
                            onChange={(e) =>
                              updateLineItem(idx, {
                                lineTotal: Number(e.target.value) || 0,
                              })
                            }
                            className={`w-full rounded border border-transparent bg-transparent px-1 py-0.5 text-right font-mono text-xs font-semibold focus:border-slate-300 focus:bg-white focus:outline-none ${
                              mathOk ? 'text-slate-900' : 'text-amber-700'
                            }`}
                          />
                        </td>
                        <td className="px-1 py-1.5 text-center">
                          <button
                            type="button"
                            onClick={() => removeLineItem(idx)}
                            className="rounded p-1 text-slate-300 hover:bg-slate-100 hover:text-rose-600"
                            title="Remove row"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>

        {/* Clerk Approval / Override Gate */}
        <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
          {invoice.clerkApproved ? (
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2 text-emerald-800">
                <CheckCircle2 className="h-5 w-5 text-emerald-600" />
                <div>
                  <p className="text-xs font-semibold">
                    Approved & added to Council Payment Batch
                  </p>
                  {invoice.overrideReason && (
                    <p className="text-[11px] text-slate-600">
                      Clerk note: “{invoice.overrideReason}”
                    </p>
                  )}
                </div>
              </div>
              <button
                type="button"
                onClick={onUnapprove}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100"
              >
                <Undo2 className="h-3.5 w-3.5" />
                <span>Reopen for Edit</span>
              </button>
            </div>
          ) : (
            <div className="space-y-3">
              {needsOverrideReason && (
                <div>
                  <label className="flex items-center gap-1.5 text-xs font-semibold text-slate-800">
                    <Lock className="h-3.5 w-3.5 text-amber-600" />
                    <span>
                      {invoice.verdict === 'BLOCKED_HOLD'
                        ? 'Blocked — fix the issue above OR enter Senior Approver override reason:'
                        : 'Warning present — fix above OR enter Clerk verification note to approve:'}
                    </span>
                  </label>
                  <input
                    type="text"
                    value={overrideNote}
                    onChange={(e) => setOverrideNote(e.target.value)}
                    placeholder="e.g. Verified with supplier & budget holder Emma Davies (PO-88120)"
                    className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 focus:border-indigo-500 focus:outline-none"
                  />
                </div>
              )}

              <div className="flex items-center justify-between gap-3">
                <p className="text-[11px] text-slate-500">
                  Approving logs this invoice in the Duplicate Shield ledger.
                </p>
                <button
                  type="button"
                  disabled={!canSubmitApproval}
                  onClick={() => {
                    onApprove(
                      needsOverrideReason ? overrideNote.trim() : undefined
                    );
                    setOverrideNote('');
                  }}
                  className={`inline-flex items-center gap-1.5 rounded-lg px-4 py-2 text-xs font-semibold text-white shadow-sm transition disabled:cursor-not-allowed disabled:bg-slate-300 ${
                    invoice.verdict === 'BLOCKED_HOLD'
                      ? 'bg-rose-600 hover:bg-rose-700'
                      : invoice.verdict === 'NEEDS_HUMAN_LOOK'
                        ? 'bg-amber-600 hover:bg-amber-700'
                        : 'bg-emerald-600 hover:bg-emerald-700'
                  }`}
                >
                  <CheckCircle2 className="h-4 w-4" />
                  <span>
                    {invoice.verdict === 'SAFE_TO_APPROVE'
                      ? 'Approve for Payment Batch'
                      : invoice.verdict === 'BLOCKED_HOLD'
                        ? 'Override Hold & Approve'
                        : 'Confirm & Approve'}
                  </span>
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Audit Trail */}
        <div className="border-t border-slate-200 pt-3">
          <button
            type="button"
            onClick={() => setShowAuditTrail((s) => !s)}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 hover:text-slate-900"
          >
            <History className="h-3.5 w-3.5" />
            <span>Audit Trail ({invoice.auditTrail.length} events)</span>
          </button>

          {showAuditTrail && (
            <ul className="mt-2 space-y-1.5 rounded-lg border border-slate-200 bg-slate-50 p-3 text-[11px]">
              {invoice.auditTrail.map((ev, i) => (
                <li key={i} className="flex items-start justify-between gap-2">
                  <div>
                    <span
                      className={`mr-1.5 inline-block rounded px-1.5 py-0.5 font-semibold ${
                        ev.actor === 'Clerk'
                          ? 'bg-indigo-100 text-indigo-800'
                          : 'bg-slate-200 text-slate-700'
                      }`}
                    >
                      {ev.actor}
                    </span>
                    <span className="text-slate-800">{ev.action}</span>
                    {ev.note && (
                      <span className="ml-1 text-slate-500">— {ev.note}</span>
                    )}
                  </div>
                  <span className="shrink-0 font-mono text-[10px] text-slate-400">
                    {ev.timestamp.slice(11, 19)}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </section>
  );
};

const VerdictBanner: React.FC<{
  invoice: ProcessedInvoice;
  failCount: number;
  warnCount: number;
}> = ({ invoice, failCount, warnCount }) => {
  if (invoice.clerkApproved) {
    return (
      <div className="flex items-center gap-3 rounded-xl border border-emerald-200 bg-emerald-50 p-3.5">
        <CheckCircle2 className="h-6 w-6 shrink-0 text-emerald-600" />
        <div>
          <h3 className="text-sm font-bold text-emerald-950">
            APPROVED FOR PAYMENT BATCH
          </h3>
          <p className="text-xs text-emerald-800">
            Verified by clerk and locked into the Duplicate Payment Shield.
          </p>
        </div>
      </div>
    );
  }

  if (invoice.verdict === 'BLOCKED_HOLD') {
    return (
      <div className="flex items-center gap-3 rounded-xl border border-rose-200 bg-rose-50 p-3.5">
        <OctagonAlert className="h-6 w-6 shrink-0 text-rose-600" />
        <div>
          <h3 className="text-sm font-bold text-rose-950">
            BLOCKED — DO NOT PAY ({failCount} critical issue
            {failCount > 1 ? 's' : ''})
          </h3>
          <p className="text-xs text-rose-800">
            Payment hold triggered by deterministic audit checks. Resolve or escalate before batching.
          </p>
        </div>
      </div>
    );
  }

  if (invoice.verdict === 'NEEDS_HUMAN_LOOK') {
    return (
      <div className="flex items-center gap-3 rounded-xl border border-amber-200 bg-amber-50 p-3.5">
        <AlertTriangle className="h-6 w-6 shrink-0 text-amber-600" />
        <div>
          <h3 className="text-sm font-bold text-amber-950">
            NEEDS HUMAN LOOK ({warnCount} warning{warnCount > 1 ? 's' : ''})
          </h3>
          <p className="text-xs text-amber-800">
            Core totals look consistent, but council policy or scan quality needs a clerk check.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="flex items-center gap-3 rounded-xl border border-emerald-200 bg-emerald-50 p-3.5">
      <CheckCircle2 className="h-6 w-6 shrink-0 text-emerald-600" />
      <div>
        <h3 className="text-sm font-bold text-emerald-950">
          SAFE TO APPROVE
        </h3>
        <p className="text-xs text-emerald-800">
          Math reconciles, PO & dates are valid, and no duplicate exists in the council ledger.
        </p>
      </div>
    </div>
  );
};

const CheckCard: React.FC<{ check: TrustCheck; ledger: LedgerEntry[] }> = ({
  check,
  ledger,
}) => {
  const matched = check.matchedLedgerId
    ? ledger.find((e) => e.id === check.matchedLedgerId)
    : undefined;

  const styles =
    check.severity === 'fail'
      ? 'border-rose-200 bg-rose-50/70 text-rose-900'
      : check.severity === 'warn'
        ? 'border-amber-200 bg-amber-50/70 text-amber-900'
        : 'border-emerald-200 bg-emerald-50/60 text-emerald-900';

  const Icon =
    check.severity === 'fail'
      ? ShieldAlert
      : check.severity === 'warn'
        ? AlertTriangle
        : CheckCircle2;

  return (
    <div className={`rounded-lg border p-2.5 text-xs ${styles}`}>
      <div className="flex items-start gap-2">
        <Icon className="mt-0.5 h-4 w-4 shrink-0" />
        <div className="min-w-0 flex-1">
          <p className="font-semibold">{check.title}</p>
          <p className="mt-0.5 text-[11px] opacity-90">{check.detail}</p>

          {matched && (
            <div className="mt-2 rounded border border-current/20 bg-white/80 p-2 text-[11px] text-slate-800">
              <div className="flex items-center justify-between font-semibold">
                <span>Matched Paid Record: {matched.id}</span>
                <span className="rounded bg-slate-900 px-1.5 py-0.5 text-[10px] text-white">
                  {matched.status}
                </span>
              </div>
              <div className="mt-1 grid grid-cols-2 gap-x-3 gap-y-0.5 text-[11px] text-slate-600">
                <span>Vendor: {matched.vendorName}</span>
                <span>Inv #: {matched.invoiceNumber}</span>
                <span>Date: {matched.invoiceDate}</span>
                <span>
                  Paid: {formatAmt(matched.currency, matched.grandTotal)} (
                  {matched.paidAt})
                </span>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

const FieldInput: React.FC<{
  label: string;
  value: string;
  initialValue: string;
  placeholder?: string;
  flag?: 'fail' | 'warn';
  mono?: boolean;
  onChange: (val: string) => void;
}> = ({ label, value, initialValue, placeholder, flag, mono, onChange }) => {
  const edited = value !== initialValue;
  const ring =
    flag === 'fail'
      ? 'border-rose-400 bg-rose-50/40 focus:border-rose-600'
      : flag === 'warn'
        ? 'border-amber-400 bg-amber-50/40 focus:border-amber-600'
        : 'border-slate-300 bg-white focus:border-indigo-500';

  return (
    <div>
      <div className="flex items-center justify-between">
        <label className="text-[11px] font-medium text-slate-600">{label}</label>
        {edited && (
          <span
            className="text-[10px] font-medium text-indigo-600"
            title={`Originally extracted: ${initialValue || '(empty)'}`}
          >
            Edited
          </span>
        )}
      </div>
      <input
        type="text"
        value={value}
        placeholder={placeholder}
        onChange={(e) => onChange(e.target.value)}
        className={`mt-1 w-full rounded-lg border px-2.5 py-1.5 text-xs text-slate-900 focus:outline-none ${ring} ${
          mono ? 'font-mono' : ''
        }`}
      />
    </div>
  );
};

const NumberFieldInput: React.FC<{
  label: string;
  value: number | null;
  initialValue: number | null;
  flag?: 'fail' | 'warn';
  bold?: boolean;
  onChange: (val: number | null) => void;
}> = ({ label, value, initialValue, flag, bold, onChange }) => {
  const edited = value !== initialValue;
  const ring =
    flag === 'fail'
      ? 'border-rose-400 bg-rose-50/50 focus:border-rose-600'
      : flag === 'warn'
        ? 'border-amber-400 bg-amber-50/50 focus:border-amber-600'
        : 'border-slate-300 bg-white focus:border-indigo-500';

  return (
    <div>
      <div className="flex items-center justify-between">
        <label className="text-[11px] font-medium text-slate-600">{label}</label>
        {edited && (
          <span className="text-[10px] font-medium text-indigo-600">Edited</span>
        )}
      </div>
      <input
        type="number"
        step="0.01"
        value={value ?? ''}
        onChange={(e) => {
          const raw = e.target.value;
          if (raw === '') onChange(null);
          else {
            const num = Number(raw);
            if (Number.isFinite(num)) onChange(num);
          }
        }}
        className={`mt-1 w-full rounded-lg border px-2.5 py-1.5 text-right font-mono text-xs text-slate-900 focus:outline-none ${ring} ${
          bold ? 'font-bold' : ''
        }`}
      />
    </div>
  );
};
