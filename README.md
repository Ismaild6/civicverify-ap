# CivicVerify AP — City Council Invoice Triage & Duplicate-Payment Shield: Ismail D



---

## The problem, in my words

A city council accounts payable team processes hundreds of supplier PDFs and scanned paper invoices every week and manually retypes them into a payment system. Two failure modes matter most:

1. **Silent retyping & calculation errors** (wrong totals, missed VAT discrepancies, misread `0` vs `O` invoice numbers).
2. **Duplicate payments** — paying the same invoice twice when a supplier sends a reminder copy, resends under a slightly different filename, or a noisy scan misreads a character in the invoice reference.

A generic "upload PDF → get AI JSON" wrapper does **not** solve this problem, because LLMs can hallucinate plausible numbers or silently "fix" broken supplier math. What a council clerk actually needs is a **trust gate**: AI extracts what is literally printed on the page, and deterministic software proves whether the numbers add up, whether the invoice violates council standing orders (missing PO), and whether the council has already paid it.

---

## Questions I asked (and the answers), and questions I'd still ask

> Full detailed notes are in [`QUESTIONS_AND_ASSUMPTIONS.md`](./QUESTIONS_AND_ASSUMPTIONS.md).

Because I did not have live stakeholder access during the build window, I documented the questions I would ask the council's Accounts Payable Lead and Treasury team before production rollout, and stated explicit assumptions so development could proceed cleanly:

### Questions I'd ask the council (before production pilot)
1. **Payment system & export format:** Which ERP/finance system do you key into (e.g. Civica, TechnologyOne, Oracle Fusion, Agresso/Unit4, SAP)? Do you accept CSV batch uploads, or does staff still key from screen?
2. **Purchase Order (PO) rules:** Above what £ threshold is a PO mandatory? Are utilities, rates, or emergency repairs exempt?
3. **Duplicate definition:** When that invoice was paid twice last month, was it the exact same PDF uploaded twice, a supplier statement/chaser copy, or an OCR/retyping typo in the invoice number?
4. **Data residency & GDPR:** Can supplier PDFs (which sometimes contain sole-trader names, addresses, and bank details) leave the council network to a third-party AI API, or do you require UK/EU data residency or on-premise/local OCR?
5. **VAT & CIS rules:** Do you receive Construction Industry Scheme (CIS) reverse-charge invoices or mixed-VAT (0% + 5% + 20%) invoices?
6. **Approval authority:** When an invoice fails a check (e.g. missing PO or £0.05 rounding difference), who is permitted to override it, and do you need an audit trail for external audit?

---

## Assumptions I made

1. **Zero-Trust AI Principle ("AI extracts, deterministic code verifies"):** Clerks should never trust an AI confidence score alone. Every safety verdict (`SAFE_TO_APPROVE`, `NEEDS_HUMAN_LOOK`, `BLOCKED_HOLD`) is computed deterministically in TypeScript (`src/engine/verifier.ts`) from extracted values.
2. **UK Council Format Defaults:** Currency defaults to `GBP (£)`, dates prioritize UK `DD/MM/YYYY` over US `MM/DD/YYYY`, standard VAT rates checked are `0%`, `5%`, `20%`, and a Purchase Order is flagged as required above `£1,000` (configurable in **Rules & AI Key**).
3. **Zero-Friction Evaluation + Privacy-First Fallback:** Evaluators (and councils with strict data-residency rules) may not want to send invoices to an external LLM or configure paid API keys just to run the tool. Therefore, the app runs **100% client-side out of the box** via `pdfjs-dist` + `tesseract.js` OCR + a conservative parser, with an **optional Gemini Vision API key (BYOK)** in Settings for complex multi-column layouts.
4. **Standalone Ledger Simulation:** Without live ERP database credentials, the Duplicate Payment Shield checks against a pre-seeded historical council ledger (`src/data/seedLedger.ts`) persisted in `localStorage`, and automatically adds newly approved invoices to that ledger in real time.

---

## What I built and how to run it

### Architecture & Key Design Choices

- **Side-by-Side Evidence Workbench (`DocumentViewer` + `TriageWorkbench`):** Left pane renders the uploaded PDF/image with zoom, 90° rotation (for crooked scans), multi-page navigation, and a raw OCR/PDF text inspector. Right pane shows the Traffic-Light Verdict, individual audit checks, editable fields with `Edited` badges, line-item math indicators, and an immutable session Audit Trail.
- **4-Layer Duplicate Payment Shield (`src/engine/verifier.ts` & `normalize.ts`):**
  1. **SHA-256 File Fingerprint:** Blocks identical files even if renamed.
  2. **Exact Normalized Match:** Normalizes company suffixes (`Ltd`, `Plc`, `Utilities`, punctuation) + normalized invoice number.
  3. **OCR Homoglyph Trap:** Collapses `O/Q→0`, `I/L→1`, `S→5`, `B→8`, `Z→2` so a noisy scan reading `MR-2O26-88O1` still catches paid invoice `MR-2026-8801`.
  4. **Near-Duplicate Billing Window:** Flags same vendor + identical amount within 14 days for human review.
