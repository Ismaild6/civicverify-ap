import React, { useState } from 'react';
import { Plus, RotateCcw, Shield, Trash2, X } from 'lucide-react';
import { formatAmt } from '../engine/verifier';
import { LedgerEntry } from '../types/invoice';

interface LedgerDrawerProps {
  open: boolean;
  ledger: LedgerEntry[];
  onClose: () => void;
  onAddEntry: (input: {
    vendorName: string;
    invoiceNumber: string;
    invoiceDate: string;
    grandTotal: number;
    department: string;
  }) => void;
  onRemoveEntry: (id: string) => void;
  onResetLedger: () => void;
}

export const LedgerDrawer: React.FC<LedgerDrawerProps> = ({
  open,
  ledger,
  onClose,
  onAddEntry,
  onRemoveEntry,
  onResetLedger,
}) => {
  const [showAdd, setShowAdd] = useState(false);
  const [vendorName, setVendorName] = useState('');
  const [invoiceNumber, setInvoiceNumber] = useState('');
  const [invoiceDate, setInvoiceDate] = useState(
    new Date().toISOString().slice(0, 10)
  );
  const [grandTotal, setGrandTotal] = useState('');
  const [department, setDepartment] = useState('General');

  if (!open) return null;

  const handleAddSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const amt = Number(grandTotal);
    if (!vendorName.trim() || !invoiceNumber.trim() || !Number.isFinite(amt)) {
      return;
    }
    onAddEntry({
      vendorName: vendorName.trim(),
      invoiceNumber: invoiceNumber.trim(),
      invoiceDate,
      grandTotal: amt,
      department: department.trim() || 'General',
    });
    setVendorName('');
    setInvoiceNumber('');
    setGrandTotal('');
    setShowAdd(false);
  };

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-slate-900/40 backdrop-blur-xs">
      <div className="flex h-full w-full max-w-xl flex-col bg-white shadow-2xl">
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
          <div className="flex items-center gap-2">
            <Shield className="h-5 w-5 text-emerald-600" />
            <div>
              <h2 className="text-sm font-bold text-slate-900">
                Council Paid Invoice Ledger ({ledger.length})
              </h2>
              <p className="text-xs text-slate-500">
                Add or delete paid records here; the Duplicate Shield re-checks live.
              </p>
            </div>
          </div>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setShowAdd((s) => !s)}
              className="inline-flex items-center gap-1 rounded-lg border border-indigo-200 bg-indigo-50 px-2.5 py-1.5 text-xs font-semibold text-indigo-700 hover:bg-indigo-100"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>Add Paid</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {showAdd && (
          <form
            onSubmit={handleAddSubmit}
            className="space-y-2.5 border-b border-slate-200 bg-slate-50 p-4 text-xs"
          >
            <div className="grid grid-cols-2 gap-2">
              <input
                type="text"
                required
                placeholder="Vendor Name (e.g. Acme Ltd)"
                value={vendorName}
                onChange={(e) => setVendorName(e.target.value)}
                className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
              />
              <input
                type="text"
                required
                placeholder="Invoice # (e.g. INV-101)"
                value={invoiceNumber}
                onChange={(e) => setInvoiceNumber(e.target.value)}
                className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 font-mono text-xs"
              />
              <input
                type="date"
                value={invoiceDate}
                onChange={(e) => setInvoiceDate(e.target.value)}
                className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 font-mono text-xs"
              />
              <input
                type="number"
                step="0.01"
                required
                placeholder="Total £ (e.g. 500.00)"
                value={grandTotal}
                onChange={(e) => setGrandTotal(e.target.value)}
                className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 font-mono text-xs"
              />
            </div>
            <div className="flex items-center justify-between gap-2">
              <input
                type="text"
                placeholder="Department (e.g. Highways)"
                value={department}
                onChange={(e) => setDepartment(e.target.value)}
                className="flex-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
              />
              <button
                type="submit"
                className="rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-800"
              >
                Save to Ledger
              </button>
            </div>
          </form>
        )}

        <div className="flex-1 overflow-y-auto divide-y divide-slate-100 p-4">
          {ledger.length === 0 ? (
            <p className="py-8 text-center text-xs text-slate-400">
              Ledger is empty. Reset to restore the 5 seed records or add one above.
            </p>
          ) : (
            ledger.map((entry) => (
              <div
                key={entry.id}
                className="flex items-start justify-between gap-3 py-3"
              >
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between">
                    <span className="truncate text-xs font-semibold text-slate-900">
                      {entry.vendorName}
                    </span>
                    <span className="font-mono text-xs font-bold text-slate-900">
                      {formatAmt(entry.currency, entry.grandTotal)}
                    </span>
                  </div>
                  <div className="mt-1 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500">
                    <span className="font-mono">
                      {entry.invoiceNumber} · {entry.department}
                    </span>
                    <span>
                      <span
                        className={`mr-1.5 rounded px-1.5 py-0.5 text-[10px] font-semibold ${
                          entry.status === 'PAID'
                            ? 'bg-slate-100 text-slate-700'
                            : 'bg-emerald-100 text-emerald-800'
                        }`}
                      >
                        {entry.status}
                      </span>
                      {entry.paidAt}
                    </span>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => onRemoveEntry(entry.id)}
                  className="mt-0.5 rounded p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                  title="Delete from paid ledger"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            ))
          )}
        </div>

        <div className="flex items-center justify-between border-t border-slate-200 bg-slate-50 px-5 py-3">
          <span className="text-[11px] text-slate-500">
            Stored locally in browser storage
          </span>
          <button
            type="button"
            onClick={onResetLedger}
            className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            <span>Reset to Seed Ledger</span>
          </button>
        </div>
      </div>
    </div>
  );
};
