import React, { useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Eye,
  FileCode2,
  RotateCw,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { ProcessedInvoice } from '../types/invoice';

interface DocumentViewerProps {
  invoice: ProcessedInvoice;
  pageImages: string[];
}

export const DocumentViewer: React.FC<DocumentViewerProps> = ({
  invoice,
  pageImages,
}) => {
  const [pageIdx, setPageIdx] = useState(0);
  const [zoom, setZoom] = useState(1);
  const [rotation, setRotation] = useState(0);
  const [showRawText, setShowRawText] = useState(false);

  const safeIdx = Math.min(pageIdx, Math.max(0, pageImages.length - 1));
  const currentImg = pageImages[safeIdx] ?? invoice.previewUrl;

  return (
    <section className="flex h-full min-h-0 flex-col border-r border-slate-200 bg-slate-100">
      {/* Toolbar */}
      <div className="flex items-center justify-between border-b border-slate-200 bg-white px-3 py-2">
        <div className="flex items-center gap-2 min-w-0">
          <span className="truncate text-xs font-semibold text-slate-800">
            {invoice.fileName}
          </span>
          <span className="shrink-0 rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-medium text-slate-600">
            {invoice.extractionMethod}
          </span>
          {typeof invoice.ocrConfidence === 'number' && (
            <span
              className={`shrink-0 rounded px-1.5 py-0.5 text-[10px] font-semibold ${
                invoice.ocrConfidence < 65
                  ? 'bg-amber-100 text-amber-800'
                  : 'bg-emerald-50 text-emerald-700'
              }`}
            >
              OCR {Math.round(invoice.ocrConfidence)}%
            </span>
          )}
        </div>

        <div className="flex items-center gap-1">
          {pageImages.length > 1 && (
            <div className="mr-1 flex items-center gap-1 rounded border border-slate-200 px-1 py-0.5 text-[11px] text-slate-600">
              <button
                type="button"
                disabled={safeIdx === 0}
                onClick={() => setPageIdx((p) => Math.max(0, p - 1))}
                className="p-0.5 disabled:opacity-30"
              >
                <ChevronLeft className="h-3.5 w-3.5" />
              </button>
              <span>
                {safeIdx + 1}/{pageImages.length}
              </span>
              <button
                type="button"
                disabled={safeIdx >= pageImages.length - 1}
                onClick={() =>
                  setPageIdx((p) => Math.min(pageImages.length - 1, p + 1))
                }
                className="p-0.5 disabled:opacity-30"
              >
                <ChevronRight className="h-3.5 w-3.5" />
              </button>
            </div>
          )}

          <button
            type="button"
            onClick={() => setZoom((z) => Math.max(0.5, z - 0.2))}
            className="rounded p-1.5 text-slate-600 hover:bg-slate-100"
            title="Zoom out"
          >
            <ZoomOut className="h-3.5 w-3.5" />
          </button>
          <span className="w-10 text-center text-[11px] font-medium text-slate-600">
            {Math.round(zoom * 100)}%
          </span>
          <button
            type="button"
            onClick={() => setZoom((z) => Math.min(2.4, z + 0.2))}
            className="rounded p-1.5 text-slate-600 hover:bg-slate-100"
            title="Zoom in"
          >
            <ZoomIn className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={() => setRotation((r) => (r + 90) % 360)}
            className="rounded p-1.5 text-slate-600 hover:bg-slate-100"
            title="Rotate 90°"
          >
            <RotateCw className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={() => setShowRawText((s) => !s)}
            className={`ml-1 inline-flex items-center gap-1 rounded px-2 py-1 text-[11px] font-medium transition ${
              showRawText
                ? 'bg-slate-900 text-white'
                : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
            }`}
          >
            {showRawText ? (
              <>
                <Eye className="h-3 w-3" />
                <span>Document</span>
              </>
            ) : (
              <>
                <FileCode2 className="h-3 w-3" />
                <span>OCR Text</span>
              </>
            )}
          </button>
        </div>
      </div>

      {/* Document body */}
      <div className="flex-1 overflow-auto p-4">
        {showRawText ? (
          <div className="rounded-lg border border-slate-200 bg-white p-4 shadow-sm">
            <div className="mb-2 flex items-center justify-between">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                Extracted Raw PDF / OCR Text ({invoice.extractionMs}ms)
              </h3>
              <span className="text-[11px] text-slate-400">
                SHA-256: {invoice.fileHash.slice(0, 12)}…
              </span>
            </div>
            <pre className="whitespace-pre-wrap font-mono text-xs leading-relaxed text-slate-700">
              {invoice.rawText || '(No text extracted)'}
            </pre>
          </div>
        ) : currentImg ? (
          <div className="flex min-h-full items-start justify-center">
            <img
              src={currentImg}
              alt={invoice.fileName}
              style={{
                transform: `scale(${zoom}) rotate(${rotation}deg)`,
                transformOrigin: 'top center',
              }}
              className="max-w-full rounded border border-slate-300 bg-white shadow-md transition-transform duration-150"
            />
          </div>
        ) : (
          <div className="flex h-full items-center justify-center text-xs text-slate-500">
            No visual preview available for this document.
          </div>
        )}
      </div>
    </section>
  );
};
