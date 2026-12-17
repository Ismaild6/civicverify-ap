import { ExtractionMethod, InvoiceData } from '../types/invoice';
import { normalizeDate, parseMoney } from './normalize';
import { parseInvoiceText } from './parser';
import { extractImageContent, extractPdfContent } from './pdfAndOcr';

export interface ExtractionOutput {
  data: InvoiceData;
  method: ExtractionMethod;
  rawText: string;
  ocrConfidence?: number;
  pageImages: string[];
  extractionMs: number;
}

const GEMINI_PROMPT = `You are extracting structured accounts payable data for a UK city council.
Extract the invoice fields LITERALLY as printed on the document.
CRITICAL RULE: Do NOT recalculate or fix math errors on the invoice. If the printed subtotal + VAT does not equal the printed total, return the literal printed numbers so our audit engine catches the discrepancy.

Return ONLY valid JSON with this exact schema:
{
  "vendorName": string,
  "vendorVatNumber": string | null,
  "invoiceNumber": string,
  "poNumber": string | null,
  "invoiceDate": string (YYYY-MM-DD if clear, otherwise literal),
  "dueDate": string | null,
  "currency": "GBP" | "USD" | "EUR",
  "isCreditNote": boolean,
  "lineItems": [
    {
      "description": string,
      "quantity": number,
      "unitPrice": number,
      "vatRate": number | null,
      "lineTotal": number
    }
  ],
  "subtotal": number | null,
  "taxTotal": number | null,
  "grandTotal": number | null,
  "paymentTerms": string | null
}`;

export async function extractInvoiceFromFile(
  file: File,
  options: {
    geminiApiKey?: string;
    onProgress?: (msg: string) => void;
  } = {}
): Promise<ExtractionOutput> {
  const started = performance.now();
  const isPdf =
    file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf');

  // Step 1: Extract text + page images locally (used for viewer and fallback)
  const docContent = isPdf
    ? await extractPdfContent(file, options.onProgress)
    : await extractImageContent(file, options.onProgress);

  const apiKey =
    options.geminiApiKey?.trim() ||
    (import.meta.env.VITE_GEMINI_API_KEY as string | undefined)?.trim();

  // Step 2: If Gemini API key is configured, run Multimodal Vision extraction
  if (apiKey && docContent.pageImages.length > 0) {
    try {
      options.onProgress?.('Extracting structured fields via Gemini Vision...');
      const aiData = await callGeminiVision(apiKey, docContent.pageImages[0], docContent.text);
      return {
        data: aiData,
        method: 'gemini-vision',
        rawText: docContent.text,
        ocrConfidence: docContent.ocrConfidence,
        pageImages: docContent.pageImages,
        extractionMs: Math.round(performance.now() - started),
      };
    } catch (err) {
      console.warn('Gemini Vision failed, falling back to local parser:', err);
      options.onProgress?.('AI endpoint unavailable — using local parser fallback...');
    }
  }

  // Step 3: Deterministic local parser on extracted PDF text or Tesseract OCR text
  const parsed = parseInvoiceText(docContent.text, file.name);
  return {
    data: parsed,
    method: docContent.isScannedFallback
      ? 'local-ocr-tesseract'
      : 'local-pdf-parser',
    rawText: docContent.text,
    ocrConfidence: docContent.ocrConfidence,
    pageImages: docContent.pageImages,
    extractionMs: Math.round(performance.now() - started),
  };
}

async function callGeminiVision(
  apiKey: string,
  imageDataUrl: string,
  rawTextHint: string
): Promise<InvoiceData> {
  const base64 = imageDataUrl.split(',')[1];
  const mimeMatch = imageDataUrl.match(/^data:([^;]+);/);
  const mimeType = mimeMatch ? mimeMatch[1] : 'image/png';

  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${encodeURIComponent(apiKey)}`;

  const res = await fetch(endpoint, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      contents: [
        {
          parts: [
            {
              text: `${GEMINI_PROMPT}\n\nOCR/PDF text hint (may contain scan noise):\n${rawTextHint.slice(0, 4000)}`,
            },
            {
              inline_data: {
                mime_type: mimeType,
                data: base64,
              },
            },
          ],
        },
      ],
      generationConfig: {
        temperature: 0,
        responseMimeType: 'application/json',
      },
    }),
  });

  if (!res.ok) {
    throw new Error(`Gemini API HTTP ${res.status}`);
  }

  const payload = await res.json();
  const rawJson = payload?.candidates?.[0]?.content?.parts?.[0]?.text;
  if (!rawJson) throw new Error('Empty Gemini response');

  const obj = JSON.parse(rawJson);
  const lineItems = Array.isArray(obj.lineItems)
    ? obj.lineItems.map((li: Record<string, unknown>, idx: number) => ({
        id: `li-${idx + 1}`,
        description: String(li.description ?? ''),
        quantity: Number(li.quantity ?? 1) || 1,
        unitPrice: parseMoney(li.unitPrice) ?? 0,
        vatRate: typeof li.vatRate === 'number' ? li.vatRate : undefined,
        lineTotal: parseMoney(li.lineTotal) ?? 0,
      }))
    : [];

  return {
    vendorName: String(obj.vendorName ?? ''),
    vendorVatNumber: obj.vendorVatNumber ? String(obj.vendorVatNumber) : undefined,
    invoiceNumber: String(obj.invoiceNumber ?? ''),
    poNumber: obj.poNumber ? String(obj.poNumber) : undefined,
    invoiceDate: normalizeDate(String(obj.invoiceDate ?? '')),
    dueDate: obj.dueDate ? normalizeDate(String(obj.dueDate)) : undefined,
    currency: String(obj.currency || 'GBP'),
    isCreditNote: Boolean(obj.isCreditNote),
    lineItems,
    subtotal: parseMoney(obj.subtotal),
    taxTotal: parseMoney(obj.taxTotal),
    grandTotal: parseMoney(obj.grandTotal),
    paymentTerms: obj.paymentTerms ? String(obj.paymentTerms) : undefined,
  };
}
