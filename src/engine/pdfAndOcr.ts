import * as pdfjsLib from 'pdfjs-dist';
import pdfjsWorker from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import { createWorker } from 'tesseract.js';

pdfjsLib.GlobalWorkerOptions.workerSrc = pdfjsWorker;

export interface ExtractedDocumentContent {
  text: string;
  isScannedFallback: boolean;
  ocrConfidence?: number;
  pageImages: string[]; // data URLs for preview & optional vision AI
}

export async function computeSha256Hex(buffer: ArrayBuffer): Promise<string> {
  if (typeof crypto !== 'undefined' && crypto.subtle) {
    const hashBuffer = await crypto.subtle.digest('SHA-256', buffer);
    return Array.from(new Uint8Array(hashBuffer))
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');
  }
  // Fallback for environments without crypto.subtle
  let acc = 2166136261;
  const bytes = new Uint8Array(buffer);
  for (let i = 0; i < bytes.length; i++) {
    acc ^= bytes[i];
    acc = Math.imul(acc, 16777619);
  }
  return (acc >>> 0).toString(16).padStart(8, '0');
}

export async function extractPdfContent(
  file: File,
  onProgress?: (msg: string) => void
): Promise<ExtractedDocumentContent> {
  const buffer = await file.arrayBuffer();
  const loadingTask = pdfjsLib.getDocument({ data: new Uint8Array(buffer) });
  const pdf = await loadingTask.promise;

  const textPages: string[] = [];
  const pageImages: string[] = [];
  const maxPages = Math.min(pdf.numPages, 5);

  for (let p = 1; p <= maxPages; p++) {
    onProgress?.(`Reading PDF page ${p} of ${maxPages}...`);
    const page = await pdf.getPage(p);
    const content = await page.getTextContent();

    // Group text items by Y coordinate so table rows remain on single lines
    const rows = new Map<number, Array<{ x: number; str: string }>>();
    for (const item of content.items) {
      if ('str' in item && item.str.trim()) {
        const y = Math.round(item.transform[5] / 4) * 4;
        const x = item.transform[4];
        const row = rows.get(y) ?? [];
        row.push({ x, str: item.str });
        rows.set(y, row);
      }
    }

    const sortedY = Array.from(rows.keys()).sort((a, b) => b - a);
    const pageLines = sortedY.map((y) =>
      (rows.get(y) ?? [])
        .sort((a, b) => a.x - b.x)
        .map((c) => c.str)
        .join(' ')
    );
    textPages.push(pageLines.join('\n'));

    // Render page preview image for side-by-side viewer & scanned fallback
    const viewport = page.getViewport({ scale: 1.8 });
    const canvas = document.createElement('canvas');
    canvas.width = viewport.width;
    canvas.height = viewport.height;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      await page.render({ canvasContext: ctx, viewport }).promise;
      pageImages.push(canvas.toDataURL('image/png'));
    }
  }

  const combinedText = textPages.join('\n\n').trim();

  // If PDF has almost no embedded text, it's a scanned PDF -> run Tesseract OCR
  if (combinedText.length < 30 && pageImages.length > 0) {
    onProgress?.('Scanned PDF detected — running local OCR...');
    const ocr = await runOcrOnImageDataUrl(pageImages[0], onProgress);
    return {
      text: ocr.text,
      isScannedFallback: true,
      ocrConfidence: ocr.confidence,
      pageImages,
    };
  }

  return {
    text: combinedText,
    isScannedFallback: false,
    pageImages,
  };
}

export async function extractImageContent(
  file: File,
  onProgress?: (msg: string) => void
): Promise<ExtractedDocumentContent> {
  const dataUrl = await fileToDataUrl(file);
  onProgress?.('Running Tesseract OCR on scanned invoice...');
  const ocr = await runOcrOnImageDataUrl(dataUrl, onProgress);
  return {
    text: ocr.text,
    isScannedFallback: true,
    ocrConfidence: ocr.confidence,
    pageImages: [dataUrl],
  };
}

async function runOcrOnImageDataUrl(
  dataUrl: string,
  onProgress?: (msg: string) => void
): Promise<{ text: string; confidence: number }> {
  const worker = await createWorker('eng', 1, {
    logger: (m) => {
      if (m.status === 'recognizing text' && typeof m.progress === 'number') {
        onProgress?.(`OCR recognizing text (${Math.round(m.progress * 100)}%)...`);
      }
    },
  });
  try {
    const result = await worker.recognize(dataUrl);
    return {
      text: result.data.text || '',
      confidence: result.data.confidence ?? 0,
    };
  } finally {
    await worker.terminate();
  }
}

export function fileToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(file);
  });
}
