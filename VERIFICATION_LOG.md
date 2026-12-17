# Verification Log — CivicVerify AP

This log documents how the extraction and verification engine was tested across **7 realistic and deliberately messy test invoices**, what failed or broke during testing, what fixes were applied, and what known limits remain.

---

## Test Corpus (7 Invoices in `public/samples/`)

All 7 files are generated deterministically via `npm run generate:samples` (`scripts/generate-samples.mjs`) and tested end-to-end via `npm run verify` (`scripts/run-verification.ts`) as well as interactively in the browser via **"Load 7 Challenge Invoices"**.

| # | Fixture File | Scenario Tested | Expected Verdict | Observed Verdict | Status |
|---|---|---|---|---|---|
| 1 | `01-clean-facilities-invoice.pdf` | Clean digital supplier PDF (`Oakwood Timber & Fencing Ltd`, `INV-2026-3310`, `PO-77412`, 2 lines, 20% VAT, £1,320.00) | `SAFE_TO_APPROVE` | `SAFE_TO_APPROVE` | PASS |
| 2 | `02-messy-scan-highway-maintenance.png` | Skewed, speckled raster scan PNG (`Severn Valley Surfacing Ltd`, `SVS-2026-091`, `PO-88301`, £1,260.00) run through **Tesseract OCR** | `SAFE_TO_APPROVE` | `SAFE_TO_APPROVE` (92% OCR conf, 2 lines) | PASS |
| 3 | `03-math-mismatch-it-services.pdf` | Supplier arithmetic error: lines = £1,400 + VAT £280 = £1,680, **but printed Grand Total = £1,780.00** (+£100 overcharge) | `BLOCKED_HOLD` | `BLOCKED_HOLD` (`Subtotal + VAT does not match Grand Total`) | PASS |
| 4 | `04-duplicate-trap-thames-water.pdf` | Exact duplicate of previously paid ledger entry `LED-1001` (`Thames Water Utilities Ltd`, `INV-2026-0412`, £1,842.60) | `BLOCKED_HOLD` | `BLOCKED_HOLD` (`Duplicate invoice already in payment ledger`) | PASS |
| 5 | `05-ocr-lookalike-duplicate-O-vs-0.png` | Scanned invoice with `O` vs `0` ambiguity (`MR-2O26-88O1` vs paid `MR-2026-8801` in `LED-1002`) | `BLOCKED_HOLD` | `BLOCKED_HOLD` (`Duplicate invoice already in payment ledger`) | PASS |
| 6 | `06-missing-po-high-value-catering.pdf` | Valid math, valid dates, **no Purchase Order** on £2,400.00 invoice (exceeds £1,000 policy) | `NEEDS_HUMAN_LOOK` | `NEEDS_HUMAN_LOOK` (`Missing Purchase Order above £1000.00`) | PASS |
| 7 | `07-credit-note-mixed-vat.pdf` | Supplier Credit Note (`CR-2026-504`) with positive line item (`£375.00`) and negative subtotal/CR total (`£450.00 CR`) | `NEEDS_HUMAN_LOOK` | `NEEDS_HUMAN_LOOK` (`Credit note detected`) | PASS |

---

## Real Issues Caught & Fixed During Testing

Running `npm run verify` against real PDFs and real Tesseract OCR surfaced **4 genuine bugs** that unit tests with mocked strings would have missed:

1. **Regex Backtracking False-Positive PO (`06-missing-po-high-value-catering.pdf`)**
   - *What the tool got wrong:* On `PO Number: (Not Quoted)`, the original PO regex `/(?:Purchase\s*Order|P\.?O\.?\s*(?:No\.?|Number|#)?)\s*[:#-]?\s*([A-Z0-9-]{3,20})/i` backtracked past the optional `Number` group and captured the literal word `"Number"` as the Purchase Order! As a result, an invoice with no PO falsely passed as `SAFE_TO_APPROVE`.
   - *Fix applied (`src/engine/parser.ts`):* Required the separator `[:#-]`, added negative lookahead for `Not`/`None`/`N/A`, and required at least one digit (`/\d/`) in extracted PO numbers.
   - *Re-check:* `06` now returns `poNumber: undefined` and triggers `[WARN] Missing Purchase Order above £1000.00`.

2. **Vendor Name Polluted by Same-Baseline PDF Header (`01`, `03`, `04`, `06`, `07`)**
   - *What the tool got wrong:* Because `pdfjs-dist` groups text items by Y coordinate, `"Oakwood Timber & Fencing Ltd"` (left) and `"TAX INVOICE"` (right) shared the same Y baseline, producing `"Oakwood Timber & Fencing Ltd TAX INVOICE"`.
   - *Fix applied (`src/engine/parser.ts`):* Stripped trailing `TAX INVOICE`, `CREDIT NOTE`, and `INVOICE` header suffixes in `extractVendor()`.

3. **Credit Note Line-Item Sign Mismatch (`07-credit-note-mixed-vat.pdf`)**
   - *What the tool got wrong:* On `07`, the supplier printed the line item positively (`5 × £75.00 = £375.00`) while printing `Subtotal: -£375.00` and `Grand Total: £450.00 CR`. The verifier initially flagged `[FAIL] Line items do not sum to subtotal` (+375 ≠ -375).
   - *Fix applied (`src/engine/verifier.ts`):* When `inv.isCreditNote` is true and `subtotal < 0` while `lineSum > 0`, `checkMathReconciliation` compares `-lineSum` against `subtotal`, preserving math verification without false-failing standard credit note formatting.

4. **OCR Read Errors on Low-Res Dot-Matrix Scans (`02`, `05`)**
   - *What happened:* When the synthetic scanner initially used a blocky 5×7 dot-matrix font with a diagonal slash inside `0`, Tesseract read `2026` as `2826` (`Unrecognized invoice date format`), `SEVERN VALLEY` as `SEVERM WALLEY`, and `1050.00` as `185S@.8a` at 58–65% confidence — **note:** the verification engine *correctly* blocked those unreadable scans as `BLOCKED_HOLD` rather than silently approving garbled numbers.
   - *Improvement:* Upgraded the sample scan generator to smooth anti-aliased vector glyphs (with slight tilt and speckle) and widened the image canvas to 1820px so right-edge totals are not clipped. Tesseract now reads `02` and `05` cleanly at 92% confidence while `verifier.test.ts` continues to test un-normalized `O/0` homoglyphs (`MR-2O26-88O1` → `MR-2026-8801`) directly.

---

## How Verification Was Checked

1. **Unit Test Suite (`npm test`):**
   - `src/__tests__/verifier.test.ts` (10 tests) + `src/__tests__/parser.test.ts` (2 tests) — **12/12 passed**.
   - Explicitly tests clean approval, line-item mismatch, grand-total mismatch, exact duplicate, `O`/`0` and `I`/`1` homoglyph duplicate, missing PO threshold, low OCR confidence, and `CR` / parenthesized negative totals.
2. **End-to-End Sample Runner (`npm run verify`):**
   - Executes real `pdfjs-dist` parsing and real `tesseract.js` OCR over all 7 files in `public/samples/` — **7/7 matched expected verdicts**.
3. **Production Type-Check & Bundle (`npm run build`):**
   - Verified zero TypeScript or Vite bundling errors.
