# Quotation & Invoice (Billing) Module — Implementation Plan

> Status: **Plan for review. No application code will change until approved.**
> Target delivery: **15 December 2026.**
> Scope: add Quotation, GST Invoice, and Without-GST Invoice management to the existing app. Do not rebuild or disturb attendance, payroll, incentives, accounts, or reporting modules.

---

## 1. Existing codebase analysis (what we reuse)

Confirmed from the current repo — nothing new in the stack is required.

- **Framework/stack:** Next.js 15 (App Router, React 19), TypeScript, Prisma + PostgreSQL (Neon free tier), next-auth (JWT, Credentials), shadcn/ui + Tailwind, SWR, `sonner` toasts. Hosted on Vercel. **All reused as-is.**
- **Auth & roles:** `getServerSession(authOptions)` + role checks; helper `requireRole()` in [lib/authz.ts](lib/authz.ts) (ADMIN/HR default). Billing will reuse this.
- **Company settings:** `SystemSettings` ([prisma/schema.prisma](prisma/schema.prisma)) already has `companyName`, `companyAddress`, `companyPhone`, `companyEmail`. Billing settings will **extend this same model** (no duplicate settings table). Settings UI at [components/admin/system-settings.tsx](components/admin/system-settings.tsx).
- **Money & formatting:** [lib/money.ts](lib/money.ts) (`round2`, `formatINR` → ₹1,50,000.00). Reuse. Add a small `amountInWords()` helper (pure, free).
- **Print pattern (free, already proven):** standalone print routes under [app/print/](app/print/) (e.g. `salary-statement`, `financial-statement`) — no sidebar, `@media print` CSS, `@page A4`, repeating `<thead>`, page-break rules, "Print / Save as PDF" button (browser print-to-PDF). Billing print pages follow the exact same pattern → **no paid PDF service**.
- **Accounts module:** complete and **must not auto-receive** billing postings (see §11).
- **Sidebar:** [components/app-sidebar.tsx](components/app-sidebar.tsx) uses a collapsible-group pattern already (Accounts, Reports). Add a **Billing** group the same way.
- **Migrations:** additive-only convention, applied via `prisma migrate deploy` (see [UPGRADE_NOTES.md](UPGRADE_NOTES.md)). Billing adds new tables only.

**Templates analysed** (`docs/TCL ESTIMATE.docx`, `docs/CUSTOMER INVOICE TYPE.docx`) — fields captured above. The client wants a **creative, modernised** design (not a literal clone) while preserving every legally required field.

---

## 2. Proposed data model (simplest maintainable structure)

The brief lists Quotation/QuotationItem/Invoice/InvoiceItem/DocumentSequence, but **recommends the simplest structure**. The three documents share ~90% of their fields, so the cleanest design is **one unified document table + one item table + a sequence table**, discriminated by a `docType` enum. This avoids duplicated logic and duplicate print/calc code.

**`BillingDocument`**
- `id`, `docType` (`QUOTATION | GST_INVOICE | NON_GST_INVOICE`), `docNumber` (unique), `docDate`
- `status` (`DRAFT | ISSUED | CANCELLED`)
- **Customer (manual, inline — no customer master):** `customerName`, `customerCompany?`, `customerPhone`, `customerEmail?`, `billingAddress`, `customerState?`, `customerStateCode?`, `customerGstin?`
- **Tax context:** `placeOfSupply?`, `isInterState` (derived from company vs customer state code), snapshot of company details at issue time (name/address/gstin/state) so historic documents never change if settings later change
- **Optional electronics fields (from invoice sample):** `itemModel?`, `itemSerial?`, `itemProductType?` (kept generic/optional — confirm, §16)
- **Totals (server-computed, decimal-safe):** `subTotal`, `cgstTotal`, `sgstTotal`, `igstTotal`, `taxTotal`, `roundOff`, `grandTotal`, `amountInWords`
- **Payment (from invoice sample):** `balanceReceived?`, `balanceDue?` (display-only; **not** an accounts posting)
- `terms?`, `authorisedSignatory?`, `notes?`, `createdBy`, `updatedBy?`, `createdAt`, `updatedAt`
- Indexes: `@@index([docType, docDate])`, `@@index([customerName])`, unique `docNumber`.

