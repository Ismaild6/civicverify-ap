import React, { useState } from 'react';
import { KeyRound, SlidersHorizontal, X } from 'lucide-react';
import { CouncilPolicyConfig } from '../types/invoice';

interface SettingsModalProps {
  open: boolean;
  geminiApiKey: string;
  policy: CouncilPolicyConfig;
  onSave: (geminiApiKey: string, policy: CouncilPolicyConfig) => void;
  onClose: () => void;
}

export const SettingsModal: React.FC<SettingsModalProps> = ({
  open,
  geminiApiKey,
  policy,
  onSave,
  onClose,
}) => {
  const [keyInput, setKeyInput] = useState(geminiApiKey);
  const [poThreshold, setPoThreshold] = useState(policy.poRequiredAbove);
  const [highValue, setHighValue] = useState(policy.highValueApprovalThreshold);
  const [staleDays, setStaleDays] = useState(policy.staleInvoiceDays);

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4 backdrop-blur-xs">
      <div className="w-full max-w-md rounded-2xl bg-white shadow-2xl">
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
          <div className="flex items-center gap-2">
            <SlidersHorizontal className="h-4 w-4 text-indigo-600" />
            <h2 className="text-sm font-bold text-slate-900">
              Council Policy Rules & AI Extractor
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1 text-slate-400 hover:bg-slate-100"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="space-y-4 p-5 text-xs">
          <div>
            <label className="flex items-center gap-1.5 font-semibold text-slate-800">
              <KeyRound className="h-3.5 w-3.5 text-indigo-600" />
              <span>Optional Gemini API Key (BYOK)</span>
            </label>
            <p className="mt-0.5 text-[11px] text-slate-500">
              Leave blank to run 100% locally via PDF.js + Tesseract OCR. Add a Gemini key for multimodal Vision extraction on complex layouts (stored only in your browser).
            </p>
            <input
              type="password"
              value={keyInput}
              onChange={(e) => setKeyInput(e.target.value)}
              placeholder="AIza..."
              className="mt-1.5 w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-xs focus:border-indigo-500 focus:outline-none"
            />
          </div>

          <div className="grid grid-cols-2 gap-3 border-t border-slate-100 pt-4">
            <div>
              <label className="font-medium text-slate-700">
                PO Required Above (£)
              </label>
              <input
                type="number"
                value={poThreshold}
                onChange={(e) => setPoThreshold(Number(e.target.value) || 0)}
                className="mt-1 w-full rounded-lg border border-slate-300 px-2.5 py-1.5 font-mono text-xs"
              />
            </div>
            <div>
              <label className="font-medium text-slate-700">
                Dual Sign-Off Above (£)
              </label>
              <input
                type="number"
                value={highValue}
                onChange={(e) => setHighValue(Number(e.target.value) || 0)}
                className="mt-1 w-full rounded-lg border border-slate-300 px-2.5 py-1.5 font-mono text-xs"
              />
            </div>
            <div>
              <label className="font-medium text-slate-700">
                Stale Invoice Age (days)
              </label>
              <input
                type="number"
                value={staleDays}
                onChange={(e) => setStaleDays(Number(e.target.value) || 90)}
                className="mt-1 w-full rounded-lg border border-slate-300 px-2.5 py-1.5 font-mono text-xs"
              />
            </div>
          </div>
        </div>

        <div className="flex justify-end gap-2 border-t border-slate-200 bg-slate-50 px-5 py-3">
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={() => {
              onSave(keyInput.trim(), {
                ...policy,
                poRequiredAbove: poThreshold,
                highValueApprovalThreshold: highValue,
                staleInvoiceDays: staleDays,
              });
              onClose();
            }}
            className="rounded-lg bg-slate-900 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-slate-800"
          >
            Save & Re-Verify
          </button>
        </div>
      </div>
    </div>
  );
};
