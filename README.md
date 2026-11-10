# Ryzova HQ — Founder Console

**Purpose:** Private internal operating dashboard for Ryzova: finances, products, studio work, user metrics, valuations, tasks and reports.

**Current status:** **Frontend demonstration only — NOT production-secure.** All included company revenue, clients, accounts, user counts, product statuses and business values are fictional sample records. The demo data is saved in the current browser using `localStorage`. **Never enter actual company financial, customer or confidential information in this version.** A private GitHub repository or `noindex` meta tag does *not* secure a deployed website.

## HQ shared Supabase backend — provisioned but not launched (2026-11-10)

The founder explicitly approved using the existing Modisquad Supabase project **shared with DevCanvas**, rather than creating a new HQ project (Supabase free-tier project limit). The separate owner-only HQ tables, forced RLS, MFA/AAL2 policies, document revision-history and size limits have been applied and verified by read-only SQL audits. 33 legacy ModiSquad tables and related RPC/policy/cron objects were retired; `shops`, `profiles`, `categories`, and `seller_channels` and the entire DevCanvas data/RPC integration were preserved. This shared project does **not** isolate Auth users or project-wide settings from DevCanvas.

**Not production-ready:** No HQ owner has been approved or enrolled in TOTP; no live two-user RLS tests, Vercel integration or restore drill have passed. Three empty legacy ModiSquad Storage buckets remain for removal through Storage API/dashboard. Do not put real finances or customer records into HQ or globally disable sign-up/rotate shared Auth keys. See [shared backend migration and exact verification](docs/PHASE6_SHARED_MODISQUAD_HQ_MIGRATION.md). Draft PR #3 remains unmerged pending a final security/production release gate.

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


## Phase audit — 31 October 2026

### Phase 1: Secure Foundation — NOT COMPLETE
Code inspection confirms that the current founder console uses `src/lib/hq/store.ts` and browser `localStorage`, without a production authentication flow, MFA, authenticated database client or tested RLS policies. A Supabase project existing in an account is **not** evidence that HQ is using that project. Do not use real financial data or claim private cloud persistence.

### Phase 2: Finance control — demo implementation delivered (verification pending)
The `feature/phase2-financial-control` branch adds:
- Account balance cards, manual creation, controlled editing, unused-account deletion and as-of cash reconciliation.
- Monthly spending budgets by expense category, with add/edit/delete and selected-month usage.
- Recurring income/expense rules with add/edit/deactivate/delete, optional product/Studio links and monthly normalized estimates.
- Validated CSV preview/import with dated FX, entity/link mapping, notes and tags, quote-error handling, reference deduplication, size limits, formula-safe export and transfer validation.
- Income/expense category management and manually entered dated USD/LKR FX rates plus a demo currency converter.
- Twelve-month revenue/expense/profit and cash-flow charts, month-over-month and equal-period year-on-year comparisons, and downloadable reports.
- Regression tests and UI smoke tests for the new Finance modules.
- Implementation and manual acceptance gate in [Phase 2 developer guide](docs/PHASE2_FINANCE.md).

**Verification:** Code is committed but automated typecheck, tests and preview have not passed; Vercel quota and GitHub pre-job failures blocked verification. PR #3 stays open and unmerged until all phases are combined and user authorizes the final merge.

**Financial limitations:** A recurring rule is a forecast, *not* an automatically posted invoice or payment. Account opening balances are in reporting currency minor units. Revenue uses the existing simple accrual-like rules and is not a certified accounting system. Imported records are demo only and still stored in the browser. Automatic bank feeds, double-entry bookkeeping, receivable reconciliation and audited income statements remain unimplemented.

### Outstanding delivery gates
1. Secure owner-only authentication, MFA, RLS, trusted backing database, migration path, verified backups and cross-device synchronization.
2. End-to-end test validation and review of financial formulas, date handling and rate provenance.
3. Reconcile invoices/expenses and chart totals to a credible financial source before using HQ to make legal/accounting decisions.
4. Keep `ryzova-hq.vercel.app` protected for demo use; do not publish sensitive information.


### Phase 3 — Products & Studio (feature code committed, verification pending)

**Source of truth:** [Phase 3 developer documentation](docs/PHASE3_PRODUCTS_STUDIO.md).