**`BillingDocumentItem`** (preserves historical price/rate per line)
- `id`, `documentId`, `serial`, `particulars`, `hsnCode?`, `quantity`, `unit?`, `unitPrice`, `gstRate` (0 for non-GST), `lineAmount`, `lineCgst`, `lineSgst`, `lineIgst`. Index `@@index([documentId])`.

**`DocumentSequence`** (atomic numbering)
- `id`, `docType`, `financialYear` (e.g. `2026-27`), `prefix`, `lastNumber`. Unique `@@unique([docType, financialYear])`.

> Currency fields use the project's existing `Float` convention with paise rounding at all boundaries (consistent with the rest of the app). Switching to Prisma `Decimal` is possible but deferred to avoid mixing types across the codebase — flagged in §13.

All changes are **new tables only** (plus additive `SystemSettings` columns). No existing data touched.

---

## 3. Quotation module flow

1. **Create Quotation** page: Document info (auto number + date) → Customer info (manual) → dynamic particulars table → live totals → terms/signatory → **Save Draft / Preview / Print / Download PDF**.
2. Totals: `line = qty × unitPrice`; GST optional on a quotation (default off, or flat/with-GST per client preference — §16). Grand total computed and **validated server-side**.
3. Save as `DRAFT`; "Finalise" sets `ISSUED` and locks the number.
4. Actions: create, view, edit (draft), search, print, PDF.
5. Print page mirrors the **TCL ESTIMATE** layout, modernised.

## 4. GST invoice module flow

1. Same creation shell, `docType = GST_INVOICE`.
2. Adds: company GSTIN (from settings snapshot), customer GSTIN, place of supply, HSN/SAC per line, per-line GST rate (default 18%).
3. **Intrastate** (company state code == customer state code) → split CGST + SGST (9% + 9% default). **Interstate** → IGST (18%). Determined automatically.
4. Amount in words, CGST/SGST/IGST summary, round-off, grand total.
5. On `ISSUED`: invoice number is permanent; **not silently editable or deleted** → edits blocked (or create a revision), and removal is a **Cancel/void** (`CANCELLED`, audit-kept) — confirm policy §16.

## 5. Without-GST invoice module flow

1. `docType = NON_GST_INVOICE`; GST fields hidden; no CGST/SGST/IGST.
2. Fields: number, date, company, customer, particulars, qty, unit price, subtotal, grand total, amount in words, terms, signature.
3. Likely a **Bill of Supply** (the permitted non-GST document) — to confirm (§16). Guard: taxable sales must still use the GST invoice (we will not let taxable transactions bypass GST).

---

## 6. GST calculation logic (free, server-validated)

```
lineAmount   = round2(quantity × unitPrice)
taxable      = Σ lineAmount
# per line, by applicable gstRate (default 18):
intrastate:  cgst = taxable × (rate/2)/100 ;  sgst = taxable × (rate/2)/100 ; igst = 0
interstate:  igst = taxable × rate/100      ;  cgst = sgst = 0
taxTotal     = cgstTotal + sgstTotal + igstTotal
grandTotal   = round2(taxable + taxTotal + roundOff)
amountInWords = toIndianWords(grandTotal)   // pure helper, no API
```
- Rate configurable **per line item** (default from settings, default 18%).
- Recalculates live on qty/price/rate change in the UI; **re-computed and validated on the server** on save (frontend totals never trusted).
- Worked example from brief (AC Main Board ×2 @ ₹5,000 → ₹10,000 + 9% + 9% = ₹11,800) will be a test case.
- No paid GST API — pure arithmetic.

---

## 7. Document numbering strategy

- Per `docType`, per **Indian financial year** (Apr–Mar), atomic increment inside a Prisma `$transaction` to prevent duplicates/races.
- Configurable prefix + padding in settings, e.g. `QUO/2026-27/001`, `INV/2026-27/044`, `BOS/2026-27/001`. Unique constraint on `docNumber` as a hard guard.
- Draft numbers reserved only on finalise (or reserved on create — confirm §16). Duplicate submissions prevented via unique number + idempotent save.

