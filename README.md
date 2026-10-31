# Ryzova HQ — Founder Console

**Purpose:** Private internal operating dashboard for Ryzova: finances, products, studio work, user metrics, valuations, tasks and reports.

**Current status:** **Frontend demonstration only — NOT production-secure.** All included company revenue, clients, accounts, user counts, product statuses and business values are fictional sample records. The demo data is saved in the current browser using `localStorage`. **Never enter actual company financial, customer or confidential information in this version.** A private GitHub repository or `noindex` meta tag does *not* secure a deployed website.

## Stack

- TanStack Start + React 19 + TypeScript
- Tailwind CSS 4 and Ryzova dark navy/gold theme
- Recharts + Lucide
- Existing typed demo domain models in `src/lib/hq/types.ts`
- Shared calculation engine `src/lib/hq/calc.ts`, currency helpers `money.ts`
- Browser-only external state store `src/lib/hq/store.ts` with demo seed `seed.ts`

## Interface

- **Overview:** founder metrics, cash and recurring-revenue summaries, revenue/expense/profit chart, product distribution, business units, alerts and recent entries.
- **Finance:** manual transactions, status/type/search filters, edits, delete confirmation, CSV export, categories, sample USD/LKR rate and preservation of the entry's original FX rate.
- **Products:** portfolio cards, status/category filters, create/edit, details, period income/expenses, MRR and manual monthly user snapshots.
- **Studio:** client-project profitability and outstanding invoice records (read-only initial view).
- **Analytics:** business-unit comparisons (initial view).
- **Users & Growth:** MAU by product, with known caveat that users can overlap.
- **Valuations:** existing manual/scenario snapshots (initial view). Estimates are not certified market values.
- **Operations:** add tasks, change task status, view milestone dates.
- **Reports:** period comparison and full ledger CSV export.
- **Activity:** browser demo event history; not a tamper-resistant server log.
- **Settings:** dark/light mode, dashboard widget visibility, demo USD/LKR rate and sample-data reset.

The app navigation currently uses hash fragments (e.g. `/#finance`). The entire demo is at the root route; deploy only to a restricted preview until secure auth exists.

## Getting started

```bash
bun install --frozen-lockfile
bun run dev
bunx tsc --noEmit
bun run test
bun run build
```

If using npm instead, install dependencies with `npm install` (the project currently includes a Bun lockfile).

## Money and evidence rules

- Monetary amounts are stored in integer minor units (e.g. cents).
- Reporting currency is LKR by default; sample FX rates are manually configured.
- Each saved transaction stores its original currency and historical conversion.
- Paid income affects cash receipts; pending invoices contribute to reported revenue but not cash received.
- Founder contributions, withdrawals and internal transfers are **not** revenue; refunds reduce revenue and cancelled entries are excluded.
- Cash balance, net profit and valuations are different measures. Never equate them.
- Product and Studio breakdowns derive from linked transactions. Shared company expenses remain distinct.
- MAU totals across products can double-count people.
- Every prototype metric should be described as **DEMO**, never a live business claim.

## Phase 1 secure cloud foundation (in progress)

The new backend integration is implemented on the `phase1/secure-cloud-foundation` branch, but **it is not active until a separate HQ Supabase project is approved, provisioned and verified**. When both `VITE_HQ_SUPABASE_URL` and `VITE_HQ_SUPABASE_PUBLISHABLE_KEY` are absent, the original fictional demo remains the only mode.

The proposed secure cloud setup enforces owner-only email/password sign-in, TOTP MFA, administrator-approved membership, row-level access permissions, an empty first-time cloud workspace (never imported from sample data), and revision-checked cross-device saves.

**Read [Phase 1 setup and validation](docs/PHASE1_SECURE_FOUNDATION.md) before enabling cloud mode.** The SQL in `supabase/hq_phase1_schema.sql` belongs in a new dedicated Ryzova HQ database, not E-Pen.

## Security blockers before hq.ryzova.com

1. Implement real authentication with invitation-only accounts and MFA. No fake login gate.
2. Verify authorization on the server for every record; isolate company records using database permissions / RLS.
3. Replace `localStorage` persistence with authenticated database writes, safe validation and migrations.
4. Add audited backup/restore, secure session management, rate limiting, monitoring and admin activity logging.
5. Add production finance transaction reconciliation, historical FX provenance, deletion policies and permissions.
6. Test mobile and desktop keyboard flows, charts, financial reports, build/tests and end-to-end CRUD.
7. Protect every deployment and preview URL until access controls exist. Do not assume `noindex` is access control.

## Working with Lovable

Existing Lovable project: [Open editor](https://lovable.dev/projects/b9789950-7667-4c71-b318-01e99f9b7a2b). GitHub is the source of truth. Continue polishing the interface there after merging validated changes.

**Ryzova HQ — From building products to building a company.**
