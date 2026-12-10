# Upgrade Notes — Attendance, Payroll, Accounts & Financial Reporting

This documents everything added by the upgrade (Phases 2–10): database migrations,
environment variables, new modules, and a testing/deployment runbook.

---

## 1. Database migrations (apply in order)

All migrations are **additive and non-destructive** (new columns/tables with safe
defaults). No existing column is dropped, renamed, or truncated.

| Migration | Adds |
|---|---|
| `20261210000000_phase2_attendance_policy` | `system_settings` attendance-policy columns; `salary_records` breakdown columns (half-day, absent, sandwich, half-days) |
| `20261210010000_phase3_incentives` | `technician_incentives` table; `salary_records.incentiveAmount` |
| `20261210020000_phase4_accounts` | `transaction_categories`, `account_transactions`, `opening_balance`; `TransactionType` enum |
| `20261210030000_phase6_advances` | `technician_advances`, `advance_adjustments` |
| `20261210040000_phase8_report_snapshots` | `monthly_financial_reports` |

**Apply to production (safe):**
```bash
npx prisma migrate deploy
```
Take a database backup / Neon branch first per your own process. Do **not** run
`prisma migrate reset` or `prisma db push --force` (destructive).

After deploy, the Prisma client is regenerated automatically by the `postinstall`
script (`prisma generate`).

---

## 2. Environment variables

| Variable | Required | Purpose |
|---|---|---|
| `DATABASE_URL` | existing | Postgres (Neon) connection |
| `NEXTAUTH_SECRET` | existing | next-auth JWT secret |
| `CRON_SECRET` | **new** | Secures `/api/cron/monthly-report`. Set a long random value in Vercel → Project → Settings → Environment Variables. Vercel Cron automatically sends it as `Authorization: Bearer <CRON_SECRET>`. Without it the endpoint returns 401 by design. |

---

## 3. Scheduled jobs (`vercel.json`)

| Path | Schedule (UTC) | Meaning |
|---|---|---|
| `/api/location/finalize` | `35 16 * * *` | existing |
| `/api/cron/monthly-report` | `30 0 1 * *` | **new** — 00:30 UTC on the 1st = 06:00 IST on the 1st. Generates the previous completed month's P&L snapshot (idempotent), and backfills the month before if missing/failed. |

---

## 4. New modules & pages

**Attendance / Payroll**
- Attendance policy now fully configurable in **System Settings** (reporting time, grace, half-day threshold & fraction, unpaid-leave, approved-late waiver).
- Salary calculator fixed: half-day deduction, proportional late deduction from reporting time + grace, approved-late waiver, unpaid-leave full day, no double deductions, reconciling stored breakdown.
- **Salary Management**: monthly incentive entry + Net Payable; **Print Statement** (A4 at `/print/salary-statement`).
- **Technician Advances** (`/admin/advances`): issue + recover, outstanding tracking.

**Accounts**
- **Accounts Dashboard** (`/admin/accounts`): today / month / range summaries, opening-balance setup.
- **Daily Accounts Book** (`/admin/accounts/book`): ledger with automatic running balance, add/edit/delete, filters, print.
- **Transaction Categories** (`/admin/accounts/categories`): manage income/expense categories (deactivate, never hard-delete).
- Opening/closing balances are **derived** from the opening-balance anchor + transactions, so historical edits stay consistent automatically.

**Reports**
- **Technician Expense Report** (`/admin/reports/technician-expense`) + per-technician detail page.
- **Monthly Financial Report / P&L** (`/admin/reports/financial`): summary, income/expense/technician breakdowns, CSV export, A4 statement (`/print/financial-statement`).
- **Report History** (`/admin/reports/history`): auto-generated monthly snapshots with view/regenerate.

---

## 5. Key business rules implemented

- **Attendance deductions** (all configurable in Settings): late = proportional per minute after grace; late beyond the half-day threshold → half-day; explicit half-day → configurable fraction; unpaid leave → full day; approved late request → waived. Deductions are mutually exclusive (never stacked).
- **Advances are loans, not expenses** — excluded from recognised expenses and net profit, tracked in their own register, never double-counted against salary.
- **Opening balance is not income; closing balance ≠ net profit** — reported separately.
- **Profit margin** is zero-income safe; losses display clearly.
- Accounts are **manual** — payroll is never auto-posted into accounts (per requirement).

---

## 6. Testing / acceptance checklist

Run the existing build before deploy:
```bash
npm run build      # compiles clean
```

Functional checks after applying migrations:
- **Attendance/salary**: on-time, late (within grace, proportional, beyond half-day threshold), explicit half-day, absent, approved leave, unpaid leave, approved-late waiver → re-run "Calculate Salary" at month end for final figures.
- **Incentives**: enter per technician, Net Payable updates, salary record stores it, statement prints.
- **Accounts**: set opening balance once; add multiple income/expense on a day; closing balance and next-day opening carry forward; empty days carry forward; edit/delete a past transaction → later balances stay consistent.
- **Advances**: issue, partial recovery, outstanding decreases, status → CLEARED; appears in technician expense report without double counting.
- **Reports**: P&L totals match transactions; zero-income month → 0% margin; loss shows red; CSV and A4 print.
- **Cron**: with `CRON_SECRET` set, hitting `/api/cron/monthly-report` with the Bearer token generates last month's snapshot; a second call is a no-op (idempotent); manual regenerate bumps the revision.

---

## 7. Pre-existing issues (not introduced by this upgrade, left untouched)

- TypeScript shows pre-existing errors in the original routes (`getServerSession` imported from `next-auth` instead of `next-auth/next`; existing `[id]` routes using the old synchronous `params` signature; `session.user` typing). The project builds with `typescript.ignoreBuildErrors` / `eslint.ignoreDuringBuilds`, and these were present before the upgrade. New code uses the correct patterns (`next-auth/next`, `Promise<params>`).
- Currency is stored as `Float` throughout (matching the existing schema); all new money math rounds to paise at boundaries. Converting to `Decimal` was deliberately deferred to avoid touching existing data.

---

## 8. Open clarifications (defaults applied, adjustable in Settings)

- Half-day lateness threshold default **240 min** (tunable in Settings).
- Accounts access currently **ADMIN + HR**; opening-balance set and report regeneration are **ADMIN only**. Adjust in `lib/authz.ts` if a dedicated Accountant role is added.
