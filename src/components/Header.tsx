import React from 'react';
import {
  BookOpen,
  Download,
  Settings,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';

interface HeaderProps {
  approvedCount: number;
  ledgerCount: number;
  hasGeminiKey: boolean;
  onOpenLedger: () => void;
  onOpenSettings: () => void;
  onExportBatch: () => void;
}

export const Header: React.FC<HeaderProps> = ({
  approvedCount,
  ledgerCount,
  hasGeminiKey,
  onOpenLedger,
  onOpenSettings,
  onExportBatch,
}) => {
  return (
    <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur">
      <div className="mx-auto flex max-w-[1600px] items-center justify-between px-4 py-3 sm:px-6">
        <div className="flex items-center gap-3">
          <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-slate-900 text-white shadow-sm">
            <ShieldCheck className="h-5 w-5 text-emerald-400" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-base font-semibold tracking-tight text-slate-900">
                CivicVerify AP
              </h1>
              <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-600">
                Westborough City Council
              </span>
            </div>
            <p className="text-xs text-slate-500">
              AI Extraction + Deterministic Math & Duplicate-Payment Shield
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 sm:gap-3">
          <div
            className={`hidden items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium md:flex ${
              hasGeminiKey
                ? 'border-indigo-200 bg-indigo-50 text-indigo-700'
                : 'border-slate-200 bg-slate-50 text-slate-600'
            }`}
            title={
              hasGeminiKey
                ? 'Gemini Vision API key active'
                : 'Running local PDF + Tesseract OCR parser (add optional Gemini key in Settings)'
            }
          >
            <Sparkles className="h-3.5 w-3.5" />
            <span>
              {hasGeminiKey ? 'Gemini Vision + Audit' : 'Local OCR + Audit'}
            </span>
          </div>

          <button
            type="button"
            onClick={onOpenLedger}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 transition hover:bg-slate-50"
          >
            <BookOpen className="h-3.5 w-3.5 text-slate-500" />
            <span>Paid Ledger</span>
            <span className="rounded-full bg-slate-100 px-1.5 py-0.5 text-[11px] font-semibold text-slate-700">
              {ledgerCount}
            </span>
          </button>

          <button
            type="button"
            onClick={onOpenSettings}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 transition hover:bg-slate-50"
          >
            <Settings className="h-3.5 w-3.5 text-slate-500" />
            <span className="hidden sm:inline">Rules & AI Key</span>
          </button>

          <button
            type="button"
            onClick={onExportBatch}
            disabled={approvedCount === 0}
            className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3.5 py-1.5 text-xs font-semibold text-white shadow-sm transition hover:bg-emerald-700 disabled:cursor-not-allowed disabled:bg-slate-200 disabled:text-slate-500"
          >
            <Download className="h-3.5 w-3.5" />
            <span>Export Batch ({approvedCount})</span>
          </button>
        </div>
      </div>
    </header>
  );
};
