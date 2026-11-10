# Ryzova HQ — Phase 3: Products & Studio Management

**Delivery target:** Ryzova HQ, private founder console.
**Code branch:** `feature/phase2-financial-control` (the SAME **Draft PR #3** used for Phase 2). Never merge this branch into `main` before all planned phases are integrated and validated and the founder explicitly approves the final merge.

> **Fictional demo data only.** All sample products/clients, contracts, payment figures, user counts and valuations are placeholders. Phase 1 secure cloud authentication (PR #2) is not merged or verified. Current branch uses browser `localStorage`, not secure synced storage. Do not enter live client or financial data here.

## Delivered product management

- Portfolio view: cards plus five-stage lifecycle board; search and filter by status/category.
- Product create/edit: name, category, description, version, owner, website, repository, release date, status, progress and notes.
- Category directory: add/rename/delete only when no product is assigned; duplicate-category guard.
- Status updates: Idea → Research → Concept → Prototype → Development → Testing → Private/Public Beta → Live/Maintenance, including Pause and Archive/Restore. Archive is non-destructive: linked metrics, transactions, tasks and milestones remain.
- Individual product details: selected-period revenue/expenses/net contribution, recurring revenue forecast, manually recorded users, latest valuation estimate and actual stored historical activity.
- Linked roadmap and tasks: create/edit/delete milestones and founder tasks, priority/status, due date, complete/reopen, with product associations.
- Links/assets: add/delete validated HTTPS links to project docs, demos or release notes. This is **link management only**, not file storage.
- Linked ledger: record/edit income, expenses and refunds with saved historical conversion rate, account, payment status, category, reference and notes. Changing pending→paid affects cash but not earned revenue. Records are stored *once* in the central Finance ledger.
- Monthly user snapshots: guard DAU ≤ WAU ≤ MAU ≤ total users, non-negative integer values, paid + free ≤ total, unique update per date.

## Delivered Ryzova Studio management

- Client directory: create/edit/delete unused clients, contact details, website and internal notes.
- Portfolio migration: preserve existing browser-only Studio projects by backfilling `clientId` from historical client names without wiping the original demo records.
- Client detail: link all projects to client, show income/expenses/net contribution calculated once from those projects' ledger entries.
- Project directory: create/edit project name, client, status, contract amount/currency, historical FX, maintenance commitment, dates, description, and percent progress. Contracts are **forecasts**, never automatically recognized as revenue.
- Pipeline board: leads & discussion → proposal → approval & build → review → delivered/maintenance → completed/cancelled. Status edits and list/search filters.
- Project detail: contract value, billed/recorded revenue, expenses, received cash, pending/overdue, unbilled estimate, progress, client/contact and important dates.
- Linked Studio ledger: add/edit income/expense/refund as actual recorded entries, mark invoices paid or overdue; no duplicate company/Studio/project ledger records.
- Project roadmap: linked milestones and task CRUD, due dates, risk/priority, status, complete/reopen.
- Safe delete: only unused discovery-stage projects may be deleted. Projects with financial history, recurring rules, tasks, milestones or contracted/delivered status are preserved. Client deletion requires no linked projects.
- Export Studio project financial summary to CSV.

## Single source of truth

- Every product and Studio transaction remains in `state.transactions` with exactly one ID and a frozen reporting amount.
- Portfolio selectors in `src/lib/hq/portfolio.ts` and finance calculations in `src/lib/hq/calc.ts` derive totals from linked record IDs rather than duplicating amounts.
- Linking a payment to a project or product assigns a `projectId` OR a `productId`, never both.
- Only `paid` records move account cash; recognized demo income follows `pnl` rules and may include pending invoices.
- Studio contract value and recurring maintenance promises are *not* realized/collected revenue.
- Product subscriptions represented by recurring rules are forecasts, not proof of sales.
- Status and account edits are recorded in the **local** demo activity feed; this is not tamper-evident production auditing.

## Developer file map

| Path | Responsibility |
|---|---|
| `src/components/hq/products.tsx` | Existing product portfolio/editor, details and metrics, integrated Phase 3 |
| `src/components/hq/product-ops.tsx` | Lifecycle board, categories, version/links, archive controls and detailed operations |
| `src/components/hq/studio.tsx` | Studio client CRM, project CRUD, pipeline, detail and finance reporting |
| `src/components/hq/other.tsx` | App navigation to the new Studio module |
| `src/components/hq/workstream.tsx` | Shared product/project tasks and milestone editor |
| `src/components/hq/linked-ledger.tsx` | Shared single-ledger linked payment/expense/refund recorder |
| `src/lib/hq/portfolio.ts` | Pure selectors, validation and reference guards |
| `src/lib/hq/types.ts` | StudioClient entity, optional StudioProject.clientId and HQState.clients |
| `src/lib/hq/seed.ts` | Fictional clients linked to sample Studio projects |
| `src/lib/hq/store.ts` | Demo client collection + backward-compatible old browser-state migration |
| `src/lib/hq/portfolio.test.ts` | Domain tests for reference integrity and no double-counting |
| `src/components/hq/phase3.test.tsx` | Products, pipeline, client and milestone/linked-finance UI smoke tests |

## Acceptance criteria — before final release

1. Add new product and category. Edit version, status, progress, website/repo and product links; search/filter; archive and restore. Previously recorded financial history must remain.
2. Link roadmap milestone and task to product; change priority/status, edit/delete; verify they appear in Operations and product details.
3. Add expense and pending income to product. Confirm period revenue/cost/profit matches central Finance and cash excludes pending payment. Change pending→paid; confirm cash updates only once.
4. Add product monthly user snapshot with valid counts; reject invalid DAU > MAU or negative/decimals.
5. Create Studio client, edit contact/name, link two new client projects; confirm both remain linked after rename. Reject duplicate client names.
6. Add project in different currencies, preserve FX on contract and transaction records. Validate amount and percent progress.
7. Update project through lead, proposal, development, review and maintenance using pipeline board. Confirm status and milestone state reflected in detail.
8. Log a client invoice as pending, mark paid, add expense/refund, verify outstanding/received/net contribution and company totals.
9. Make project roadmap and task, then attempt deletion. Must reject. Attempt deletion of delivered/contracted project. Must reject. Unused discovery lead can be deleted.
10. Export Studio summary CSV; verify contract forecasts are not automatically counted as revenue.
11. Load older demo `localStorage` without clients; ensure clients generated from existing sample projects, project IDs backfilled and existing transaction IDs preserved.
12. Verify keyboard navigation, mobile widths, UI forms and error messages.
13. Run `bunx tsc --noEmit`, `bun run test`, `bun run build` and manual end-to-end smoke tests on the **combined** Phase 1+2+3 integration branch, not only this unmerged feature branch.
14. Verify production owner/MFA/RLS, cloud persistence, isolation, backups and permissions separately; these are outside Phase 3 and **remain blocked** by Phase 1.

## Delivery / integration status

- Phase 3 feature source: committed to **Draft PR #3** on the same branch as Phase 2.
- Automated TypeScript/tests/build: **not independently verified** (GitHub Actions job reported failure before steps; Vercel preview deployment quota returned 402 on prior attempts).
- Private database, owner sign-in, RLS and real records: **not implemented/verified in this branch**; Phase 1 PR #2 remains unmerged.
- New Phase 3 changes are **not** deployed to `ryzova-hq.vercel.app`, and PR #3 must remain unmerged until the founder requests the final consolidated merge.
