# Questions & Assumptions Note — City Council Accounts Payable Tool

This document captures the discovery questions I would ask the City Council Accounts Payable & Treasury team before deploying to production, along with the explicit working assumptions I used to build **CivicVerify AP**.

---

## 1. Questions I Would Ask the Council

### A. Workflow & Existing Systems
1. **What payment/ERP system are clerks retyping into?** (e.g., Civica Financials, TechnologyOne, Unit4/Agresso, Oracle Fusion, SAP). Can it import a structured CSV/XML batch file, or is a clean screen-by-screen copy view needed during a transition phase?
2. **Who performs the upload vs. the approval?** Do AP clerks both scan/upload and approve, or do clerks triage and route exceptions (`NEEDS_HUMAN_LOOK` / `BLOCKED_HOLD`) to department budget holders?
3. **How do invoices arrive?** Are they mostly emailed PDFs, scanned paper post (often crooked/stapled/multi-page), or supplier portal downloads? What is the typical ratio of PDFs vs. image scans?

### B. Duplicate Payments ("Last month one invoice was paid twice")
4. **How did last month's duplicate payment happen?**
   - Was the exact same PDF submitted twice under two emails?
   - Was a reminder / "COPY INVOICE" sent a week later?
   - Did a clerk misread a character (e.g., `0` vs `O`, `1` vs `l`) when retyping the invoice number?
5. **What is the system of record for "already paid"?** Can the tool receive a daily export (or read-only API) of historical paid `(vendor, invoice_number, amount, date)` records so duplicate checks run against *all* prior payments, not just invoices uploaded into this tool?

### C. Council Policy, POs & Tax Rules
6. **What is the Purchase Order (PO) policy?**
   - Is a PO mandatory above a certain value (e.g., £500 or £1,000)?
   - Which categories are exempt ("No PO, No Pay" exceptions like utility bills, business rates, or emergency highways call-outs)?
7. **What VAT and tax edge cases do you see?** Do you process mixed-VAT invoices (0% + 5% + 20% on one invoice), Construction Industry Scheme (CIS) reverse-charge invoices, or credit notes with positive line items?
8. **What is your rounding tolerance?** Is a £0.01–£0.02 penny rounding difference on VAT acceptable, or must it match to the exact penny?

### D. Security, Privacy & Audit
9. **Data residency & AI policy:** Supplier invoices sometimes belong to sole traders (personal names, home addresses, bank details). Can document text/images be sent to a commercial cloud LLM API (e.g., Gemini/OpenAI with zero-data-retention), or must extraction run locally / inside a UK-hosted tenancy?
10. **Audit requirements:** When a clerk overrides a warning (e.g. approving an invoice without a PO), what information do internal/external auditors require in the audit log?

---

## 2. Assumptions I Made (Where Answers Were Missing)

| Area | Assumption Made | How It Is Reflected in the Tool |
|---|---|---|
| **Trust Model** | Clerks cannot trust opaque AI confidence percentages; they need deterministic proof. | AI/OCR only extracts values **literally as printed**. A deterministic TypeScript audit engine (`verifier.ts`) computes `SAFE_TO_APPROVE`, `NEEDS_HUMAN_LOOK`, or `BLOCKED_HOLD`. |
| **Duplicate Prevention** | Duplicate payments come from both re-submissions and OCR/typing lookalikes. | Checks 4 signals: SHA-256 file hash, normalized vendor + invoice number, OCR homoglyph key (`O/Q→0`, `I/L→1`, `S→5`, `B→8`), and near-duplicate (same vendor + amount within 14 days). |
| **Standing Orders (POs)** | Invoices over £1,000 normally require a PO; invoices ≥ £10,000 require dual sign-off. | Flagged as `NEEDS_HUMAN_LOOK` with configurable thresholds in **Rules & AI Key**. |
| **Locale & Tax** | UK City Council defaults: `GBP (£)`, UK `DD/MM/YYYY` date priority, VAT rates `0% / 5% / 20%`, `£0.02` rounding tolerance. | Built into `normalizeDate`, `parseMoney`, and `checkMathReconciliation`. |
| **AI Privacy / Hosting** | Council or evaluator may test without an API key or prefer local-only processing. | Works **100% locally in-browser** using `pdfjs-dist` + `tesseract.js` OCR; optional Gemini Vision API key (BYOK) can be toggled in Settings. |
| **Ledger Persistence** | No live council ERP database is accessible in this challenge environment. | Seeded `SEED_LEDGER` with 5 realistic historical council payments (`localStorage` backed) and updates live as clerks approve invoices into the batch. |
| **ERP Integration** | CSV batch export with audit metadata is the most portable lowest-common-denominator ERP handoff. | **Export Batch** downloads an RFC-4180 CSV containing vendor, VAT, PO, totals, system verdict, extraction method, and any clerk override reason. |