- Product cards + status board, product create/edit, statuses, archive/restore, categories, versions, progress, external links and local activity history.
- Product-linked development tasks, roadmap milestones, per-product transaction ledger and financial metrics derived once from the shared HQ ledger.
- Studio client directory (create/edit/delete unused clients) with contact details, optional website and linked projects.
- Studio project CRUD, development/delivery pipeline, contract/maintenance forecasts, outstanding invoices, paid cash, costs, margins and project progress.
- Studio-linked tasks and milestones, per-client finances, project income/expense/refund records with frozen historical FX and CSV export.
- Backward-compatible browser demo migration for previously saved Studio projects with string client names.
- Pure selectors and UI smoke tests protect client links, contract-vs-revenue semantics, no double counting, non-destructive archiving, and safe deletion.
- The project status and product lifecycle are manually maintained by the founder; no remote GitHub/Vercel or payment-provider integrations are connected in Phase 3.

**Single-merge instruction:** Phase 3 changes are on the SAME Draft PR #3 as Phase 2. Do not merge it with `main` yet. Phase 1 secure foundation PR #2 still needs to be integrated and verified, and later phases will be assembled into a combined integration branch. Only perform the final single merge after all agreed work, typecheck/tests/build/security acceptance, and explicit founder approval.

**Verification:** New code and tests are committed, but automated `tsc`, Vitest, build and functional preview are **not yet verified** because current GitHub Actions jobs fail before executing steps and Vercel deployment requests hit daily quota. These are release blockers, not passed checks. The current public-facing `ryzova-hq.vercel.app` preview does **not** include Phase 2/3 unmerged changes.


### Phase 4 — Advanced Business Intelligence (implemented in Draft PR #3; verification pending)

**Detailed guide:** [Phase 4 BI implementation, formulas and manual acceptance](docs/PHASE4_INTELLIGENCE.md)

- Analytics summary: business-unit revenue, expenses, net contribution and net margin derived from one financial ledger.
- Recurring revenue forecasts: MRR, ARR = forecast MRR × 12, recurring costs and net monthly planning projection. These estimates are **not** actual booked or paid income.
- **Chart Studio:** create/edit/delete saved graphs; line, bar, area and donut types, source/metric, dimensions (time/product/category/business unit), date grouping, filters, currency, CSV and Overview pinning.
- Financial/usage custom charts: transaction metrics, manual user metrics, valuations and point-in-time recurring commitments; chart compatibility checks prevent unsupported combinations.
- Users & Growth: product MAU/DAU/WAU, paying/registered users, registrations, previous **recorded month** growth, manual optional retention and churn with no inferred missing values, historical snapshots and CSV.
- Valuation editor: manual estimate or formula scenario with transparent assumptions, annual revenue/multiple/margin/growth/risk discount, optional product valuation and confidence/source/date.
- Founder report: explainable source-labelled alerts, product financial matrix, recurring forecasts, selected-month comparisons, 12-month review and CSV.
- Overview displays up to 8 manually pinned custom charts.
- Domain regression tests: `src/lib/hq/intelligence.test.ts`, UI smoke tests: `src/components/hq/phase4.test.tsx`.

**Company valuation is never computed as the sum of product estimates.** Summed product user metrics may count a person repeatedly, since cross-product identifiers do not exist. Retention/churn requires independent measurement; missing values are **Not recorded** rather than zero. Product profit only includes linked costs, not arbitrarily allocated company overhead.

**Release gates:** Phase 1 authentication, MFA, production database and RLS remain a separate unverified PR #2. Automated TypeScript/tests/build and manual UI acceptance remain **unverified** because GitHub Actions jobs have not run and Vercel deployment requests return HTTP 402 quota limits. The Phase 2/3/4 branch is browser-local with fictional demo data. Never enter real finances/contacts. No Phase 2/3/4 changes are merged or deployed on the live `main` site; perform the **single final merge** only on explicit founder approval once all phases and security checks have passed.


### Phase 5 — Founder Desk, In-App Automation & Integration Readiness (source delivered; validation pending)

**Developer documentation:** [Phase 5 founder workspace, limitations and QA checklist](docs/PHASE5_FOUNDER_WORKSPACE.md).

