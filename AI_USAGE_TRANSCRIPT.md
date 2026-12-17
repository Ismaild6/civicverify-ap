# AI Usage & Collaboration Log

> **Reminder before submitting:** The challenge asks you to *"Share the chat (a share link or a file) with your submission so we can see how you worked with it."* Export or copy your conversation transcript/link alongside this repo when submitting!

## How AI Was Used in This Project

1. **Product Framing & Architecture (Human-Directed Decisions):**
   - Rejected a generic "upload PDF → display AI JSON" demo because the core council risk is **trust** and **duplicate payments**, not raw extraction speed.
   - Enforced the boundary: **AI/OCR extracts literally; deterministic TypeScript code verifies.** Prompts and parsers are explicitly instructed *not* to auto-correct math discrepancies so overcharges are caught.
   - Designed the 4-signal Duplicate Payment Shield (SHA-256 file hash, normalized vendor + invoice#, OCR homoglyph key `O/0`/`I/1`, and 14-day near-duplicate amount check).

2. **Implementation & Scaffolding (AI-Assisted):**
   - Scaffolded the React + TypeScript + Tailwind workbench UI (`DocumentViewer`, `TriageWorkbench`, `UploadQueue`, `LedgerDrawer`, `SettingsModal`).
   - Built the pure-Node PDF & anti-aliased raster PNG test-invoice generator (`scripts/generate-samples.mjs`) so the project ships with 7 reproducible test invoices without native binary dependencies.
   - Integrated `pdfjs-dist`, `tesseract.js`, and optional Gemini Vision (`gemini-2.5-flash`) with strict JSON schema output and automatic local fallback.

3. **Debugging & Verification:**
   - Every piece of generated code was validated against `vitest` (`npm test`) and an end-to-end real PDF/OCR runner (`npm run verify`).
   - During verification, real runs exposed a PO regex backtracking bug (`"Number"` captured on `"PO Number: (Not Quoted)"`), same-line PDF header bleed (`"TAX INVOICE"` appended to vendor name), credit-note sign mismatch on line items, and OCR clipping on right-aligned totals — all fixed and logged in [`VERIFICATION_LOG.md`](./VERIFICATION_LOG.md).