- **Math & Policy Gate:** Verifies `qty × unitPrice = lineTotal`, `sum(lineItems) = subtotal` (handling credit notes where line items are printed positive against a negative subtotal), `subtotal + VAT = grandTotal` within `£0.02`, date validity (future/stale >90 days), and PO policy thresholds.
- **Live Re-Verification + ERP Batch CSV Export:** Editing any field immediately re-runs all checks and logs the clerk's edit. Approved invoices export to a structured CSV (`src/engine/exportBatch.ts`).

### Known Limits
- **Tesseract OCR on complex multi-column tables or handwriting:** Without the optional Gemini Vision key enabled, local regex + Tesseract OCR can miss line items on highly unconventional multi-column layouts or handwritten notes (it safely degrades to `NEEDS_HUMAN_LOOK` / `BLOCKED_HOLD` rather than guessing).
- **Browser-local persistence:** Ledger state lives in `localStorage` for this prototype; production requires a shared SQL/ERP ledger backend so multiple clerks see each other's queued invoices concurrently.
- **No live bank-detail / sort-code verification:** Checking supplier bank-account changes against an approved vendor master file is scoped as a Phase 2 enhancement.

### Project Structure

```text
├── README.md                      # Challenge overview (this file)
├── QUESTIONS_AND_ASSUMPTIONS.md   # Questions for council + explicit assumptions
├── VERIFICATION_LOG.md            # Log of 7 test invoices, bugs found & checks run
├── AI_USAGE_TRANSCRIPT.md         # Honest record of AI collaboration
├── DEPLOYMENT.md                  # Free static hosting guide (Vercel / Netlify / GH Pages)
├── public/samples/                # 7 generated test PDFs and noisy/skewed PNG scans
├── scripts/
│   ├── generate-samples.mjs       # Reproducible generator for clean & messy test invoices
│   └── run-verification.ts        # CLI end-to-end verification across all 7 samples
└── src/
    ├── engine/                    # Pure TypeScript extraction, normalization, verification & CSV export
    ├── data/seedLedger.ts         # Pre-seeded historical council paid-invoice ledger
    ├── components/                # React + Tailwind workbench UI
    └── __tests__/                 # Vitest unit tests (math, homoglyphs, policy, parser)
```

### How to Run Locally

```bash
# 1. Install dependencies
npm install

# 2. (Optional) Regenerate the 7 sample PDFs & scanned PNGs
npm run generate:samples

# 3. Start the web app
npm run dev
```

Open the local URL shown by Vite, then click **"Load 7 Samples"** (or **"+ Manual"** / drop your own PDF, PNG, or JPG invoices).

### Optional: Enable Gemini Vision Extraction
Click **Rules & AI Key** in the header and paste a Gemini API key (or copy `.env.example` to `.env` and set `VITE_GEMINI_API_KEY`). Without a key, the app runs 100% locally using PDF.js + Tesseract OCR.

---

## How I checked it works

> Full details and failure logs are in [`VERIFICATION_LOG.md`](./VERIFICATION_LOG.md).

1. **Automated Unit Tests (`npm test`):** 12 Vitest tests covering vendor normalization, OCR homoglyph collapsing (`MR-2O26-88O1` vs `MR-2026-8801`), UK date & `CR` credit parsing, math reconciliation failures, PO thresholds, and low-OCR warnings — **12/12 passing**.
2. **End-to-End Sample Suite (`npm run verify`):** Runs `pdfjs-dist` and `tesseract.js` against 7 realistic & messy invoice fixtures (clean PDF, skewed/speckled PNG scan, `£100` math-overcharge PDF, exact duplicate PDF, OCR lookalike duplicate PNG, missing-PO PDF, and credit note PDF) — **7/7 passing expected verdicts**.
3. **Production Build (`npm run build`):** TypeScript strict check (`tsc -b`) + Vite production bundle build.

---

## How I used AI tools

> Full summary in [`AI_USAGE_TRANSCRIPT.md`](./AI_USAGE_TRANSCRIPT.md) (and attached chat transcript).

I used an AI coding assistant to scaffold the React/Tailwind UI components, write the pure-JS PNG raster test-invoice generator, and iterate on parser edge cases surfaced by `npm run verify`. Every architectural boundary — specifically **never letting an LLM decide whether an invoice is safe to approve**, **preserving literal printed math errors instead of auto-correcting them**, and **normalizing OCR homoglyphs for duplicate detection** — was designed and verified via automated tests and real OCR runs.

---

## What I'd do next with more time

1. **Shared Postgres Ledger & Concurrency Locking:** Replace `localStorage` with a multi-clerk backend so two clerks uploading the same invoice on different desks simultaneously trigger an immediate duplicate lock.
2. **3-Way PO & Goods-Received Matching:** Import open Council Purchase Orders (CSV/API) to verify unit prices and remaining PO balance, not just PO presence.
3. **Supplier Bank Change Fraud Check:** Flag when an invoice's BACS sort code / account number differs from the vendor's historical master record.
4. **Bounding-Box Click-to-Highlight:** Highlight the exact region on the PDF/image canvas when the clerk hovers over an extracted field.

---

## Demo: <Add live URL and 3–5 minute video link here>
- **Live App:** `<deploy URL — see DEPLOYMENT.md for 1-minute Vercel/Netlify setup>`
- **Video Walkthrough (3–5 min):** `<Loom / YouTube unlisted link>`
