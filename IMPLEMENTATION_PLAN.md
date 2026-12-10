# Ruba Agencies — Attendance, Payroll, Accounts & Financial Reporting Upgrade
## Implementation Plan (for review — no code will change until approved)

> Status: **Analysis complete. Awaiting approval.** This document is the deliverable for the first task. No application code, schema, or data has been modified.

---

## 1. Current Application Architecture

**Stack (do not change):**
- **Framework:** Next.js 15.5 (App Router, React 19) — `app/` directory with server route handlers under `app/api/**`.
- **Language:** TypeScript 5.
- **Database:** PostgreSQL (Neon), accessed via **Prisma** (`@prisma/client`). Schema at [prisma/schema.prisma](prisma/schema.prisma). Migrations in [prisma/migrations/](prisma/migrations/) (3 existing).
- **Auth:** `next-auth` (JWT session strategy, Credentials provider + bcrypt). Config in [lib/auth.ts](lib/auth.ts). Session carries `id`, `role`, `employeeId`.
- **UI:** shadcn/ui components (Radix primitives) in [components/ui/](components/ui/), Tailwind CSS 3, `lucide-react` icons, `sonner` toasts, `recharts` charts, `swr` for data fetching ([lib/fetcher.ts](lib/fetcher.ts)).
- **Forms/validation:** `react-hook-form` + `zod` + `@hookform/resolvers`.
- **Native/mobile:** Capacitor (Android wrapper) for background geolocation — [capacitor.config.ts](capacitor.config.ts), `android/`, `native-shell/`. Powers the live-tracking/route-replay features.
- **Deployment:** Vercel ([vercel.json](vercel.json)), PWA via `@ducanh2912/next-pwa`.
- **Timezone:** Dates are stored at **UTC midnight**; server computations use `new Date(year, month-1, day)` (Vercel server runs UTC, so it currently aligns). Business timezone is India (₹ currency) — **Asia/Kolkata** needs explicit handling (see Risks).

**Folder structure (relevant):**
- `app/admin/*` — admin pages (thin wrappers that render a component from `components/admin/`).
- `app/api/admin/*` — admin API route handlers.
- `components/admin/*` — real admin UIs (e.g. [components/admin/salary-management.tsx](components/admin/salary-management.tsx) ~23KB, [components/admin/mark-attendance.tsx](components/admin/mark-attendance.tsx), [components/admin/system-settings.tsx](components/admin/system-settings.tsx)).
- `components/layout/dashboard-layout.tsx` — shell + sidebar ([components/app-sidebar.tsx](components/app-sidebar.tsx)).
- `lib/*` — business logic (salary calculator, date utils, prisma client, auth).

**Authorization pattern:** Every API route calls `getServerSession(authOptions)` and inline-checks `session.user.role` against an allow-list (`["ADMIN","HR"]`, or `ADMIN` only for settings mutation). There is **no central RBAC middleware** — checks are repeated per route. Roles: `ADMIN`, `HR`, `MANAGER`, `EMPLOYEE`.

---

## 2. Existing Module Analysis

| Area | Status | Location |
|---|---|---|
| Employee management | Complete (CRUD) | [app/api/admin/employees/](app/api/admin/employees/), `employee-list.tsx`, `employee-form.tsx`. `User` model holds `salary`, `employeeId`, `department`, `position`, leave balances. |
| Self attendance (check-in/out) | Complete, with geolocation | [app/api/attendance/route.ts](app/api/attendance/route.ts) |
| Admin mark attendance | Complete | [app/api/admin/attendance/mark/route.ts](app/api/admin/attendance/mark/route.ts) |
| Attendance reports | Complete | `components/admin/attendance-reports.tsx` |
| Leave management | Complete (approve/reject, balances) | [app/api/admin/leaves/](app/api/admin/leaves/), `LeaveRequest` model |
| Late approval workflow | Complete | `LateApprovalRequest` model, `late-approval-management.tsx` |
| Salary calculation | **Partial + buggy** | [lib/salary-calculator.ts](lib/salary-calculator.ts), [app/api/admin/salary/](app/api/admin/salary/), `SalaryRecord` model |
| System settings | Partial (not all fields persisted) | [app/api/admin/settings/route.ts](app/api/admin/settings/route.ts), `SystemSettings` model |
| Location tracking / replay | Complete | `LocationPing`, `DailyDistance`, `DailyRoute` |
| **Incentives** | **Does not exist** | — |
| **Advances** | **Does not exist** | — |
| **Accounts / transactions** | **Does not exist** | — |
| **Financial reports / P&L** | **Does not exist** | — |
| **Audit logs** | **Does not exist** | — |
| **PDF / print statements** | **Does not exist** (no print layouts or PDF lib) | — |

