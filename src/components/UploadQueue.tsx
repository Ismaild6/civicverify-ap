import React, { useRef, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  FileText,
  FlaskConical,
  Loader2,
  OctagonAlert,
  PlusCircle,
  Trash2,
  Upload,
} from 'lucide-react';
import { formatAmt } from '../engine/verifier';
import { ProcessedInvoice, TriageStatus } from '../types/invoice';

interface UploadQueueProps {
  invoices: ProcessedInvoice[];
  selectedId: string | null;
  processingMessage: string | null;
  onFilesSelected: (files: File[]) => void;
  onLoadSamples: () => void;
  onAddManual: () => void;
  onSelect: (id: string) => void;
  onRemove: (id: string) => void;
  onClearAll: () => void;
}

type FilterMode = 'ALL' | TriageStatus | 'APPROVED';

export const UploadQueue: React.FC<UploadQueueProps> = ({
  invoices,
  selectedId,
  processingMessage,
  onFilesSelected,
  onLoadSamples,
  onAddManual,
  onSelect,
  onRemove,
  onClearAll,
}) => {
  const inputRef = useRef<HTMLInputElement>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [filter, setFilter] = useState<FilterMode>('ALL');

  const counts = {
    ALL: invoices.length,
    BLOCKED_HOLD: invoices.filter((i) => !i.clerkApproved && i.verdict === 'BLOCKED_HOLD').length,
    NEEDS_HUMAN_LOOK: invoices.filter((i) => !i.clerkApproved && i.verdict === 'NEEDS_HUMAN_LOOK').length,
    SAFE_TO_APPROVE: invoices.filter((i) => !i.clerkApproved && i.verdict === 'SAFE_TO_APPROVE').length,
    APPROVED: invoices.filter((i) => i.clerkApproved).length,
  };

  const filtered = invoices.filter((inv) => {
    if (filter === 'ALL') return true;
    if (filter === 'APPROVED') return inv.clerkApproved;
    return !inv.clerkApproved && inv.verdict === filter;
  });

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
    const files = Array.from(e.dataTransfer.files).filter((f) =>
      /\.(pdf|png|jpe?g|webp)$/i.test(f.name)
    );
    if (files.length > 0) onFilesSelected(files);
  };

  return (
    <aside className="flex h-full min-h-0 flex-col border-r border-slate-200 bg-white">
      <div className="shrink-0 border-b border-slate-200 p-3">
        <div
          onDragOver={(e) => {
            e.preventDefault();
            setIsDragging(true);
          }}
          onDragLeave={() => setIsDragging(false)}
          onDrop={handleDrop}
          onClick={() => inputRef.current?.click()}
          className={`cursor-pointer rounded-xl border-2 border-dashed px-3 py-3 text-center transition ${
            isDragging
              ? 'border-indigo-500 bg-indigo-50/70'
              : 'border-slate-300 bg-slate-50/70 hover:border-indigo-400 hover:bg-indigo-50/30'
          }`}
        >
          <input
            ref={inputRef}
            type="file"
            multiple
            accept=".pdf,image/png,image/jpeg,image/webp"
            className="hidden"
            onChange={(e) => {
              const files = Array.from(e.target.files ?? []);
              if (files.length > 0) onFilesSelected(files);
              e.target.value = '';
            }}
          />
          <div className="flex items-center justify-center gap-2">
            <Upload className="h-4 w-4 text-indigo-600" />
            <span className="text-xs font-semibold text-slate-800">
              + Upload / Drop Invoice
            </span>
          </div>
          <p className="mt-0.5 text-[11px] text-slate-500">
            Click to browse or drag PDF, PNG, JPG
          </p>
        </div>

        <div className="mt-2 grid grid-cols-2 gap-1.5">
          <button
            type="button"
            onClick={onLoadSamples}
            disabled={Boolean(processingMessage)}
            className="flex items-center justify-center gap-1 rounded-lg border border-indigo-200 bg-indigo-50 px-2 py-1.5 text-[11px] font-semibold text-indigo-700 transition hover:bg-indigo-100 disabled:opacity-50"
          >
            <FlaskConical className="h-3.5 w-3.5 shrink-0" />
            <span>Load 7 Samples</span>
          </button>
          <button
            type="button"
            onClick={onAddManual}
            disabled={Boolean(processingMessage)}
            className="flex items-center justify-center gap-1 rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-[11px] font-semibold text-slate-700 transition hover:bg-slate-100 disabled:opacity-50"
          >
            <PlusCircle className="h-3.5 w-3.5 shrink-0 text-emerald-600" />
            <span>+ Manual</span>
          </button>
        </div>

        {processingMessage && (
          <div className="mt-2 flex items-center gap-2 rounded-lg bg-slate-900 px-3 py-2 text-xs text-white">
            <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin text-emerald-400" />
            <span className="truncate">{processingMessage}</span>
          </div>
        )}
      </div>

      {/* Filter pills */}
      <div className="flex shrink-0 flex-wrap items-center justify-between gap-1 border-b border-slate-200 bg-slate-50/60 px-3 py-2">
        <div className="flex flex-wrap gap-1">
          {(
            [
              ['ALL', 'All'],
              ['BLOCKED_HOLD', 'Blocked'],
              ['NEEDS_HUMAN_LOOK', 'Review'],
              ['SAFE_TO_APPROVE', 'Safe'],
              ['APPROVED', 'Batched'],
            ] as Array<[FilterMode, string]>
          ).map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => setFilter(key)}
              className={`rounded-md px-2 py-1 text-[11px] font-medium transition ${
                filter === key
                  ? 'bg-slate-900 text-white'
                  : 'bg-white text-slate-600 ring-1 ring-slate-200 hover:bg-slate-100'
              }`}
            >
              {label} ({counts[key]})
            </button>
          ))}
        </div>
        {invoices.length > 0 && (
          <button
            type="button"
            onClick={onClearAll}
            className="rounded px-1.5 py-0.5 text-[10px] font-semibold text-rose-600 hover:bg-rose-50"
            title="Remove all invoices from queue"
          >
            Clear all
          </button>
        )}
      </div>

      {/* Queue list */}
      <div className="min-h-0 flex-1 overflow-y-auto divide-y divide-slate-100 pb-4">
        {filtered.length === 0 ? (
          <div className="px-4 py-10 text-center">
            <FileText className="mx-auto mb-2 h-7 w-7 text-slate-300" />
            <p className="text-xs font-medium text-slate-500">
              {invoices.length === 0
                ? 'No invoices in tray yet.'
                : 'No invoices match this filter.'}
            </p>
            {invoices.length === 0 && (
              <p className="mt-1 text-[11px] text-slate-400">
                Upload your own files or click “Load 7 Challenge Invoices” above.
              </p>
            )}
          </div>
        ) : (
          filtered.map((inv) => {
            const isSelected = inv.id === selectedId;
            return (
              <div
                key={inv.id}
                onClick={() => onSelect(inv.id)}
                className={`group relative cursor-pointer p-3 transition ${
                  isSelected
                    ? 'bg-indigo-50/70 ring-1 ring-inset ring-indigo-200'
                    : 'hover:bg-slate-50'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5">
                      <StatusIcon
                        verdict={inv.verdict}
                        approved={inv.clerkApproved}
                      />
                      <span className="truncate text-xs font-semibold text-slate-900">
                        {inv.currentData.vendorName || inv.fileName}
                      </span>
                    </div>
                    <div className="mt-1 flex items-center justify-between text-[11px] text-slate-500">
                      <span className="truncate font-mono">
                        {inv.currentData.invoiceNumber || 'No Inv #'}
                      </span>
                      <span className="font-semibold text-slate-800">
                        {inv.currentData.grandTotal !== null
                          ? formatAmt(
                              inv.currentData.currency,
                              inv.currentData.grandTotal
                            )
                          : '—'}
                      </span>
                    </div>
                    <div className="mt-1 flex items-center justify-between text-[10px] text-slate-400">
                      <span className="truncate">{inv.fileName}</span>
                      <VerdictPill
                        verdict={inv.verdict}
                        approved={inv.clerkApproved}
                      />
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onRemove(inv.id);
                    }}
                    className="rounded p-1 text-slate-400 transition hover:bg-rose-50 hover:text-rose-600"
                    title="Delete invoice"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            );
          })
        )}
      </div>
    </aside>
  );
};

const StatusIcon: React.FC<{ verdict: TriageStatus; approved: boolean }> = ({
  verdict,
  approved,
}) => {
  if (approved) {
    return <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />;
  }
  if (verdict === 'BLOCKED_HOLD') {
    return <OctagonAlert className="h-4 w-4 shrink-0 text-rose-600" />;
  }
  if (verdict === 'NEEDS_HUMAN_LOOK') {
    return <AlertTriangle className="h-4 w-4 shrink-0 text-amber-500" />;
  }
  return <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-500" />;
};

const VerdictPill: React.FC<{ verdict: TriageStatus; approved: boolean }> = ({
  verdict,
  approved,
}) => {
  if (approved) {
    return (
      <span className="rounded bg-emerald-100 px-1.5 py-0.5 font-semibold text-emerald-800">
        BATCHED
      </span>
    );
  }
  if (verdict === 'BLOCKED_HOLD') {
    return (
      <span className="rounded bg-rose-100 px-1.5 py-0.5 font-semibold text-rose-800">
        BLOCKED
      </span>
    );
  }
  if (verdict === 'NEEDS_HUMAN_LOOK') {
    return (
      <span className="rounded bg-amber-100 px-1.5 py-0.5 font-semibold text-amber-800">
        REVIEW
      </span>
    );
  }
  return (
    <span className="rounded bg-emerald-50 px-1.5 py-0.5 font-semibold text-emerald-700">
      SAFE
    </span>
  );
};