- Replaces minimal Operations cards with the comprehensive **Founder Desk** under the existing `#operations` route: Today, Tasks & reminders, Goals & notes, Weekly reviews, Automation rules, Integrations.
- Daily briefing uses the **same** `state.tasks` as Product and Studio workstreams. Shows open/blocked/late tasks, due reminders and rule-based attention signals on Founder Desk and Overview.
- Manual reminder CRUD, due dates, priorities, complete/snooze, product/project associations; user can promote a rule signal into **one** reminder by source key.
- Founder goals and pinned notes CRUD, validated HTTPS quick links, weekly Monday-based operating review capture and CSV export (snapshot figures from existing demo ledger).
- In-app rule switches for approaching tasks, milestone deadlines, overdue invoices, monthly budget thresholds and missing weekly reviews. **Rules are evaluated only while HQ is open**, never run in the background; no emails, SMS or push delivery.
- GitHub/Vercel cards intentionally show **Not connected**, with safe manually reviewed URL/reference management (no API secrets, no false live statuses). Real provider integrations require the unmerged Phase 1 secure backend, server-side OAuth, scoped authorization, encrypted credentials, webhook verification and rate-limited scheduled checks.
- Additive migration for old version-3 browser demo states, preserving previously edited products, tasks, Studio clients, finance and charts.
- Unit tests in `src/lib/hq/founder-ops.test.ts` and UI smoke coverage in `src/components/hq/phase5.test.tsx`.

**Do not use for real business records:** HQ is still browser-local fictional demo data; server-side private auth, MFA, cloud sync, RLS and backups are pending integration. Automated typecheck/tests/build and Vercel preview remain **unverified** due to GitHub Actions job-start failures and Vercel HTTP 402 daily deployment quota. Draft PR #3 remains unmerged. The user requested ONE final merge only when all phases are complete, combined and validated, with explicit founder approval.


### Phase 6 — Secure Cloud Integration and Production Hardening (source integrated; live verification blocked)

**Detailed release/security guide:** [Phase 6 owner MFA, database policies, recovery plan and final QA](docs/PHASE6_SECURITY_RELEASE.md).

- Phase 1 owner-only Supabase AuthGate (email/password + TOTP MFA), authorization and revision-checked cloud JSONB document adapter have been ported into **this same Draft PR #3**, retaining Finance, Products, Studio, BI and Founder Desk. The original PR #2 remains open/unmerged for historical review.
- Application production builds **fail closed** when the dedicated HQ Supabase publishable configuration is missing/invalid; unlike development mode, production does not expose the fictional demo as a fallback.
- Cloud workspace starts **empty**: no fictional transactions, clients, products, reminders, notes, valuations, metrics or integration references. Cloud edits never write the old demo `localStorage` key. RLS and owner/AAL2 checks are enforced in the SQL source and need independent deployment verification.
- Two-device optimistic revision conflict UI and scheduled idle refresh are included in source; no silent last-writer-wins overwrite.
- Dedicated Supabase schema files `supabase/hq_phase1_schema.sql` and `supabase/hq_phase6_hardening.sql` describe owner allowlist, AAL2 RLS, revision triggers and private append-only prior-version archive. **These SQL files have NOT been run on any live project.**
- Basic HTTP security headers/noindex in `vercel.json`, extended cloud isolation tests and SQL audit script included.
- `src/lib/hq/cloud-security.test.ts`, `src/lib/hq/cloud.test.ts`, `supabase/tests/hq_readonly_security_audit.sql`, and QA workflow provide planned test coverage; test execution is **not confirmed**.
- Real GitHub/Vercel API monitoring, external notification jobs, automated backup validation and secret-backed server integrations **are not activated**.
- Dependencies need a regenerated committed `bun.lock` and `--frozen-lockfile` restored in CI before final release. GitHub Actions is failing before running steps and Vercel has responded HTTP 402 daily deployment quota.
- The dedicated HQ Supabase project, admin owner UID allowlisting, MFA tests, RLS identity matrix, cloud sync/restore drill and protected deployment remain required before processing confidential data or performing the user's **one approved final merge** to `main`.

**Current label:** Phases 1–6 source integrated in Draft PR #3, **release readiness NO-GO pending deployment/security/build tests**.