---

## 8. Print & PDF strategy (free)

- Dedicated print routes: `app/print/quotation/[id]`, `app/print/invoice/[id]` (handles GST and non-GST via `docType`). Same proven pattern as existing statements.
- A4 layout, print preview, direct print, **browser print-to-PDF** (no paid service), multi-page with repeated table headers, page-break-safe rows, no sidebar/nav in print, proper margins, company logo, bank details, terms, signature, footer.
- PDFs generated **on demand** (not stored) per the free-infra requirement.

---

## 9. Company billing settings (extend existing `SystemSettings`)

Add additive columns (reuse existing name/address/phone/email):
`companyGstin`, `companyState`, `companyStateCode`, `bankName?`, `bankAccountNo?`, `bankIfsc?`, `bankBranch?`, `defaultGstRate` (18), `defaultQuotationTerms?`, `defaultInvoiceTerms?`, `quotationPrefix`, `invoicePrefix`, `nonGstPrefix`. Surface in the existing Settings page under a new "Billing" card. **No duplicate settings model.**

---

## 10. API endpoints

- `GET/POST /api/billing/documents` — list (filters: docType, customer, docNumber, date range; **server-side pagination**) / create (server-computes & validates totals, assigns number atomically).
- `GET/PUT/DELETE /api/billing/documents/[id]` — view / edit draft / delete-or-cancel (issued GST invoices → cancel only).
- `POST /api/billing/documents/[id]/issue` — finalise draft → ISSUED.
- `GET /api/billing/documents/[id]/print` (or the print page fetches the doc) — full document for rendering.
- Billing settings reuse `GET/PUT /api/admin/settings` (extended).
- All guarded by `requireRole(["ADMIN","HR"])`; efficient queries with `select`/`include`, no N+1.

---

## 11. Existing accounts compatibility (critical)