**Conclusion:** Module 1 (attendance/salary) exists and must be *fixed and extended*. Modules 2–4 (accounts, technician expenses, financial reports) and incentives/advances are *entirely new* and must be built, reusing `User` and existing patterns. No duplicate employee records will be created.

---

## 3. Attendance Bug Root Causes (confirmed by code reading)

### Bug A — Half-day attendance is paid as a full day (Issue 2) ✅ root cause confirmed
In [lib/salary-calculator.ts](lib/salary-calculator.ts) the per-day loop only special-cases `status === "ABSENT"`. Everything else (including `HALF_DAY`) falls into the `else` branch → `presentDays++` with **no deduction**. There is:
- no `HALF_DAY` branch in the calculator,
- no `halfDays` counter,
- no `halfDayDeductions` field on `SalaryRecord`.
So a half-day record never reduces salary.

### Bug B — Late arrival often produces no deduction (Issue 1) ✅ root causes confirmed
The calculator *does* compute a proportional late deduction from `checkInTime` vs `workingHoursStart`. It fails in practice for three compounding reasons:

1. **Admin-marked "LATE" without a check-in time:** [app/api/admin/attendance/mark/route.ts](app/api/admin/attendance/mark/route.ts) only stores `checkInTime` if the admin typed one. If the admin just selects status = LATE (the common case in the client's example "arrives after 10:30"), `checkInTime` is `null` → the calculator's late block is skipped → **zero deduction**. This is the most likely explanation for the client's report.
2. **Save path is broken / fields mismatched:** [app/api/admin/salary/route.ts](app/api/admin/salary/route.ts) POST persists `calculation.uninformedLeaveDeductions` and `calculation.weekendLeaveDeductions` — **neither field exists** on the calculator's return type (it returns `sandwichDeductions`, `absentDeductions`). They save as `undefined`→default `0`. Also `absentDeductions` and `sandwichDeductions` are folded into `totalSalary` but are **not stored in any column**, so the saved breakdown doesn't reconcile with the stored total. The breakdown the client sees is wrong/zeroed.
3. **Grace period & deduction-rate settings are ignored:** `SystemSettings.lateThreshold` (grace) and `lateDeductionRate` are never read by the calculator. It deducts from minute 1 at 100%. So the behaviour does not match any configurable policy, and `lateThreshold`/`lateDeductionRate` are effectively dead config.

### Bug C — Hardcoded policy values scattered across the code
- Self check-in ([app/api/attendance/route.ts](app/api/attendance/route.ts)) hardcodes a **9:15** late flag and **17:00** checkout / `totalHours - 8` overtime, ignoring `SystemSettings.workingHoursStart/End`.
- The calculator hardcodes Sundays as the only weekend, ignoring `SystemSettings.weekendDays`.

### Bug D — Settings not fully persisted / inconsistent defaults
[app/api/admin/settings/route.ts](app/api/admin/settings/route.ts) PUT only writes `workingHours*`, `lateThreshold`, `overtimeThreshold`, `autoDeduct*`. It never persists `lateDeductionRate`, `leaveDeductionRate`, `weekendDays`, `holidayDates`. Schema default `lateThreshold = 0` vs GET-created default `15` vs PUT default `15` are inconsistent. The settings page exposes no half-day/grace/reporting-time policy fields.

### Bug E — Late-approval is ignored by payroll
An approved `LateApprovalRequest` does not waive the late deduction in the calculator. (Needs client confirmation — see clarifications.)

**Net effect:** half-days never deduct; admin-marked lates usually don't deduct; and even when a deduction is computed, the persisted breakdown is unreliable. These are the issues the client is seeing.

---

## 4. Complete Client Requirement Breakdown
(Condensed from the brief; drives the module plan below.)

- **M1 Attendance & Salary:** fix late deduction (Bug A/B), fix half-day deduction, configurable attendance rules, monthly payroll with full breakdown, **manual monthly incentives**, printable A4 technician statement.
- **M2 Daily Accounts:** dashboard, initial opening balance (once), daily transaction entry (income/expense), categories, **automatic closing balance + carry-forward**, historical-edit recalculation, daily accounts book/ledger.
- **M3 Technician-wise Expenses:** link expenses to `User`, monthly technician expense report, **advance management** (issue/recover, no double counting).
- **M4 Monthly Financial Report:** P&L, income/expense/technician breakdowns, **automated generation on the 1st**, printable A4 statement.
- **M5 Payroll↔Accounts integration:** keep accounts **manual**; do **not** auto-post payroll; never double-count salary/incentive/advance.
- **M6 UI/UX:** match existing design system, Indian currency formatting, responsive, print layouts.
- **M7 DB/Backend:** non-destructive migrations, decimal currency, indexes, server-side validation, audit logs, idempotent scheduled job.
- **M8 Testing:** attendance, accounts, reporting, regression.

---

## 5. Proposed Module Architecture

Reuse existing patterns: thin `app/<section>/page.tsx` wrappers → feature component in `components/<section>/` → `app/api/**` route handlers → `lib/**` pure business logic → Prisma.

New `lib/` business-logic modules (all server-side, unit-testable, no frontend-trusted totals):
- `lib/salary-calculator.ts` — **modify** (half-day, grace, rate, incentive-aware totals; keep signature compatible).
- `lib/payroll.ts` — **new**: compose attendance calc + incentive + advance adjustment into a payroll statement.
- `lib/accounts/balance.ts` — **new**: derived opening/closing/running-balance engine (single source of truth).
- `lib/accounts/categories.ts` — **new**: category constants + seed helpers.
- `lib/reports/financial.ts` — **new**: monthly P&L + technician breakdown aggregation.
- `lib/money.ts` — **new**: integer-paise helpers + `formatINR()` (Indian grouping `₹1,50,000`).
- `lib/audit.ts` — **new**: `writeAuditLog()` helper.
- `lib/authz.ts` — **new (optional)**: small `requireRole(session, roles)` helper to DRY the repeated inline checks (non-breaking; routes opt in).

---

## 6. Database Schema Changes (additive & non-destructive only)

> All changes are new models or **new nullable/defaulted columns**. No column drops, no renames of in-use columns, no truncation. Migrations created with `prisma migrate dev` locally and applied to production with `prisma migrate deploy`. **Never** `migrate reset`/`db push --force`.

**Modify `SystemSettings`** — add attendance-policy fields (all defaulted, backward compatible):
- `reportingTime String @default("10:00")` — **official reporting time = 10:00 AM** (client-confirmed), editable in Settings.
- `graceMinutes Int @default(0)` — **configurable in Settings, filled manually by admin** (client-confirmed). Late deduction starts only after `reportingTime + graceMinutes`.
- `lateDeductionType String @default("PROPORTIONAL")` — **client-confirmed PROPORTIONAL, per minute** (`(lateMinutes − graceMinutes) × minuteRate`). (`FIXED`/`NONE` kept as future options.)
- `lateFixedAmount Decimal? @db.Decimal(12,2)` (only used if type = FIXED)
- `halfDayThresholdMinutes Int @default(240)` (lateness beyond which a present day becomes half-day — **still TBD**, independent of the per-minute late rule)
- `halfDayDeductionFraction Decimal @default(0.5) @db.Decimal(4,3)` — **client-confirmed configurable in Settings** (default 50%).
- `unpaidLeaveDeductsFullDay Boolean @default(true)` — **client-confirmed: UNPAID leave deducts a full day** (like an absence).
- `approvedLateWaivesDeduction Boolean @default(true)` — **client-confirmed: an approved `LateApprovalRequest` waives that day's late deduction.**
- `accountsTimezone String @default("Asia/Kolkata")`

**Modify `SalaryRecord`** — add fields so the breakdown reconciles with the total:
- `halfDays Int @default(0)`, `halfDayDeductions Decimal @default(0)`
- `absentDeductions Decimal @default(0)`, `sandwichDeductions Decimal @default(0)`
- `incentiveAmount Decimal @default(0)`
- `advanceAdjustment Decimal @default(0)`
- `otherDeductions Decimal @default(0)`
- `status String @default("CALCULATED")` (`CALCULATED` | `APPROVED` | `PAID`)
- (Currency columns stay `Float` in existing rows; **new** money columns use `Decimal(12,2)`. Migrating existing `Float` columns to `Decimal` is optional and listed as a risk — default is to leave them.)

**New models:**
- `TechnicianIncentive` — `userId, month, year, amount Decimal, remarks, createdBy, createdAt, updatedAt`. `@@unique([userId, month, year])` (one row/month; edits update it — satisfies "prevent duplicate incentive totals"). Audited.
- `TechnicianAdvance` — `userId, issueDate, amount Decimal, remarks, status, createdBy, createdAt, updatedAt`.
- `AdvanceAdjustment` — `advanceId, amount Decimal, adjustedOn, month, year, source` (`PAYROLL`|`MANUAL`), `createdBy`. Lets us compute outstanding = issued − Σ adjustments, with no double counting.
- `TransactionCategory` — `id, name, type (INCOME|EXPENSE), isSystem Boolean, isActive Boolean, createdAt, updatedAt`. Deactivate (never hard-delete) if linked.
- `AccountTransaction` — `id, date (date), type (INCOME|EXPENSE), categoryId, description, amount Decimal(12,2), userId? (technician), paymentMethod?, referenceNo?, remarks?, createdBy, createdAt, updatedBy?, updatedAt`. Indexes: `@@index([date])`, `@@index([categoryId])`, `@@index([userId])`, `@@index([type, date])`.
- `OpeningBalance` — `id, startDate, amount Decimal(12,2), remarks, createdBy, createdAt, updatedAt`. Single anchor row (enforced in app logic + unique guard). Audited.
- `DailyAccountSummary` *(optional cache)* — `date @unique, openingBalance, totalIncome, totalExpense, closingBalance, updatedAt`. Derived cache for dashboard speed; the **source of truth remains `AccountTransaction` + `OpeningBalance`** so historical edits recompute deterministically.
- `MonthlyFinancialReport` — `month, year @@unique([month,year]), openingBalance, totalIncome, totalExpense, netProfit, profitMargin Decimal, closingBalance, payload Json (snapshot), status (PENDING|GENERATED|FAILED), generatedAt, generatedBy?, revision Int`. Idempotent; snapshot preserved.
- `AuditLog` — `id, actorId, action, entity, entityId, before Json?, after Json?, createdAt`. Indexes on `entity, entityId` and `createdAt`.

---

## 7. API Endpoint Plan

**Attendance/Payroll (modify + add):**
- `GET/PUT /api/admin/settings` — extend to persist all policy fields.
- `POST /api/admin/salary/calculate` — unchanged contract; richer calculation.
- `POST/GET /api/admin/salary` — fix field mapping; include incentive + advance.
- `GET /api/admin/payroll/statement?userId&month&year` — **new**: day-wise rows + summary for the printable statement.
- `GET/POST/PUT /api/admin/incentives` — **new**: list/upsert monthly incentive (audited).
- `GET/POST /api/admin/advances`, `POST /api/admin/advances/[id]/adjust` — **new**.

**Accounts:**
- `GET/POST /api/accounts/opening-balance` — **new** (POST once; ADMIN only; audited).
- `GET/POST /api/accounts/transactions` (paginated, filters: date range, type, category, employee, search).
- `GET/PUT/DELETE /api/accounts/transactions/[id]` — edit/reverse triggers balance recompute for affected dates onward.
- `GET/POST/PUT /api/accounts/categories` (deactivate, never delete if linked).
- `GET /api/accounts/dashboard?range=...` — **new**: summary cards from real data.
- `GET /api/accounts/day?date=...` — **new**: ledger for a date (opening, rows w/ running balance, closing).

**Reports:**
- `GET /api/reports/technician-expense?month&year&userId?` — **new**.
- `GET /api/reports/financial?month&year` — **new**: live P&L.
- `POST /api/reports/financial/generate` — **new**: idempotent snapshot generation (manual regenerate for ADMIN).
- `GET /api/reports/history` — **new**.
- `GET /api/cron/monthly-report` — **new**: Vercel Cron target (secured by `CRON_SECRET`), idempotent.

All mutations: server-side `zod` validation, role check, audit log where financial, money parsed to `Decimal`/paise on the server. No totals trusted from the client.

---

## 8. Page & Component Structure

Sidebar ([components/app-sidebar.tsx](components/app-sidebar.tsx)) gains grouped sections (admin/HR only; accounts restricted further per clarification). Reuse existing `Collapsible` sub-menu pattern already present.

- **Attendance** (existing): Attendance Reports, Mark Attendance, **+ Attendance Settings** (surface new policy fields — extend `system-settings.tsx`).
- **Payroll**: Monthly Payroll (enhance `salary-management.tsx`), Technician Incentives (new; embedded in payroll page per brief), Technician Advances (new), Salary Statements (new printable).
- **Accounts**: Accounts Dashboard, Daily Accounts Book, Income Transactions, Expense Transactions, Transaction Categories (all new).
- **Reports**: Technician Expense Report, Monthly Financial Report, Profit & Loss, Report History (all new).

New components under `components/accounts/`, `components/payroll/`, `components/reports/`, plus `components/print/` for A4 layouts. Printable pages: dedicated routes (e.g. `app/print/salary-statement/[...]`) using a print-only layout (no sidebar), CSS `@media print`, repeated `<thead>`, `page-break` rules. PDF via browser print-to-PDF first; evaluate a lib only if the client needs server-side PDF (avoid new deps unless required — see clarifications).

---

## 9. Attendance & Payroll Calculation Flow

Per working day, classify exactly once (no double deduction):
1. Non-working day (weekend per `weekendDays`, or holiday) → paid, skip.
2. `ABSENT` / no record / rejected-leave → **absent** (1 × dailyRate). Sundays adjacent to an unapproved absence keep the existing "sandwich" deduction.
3. Approved leave (paid types) → no deduction; **unpaid leave (`UNPAID`) → full-day deduction** (client-confirmed, `unpaidLeaveDeductsFullDay`).
4. `HALF_DAY` **or** present-but-late-beyond-`halfDayThreshold` → **half-day** (`halfDayDeductionFraction × dailyRate`, fraction configurable in Settings), and **skip** the late deduction for that day (mutually exclusive — prevents stacking).
5. Present & late within half-day threshold → **late deduction (client-confirmed): PROPORTIONAL, per minute** = `(lateMinutes − graceMinutes) × minuteRate`, where lateMinutes is measured from the configured **10:00 reporting time** and grace comes from Settings. **If the day has an approved `LateApprovalRequest`, the late deduction is waived** (client-confirmed, `approvedLateWaivesDeduction`).

Then:
```
attendanceDeductions = lateDeductions + halfDayDeductions + absentDeductions + sandwichDeductions + unpaidLeaveDeductions
grossPayable = baseSalary − attendanceDeductions + incentive
netPayable   = grossPayable − advanceAdjustment − otherDeductions
```
All money rounded to paise per component, total derived from rounded parts (keeps existing reconciliation approach). `SalaryRecord` stores every component so the breakdown reconciles to the total. Statement endpoint returns day-wise rows (date, day, in/out, hours, late mins, status, deduction, remarks) + summary.

---

## 10. Daily Accounts Calculation Flow

Single source of truth = `OpeningBalance` anchor + `AccountTransaction` rows. **Derived** balances (not mutable stored running totals):
```
closing(day)      = opening(day) + Σincome(day) − Σexpense(day)
opening(day)      = closing(previous day with activity)  // carried forward across empty days, months, years
opening(anchorDay)= OpeningBalance.amount
running(txn)      = opening(day) + cumulative(income−expense) up to that txn (deterministic order)
```
Deterministic ordering: `ORDER BY date, createdAt, id`. Historical edit/add/delete → recompute from the earliest affected date forward (or recompute the optional `DailyAccountSummary` cache) inside a **Prisma `$transaction`** so records never go inconsistent. Negative balances allowed but flagged in UI. If month is finalised (report `GENERATED`) → block edits unless an ADMIN "reopens" (audited) — **confirm finalisation policy**.

---

## 11. Monthly Financial Reporting Flow

From `AccountTransaction` for the month (opening balance is **not** income):
```
totalIncome   = Σ income txns
totalExpense  = Σ expense txns (recognised expenses; advances handled separately)
netProfit     = totalIncome − totalExpense        // profit if ≥0, else loss
profitMargin  = totalIncome > 0 ? netProfit/totalIncome × 100 : 0   // zero-income safe
openingBalance= opening(1st of month);  closingBalance = closing(last day)
```
Breakdowns: income by category; expense by category (salary, petrol, incentive, rent, electricity, water, maintenance, transport, office, other); technician-wise (salary/petrol/incentive/advance/other/total). **Advances issued are cash-out but shown separately and not counted as a recognised salary expense**; advance *adjusted against salary* is not re-counted (payroll already reflects it). Closing balance and net profit are reported as distinct values.

---

## 12. Automated Report Generation Strategy

- **Vercel Cron** (`vercel.json` `crons`) hitting `GET /api/cron/monthly-report` at `30 18 1 * *` UTC = **00:00 IST on the 1st** (Asia/Kolkata). Secured via `Authorization: Bearer $CRON_SECRET`.
- Job: determine previous completed month (in IST), compute totals, **upsert** `MonthlyFinancialReport` keyed `@@unique([month,year])` → idempotent (no duplicates). On success `status=GENERATED`; on error `status=FAILED` + log, and the next run / manual trigger retries.
- **Recovery:** on each run also backfill any immediately-prior month left `PENDING/FAILED`. Manual `POST /api/reports/financial/generate` for ADMIN (regenerate bumps `revision`, keeps prior snapshot). Does not depend on an admin opening the app.

---

## 13. Security & Permission Requirements

- Reuse `getServerSession` + role checks; introduce optional `requireRole()` helper to reduce duplication.
- **Accounts/financial data is sensitive** → restrict to `ADMIN` (and `HR`/`ACCOUNTANT` per clarification). Not visible to `EMPLOYEE`.
- Settings mutation stays `ADMIN`-only.
- All financial math server-side; client-submitted totals ignored/recomputed.
- Audit logs on: opening balance, transaction create/edit/delete, category deactivation, incentive/advance changes, report (re)generation, month reopen.
- Cron endpoint rejects requests without `CRON_SECRET`.
- `zod` validation + Prisma `$transaction` for multi-row integrity; pagination on all list endpoints to avoid large payloads / N+1 (use `include`/`select` deliberately).

---

## 14. Implementation Phases (gated — each reviewed before the next)

1. **Phase 1 — Analysis** *(this document)*.
2. **Phase 2 — Attendance/salary bug fixes:** calculator half-day + late (grace/rate/type), fix save-path field mapping, make check-in/settings policy-driven, extend `SystemSettings` + Attendance Settings UI. Backward-compatible migration.
3. **Phase 3 — Payroll + incentives + salary statement:** enhance `salary-management.tsx`, incentive entry, printable A4 statement.
4. **Phase 4 — Accounts core:** categories, transaction entry, daily accounts book.
5. **Phase 5 — Balance engine:** opening balance, derived closing/carry-forward, historical recompute in transactions.
6. **Phase 6 — Technician expenses + advances.**
7. **Phase 7 — Monthly P&L report (live).**
8. **Phase 8 — Automated generation (Vercel Cron) + recovery.**
9. **Phase 9 — Print/PDF/Excel (as approved).**
10. **Phase 10 — Security, performance, full regression.**

---

## 15. Testing Strategy

- **Unit (pure `lib/`):** salary calculator cases (on-time, within grace, late proportional, late >half-day threshold, explicit HALF_DAY, absent, paid vs unpaid leave, holiday/weekend, no double deduction, incentive + advance netting); balance engine (carry-forward across empty days/month/year, historical edit recompute, deterministic running balance, negative balance); P&L (zero-income margin, profit, loss, advance non-double-count). *(No test runner exists today — propose adding `vitest` as a devDependency for `lib/` only; confirm with client before adding.)*
- **Integration/manual:** API auth/role matrices, pagination, idempotent cron (double-fire → one report), concurrent transaction submits.
- **Regression (existing):** `npm run build`, `npm run lint`, `tsc --noEmit`. (No unit/integration suite exists currently.) Verify existing attendance, leave, tracking, replay still work.
- **Acceptance:** walk through the client's worked examples (₹50,000 opening → Jan 1/2/3 carry-forward; ₹2,00,000 income / ₹1,50,000 expense → ₹50,000 profit / 25% margin; Siva ₹6,000 & Abishek ₹7,000 incentives).

---

## 16. Risks & Unresolved Business Rules

- **Policies confirmed:** reporting time 10:00; grace configurable in Settings; late = proportional per minute after grace; half-day fraction configurable (default 50%); unpaid leave deducts a full day; approved late request waives the deduction. **Only remaining open item:** the half-day *lateness threshold* value (`halfDayThresholdMinutes`, default 240) — admin can tune in Settings; not blocking.
- **`Float` currency columns** on `User.salary`/`SalaryRecord` risk rounding; new money uses `Decimal`. Converting existing columns is optional and deferred (risk of touching production data).
- **Timezone:** correct IST handling for "today", month boundaries, and cron timing; UTC-midnight storage must be reconciled with IST day boundaries.
- **Concurrency on balance recompute:** must use DB transactions; heavy historical edits on large ledgers could be slow → the optional `DailyAccountSummary` cache mitigates.
- **PDF/Excel:** may require a new dependency (brief says avoid unnecessary deps) — confirm scope; default to browser print-to-PDF.
- **No existing test runner** — adding one is a (small) new dependency.
- **Production DB access:** migrations must be applied with `migrate deploy` only; need confirmation of a safe migration window and a backup.

---

## 17. Client Clarification Questions

> **Answered (2026-12-10):** Q1–Q3 resolved by client → reporting time **10:00 AM**, **grace period configurable in Settings** (admin fills manually), late deduction **proportional per minute** after grace. Reflected in §6 and §9.

1. ✅ **Reporting time & grace:** Official reporting time is **10:00 AM**; grace period is **entered manually in Settings**; deduction starts after `10:00 + grace`.
2. ✅ **Late handling:** **Proportional hours/minutes** deduction (not a flat half-day) for late arrival.
3. ✅ **Late deduction method:** **Proportional, per minute** (`(lateMinutes − grace) × minuteRate`).
4. ✅ **Half-day amount:** **configurable in Settings**, default **50%** of the day's pay.
5. ✅ **Unpaid leave (`UNPAID`):** **deducts a full day** like an absence.
6. ✅ **Approved late requests:** an approved `LateApprovalRequest` **waives** that day's late deduction.
7. **Advance ↔ payroll:** should advances auto-deduct from salary, or only be adjusted manually? (Default: manual, to avoid double counting.)
8. **Accounts access:** which roles may view/enter accounts & financial reports? (ADMIN only, or also HR / a dedicated Accountant?)
9. **Month finalisation:** should editing a finalised month be blocked, or allowed via an audited "reopen"?
10. **Weekly off:** only Sunday, or also alternate Saturdays / other days?
11. **PDF/Excel:** is browser print-to-PDF enough, or do you need downloadable PDF/Excel files (may need a new library)?
12. **Opening balance date & amount** to seed the accounts system (e.g. ₹50,000 on which date?).
13. **Incentives:** one incentive entry per technician per month (editable), or multiple stacked entries?
14. **Adding a test framework** (`vitest`) for financial calculations — acceptable?

---

## 18. Files to Modify / Create

**Modify (existing):**
- [prisma/schema.prisma](prisma/schema.prisma) — add fields + new models (additive).
- [lib/salary-calculator.ts](lib/salary-calculator.ts) — half-day, grace, rate/type, policy-driven weekends, incentive-aware outputs.
- [app/api/admin/salary/route.ts](app/api/admin/salary/route.ts) — fix field mapping; include incentive/advance; status.
- [app/api/admin/settings/route.ts](app/api/admin/settings/route.ts) — persist all policy fields.
- [app/api/attendance/route.ts](app/api/attendance/route.ts) & [app/api/admin/attendance/mark/route.ts](app/api/admin/attendance/mark/route.ts) — use settings (not hardcoded 9:15/17:00); ensure LATE records capture a check-in time.
- [components/admin/salary-management.tsx](components/admin/salary-management.tsx) — payroll enhancements + incentive entry.
- [components/admin/system-settings.tsx](components/admin/system-settings.tsx) — attendance-policy fields UI.
- [components/app-sidebar.tsx](components/app-sidebar.tsx) — Payroll / Accounts / Reports sections.
- [vercel.json](vercel.json) — add `crons`.
- [prisma/seed.ts](prisma/seed.ts) — seed default transaction categories.

**Create (new) — high level:**
- `lib/`: `payroll.ts`, `accounts/balance.ts`, `accounts/categories.ts`, `reports/financial.ts`, `money.ts`, `audit.ts`, `authz.ts`.
- `app/api/admin/`: `incentives/route.ts`, `advances/route.ts`, `advances/[id]/adjust/route.ts`, `payroll/statement/route.ts`.
- `app/api/accounts/`: `opening-balance/route.ts`, `transactions/route.ts`, `transactions/[id]/route.ts`, `categories/route.ts`, `dashboard/route.ts`, `day/route.ts`.
- `app/api/reports/`: `technician-expense/route.ts`, `financial/route.ts`, `financial/generate/route.ts`, `history/route.ts`.
- `app/api/cron/monthly-report/route.ts`.
- Pages (thin wrappers) under `app/admin/payroll/*`, `app/admin/accounts/*`, `app/admin/reports/*`, and print routes under `app/print/*`.
- Components under `components/payroll/`, `components/accounts/`, `components/reports/`, `components/print/`.
- New Prisma migration(s) under `prisma/migrations/`.
- Docs: update `DEPLOYMENT.md` / env (`CRON_SECRET`) and migration notes.

---

### Approval
Please review — especially **§16 risks** and **§17 clarifications** (particularly the attendance policy questions, which block Phase 2). On approval I will proceed **phase by phase**, starting with Phase 2, without touching production data.