- **No automatic accounts postings.** Creating a quotation or invoice creates **zero** `AccountTransaction` rows.
- Invoice ≠ payment received; the manual accounts workflow is preserved exactly.
- GST collected is never counted as income/profit (it isn't posted at all).
- If the client later wants invoice→accounts integration, I will propose a separate opt-in workflow (manual "record payment" that creates one income transaction) — **only after explicit approval**. Not in this phase.

---

## 12. Page & component structure

- Pages (thin wrappers + role guard, like existing admin pages):
  - `app/admin/billing/quotations/page.tsx` (list) + `.../new` + `.../[id]` (view/edit)
  - `app/admin/billing/gst-invoices/...`, `app/admin/billing/non-gst-invoices/...`
  - print routes under `app/print/quotation|invoice`.
- Components under `components/billing/`:
  - `document-form.tsx` (shared create/edit shell, driven by `docType`)
  - `particulars-table.tsx` (dynamic rows: add/remove/edit, live amounts)
  - `totals-summary.tsx`, `customer-fields.tsx`, `document-list.tsx` (shared list + filters + pagination)
  - `lib/billing/calc.ts` (GST math), `lib/billing/words.ts` (amount in words), `lib/billing/numbering.ts` (sequence).
- Sidebar: new **Billing** group → Quotations, GST Invoices, Without GST Invoices, Billing Settings. Each list page has a **Create** button. No other nav touched.

---

## 13. Creative / new design direction (as requested)

Rather than copy the old Word templates, a modern, branded A4 design — while keeping every legal field:
- Clean header band with logo + company block left, document title + number/date chip right.
- "Bill To" and "Ship/Place of supply" as two tidy panels.
- Crisp bordered particulars table with zebra rows and right-aligned numeric columns.
- A compact totals box (subtotal → CGST/SGST or IGST → round-off → **Grand Total** highlighted), amount-in-words line, bank-details + terms footer, signature block.
- Consistent with the app's violet accent, but print renders in high-contrast black/white for clarity.
- I'll produce 1–2 preview mockups for sign-off before finalising the print CSS.

---

## 14. Files to create / modify

**Create:** `lib/billing/{calc,words,numbering}.ts`; `app/api/billing/documents/route.ts`, `.../[id]/route.ts`, `.../[id]/issue/route.ts`; `app/admin/billing/**` pages; `app/print/quotation/[id]/page.tsx`, `app/print/invoice/[id]/page.tsx`; `components/billing/**`; one Prisma migration (`*_billing`).
**Modify:** `prisma/schema.prisma` (3 new models + additive `SystemSettings` columns); `components/admin/system-settings.tsx` + `app/api/admin/settings/route.ts` (billing fields); `components/app-sidebar.tsx` (Billing group). Nothing else.

---

## 15. Free infrastructure feasibility

- Neon free Postgres: ~3 small tables, modest rows — well within limits.
- Vercel: standard route handlers; no new cron. No paid APIs, no paid PDF/GST service, no extra DB.
- PDFs generated on demand via browser print (zero storage). Server-side pagination keeps queries light. **Feasible on current free tier.**

---

## 16. Pending client clarifications

1. **Company tax details** to seed settings: exact **GSTIN**, registered **state + state code**, and **bank details** for invoices.
2. **Numbering formats** + starting numbers per type (invoice sample is "044" — continue from there?). Reset each financial year?
3. **Non-GST document type:** confirm **Bill of Supply** (vs another permitted doc).
4. **GST on quotations:** show GST on quotations (sample estimate used a flat 18%) or keep quotations tax-optional?
5. **Per-line vs single GST rate:** sample estimate used one 18% on the total; invoice implies per-line. Default per-line with 18% default — OK?
6. **Electronics fields** (Model / Serial Number / Product) seen in the invoice sample — keep as optional header fields, or drop?
7. **Partial payment** fields (Balance Received / Balance Due) on invoices — include as display-only, or omit for now?
8. **Issued-invoice edit policy:** block edits + allow cancel/void, or allow a "revised invoice" with a new number?
9. **Round-off:** round grand total to the nearest rupee (common on Indian invoices)?
10. **Roles:** who can create/issue billing documents — ADMIN + HR (default), or a dedicated billing role?
11. Will you share the **logo** asset / final template preferences for the new design?

---

## 17. Implementation timeline (to 15 Dec 2026)

- **Phase B1:** schema + migration + billing settings (extend `SystemSettings`) + numbering.
- **Phase B2:** GST calc + amount-in-words libs (+ unit tests) and document APIs (create/list/view/edit/issue, server-validated totals).
- **Phase B3:** shared creation UI (customer + dynamic particulars + live totals) for all three doc types.
- **Phase B4:** list/history pages (search, filters, pagination, actions) + sidebar Billing group.
- **Phase B5:** new A4 print/PDF templates (quotation + GST + non-GST), preview sign-off.
- **Phase B6:** regression (build/lint/type-check), accounts-compatibility check, acceptance tests.

Each phase reviewed before the next; delivery by 15 Dec 2026.

---

## 18. Testing strategy

- **Unit:** GST math (intrastate split, interstate IGST, mixed per-line rates, rounding), amount-in-words, numbering atomicity/uniqueness.
- **Functional:** create quotation / GST invoice / non-GST doc; many particular rows; qty×price totals; CGST/SGST vs IGST; search/filters/pagination; print + PDF; multi-page docs; auth/permissions.
- **Compatibility:** confirm **no** `AccountTransaction` is created by billing; accounts totals unchanged.
- **Regression:** `npm run build`, type-check, and verify existing modules untouched (no new errors introduced).
- **Acceptance:** reproduce the two client sample documents and the worked GST example.

---

### Approval
Please review — especially **§2 (unified vs 4-table model)**, **§11 (no auto-accounts posting)**, **§13 (new design direction)**, and the **§16 clarifications** (tax details, numbering, non-GST doc type, edit policy). On approval I'll proceed phase-by-phase (B1→B6) without touching existing modules or production data.
