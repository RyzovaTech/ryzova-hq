# Ryzova HQ — Phase 2: Finance Control

**Delivery:** code implemented on `feature/phase2-financial-control` / PR #3. **Do not merge until the user requests the final consolidated merge.** Phase 1 owner-only cloud security is still a separate unmerged PR #2.

**Security status:** fictional demo data ONLY. The UI still persists to browser `localStorage` and **does not have real owner authentication, MFA, server-side authorization, RLS, backups or a production database**. Do not enter business bank statements, invoices, real clients or confidential financial information.

## Phase 2 modules

| Capability | Source | Delivered behavior |
|---|---|---|
| Manual income / expense / refund / transfers / owner capital / withdrawals / adjustments | `src/components/hq/finance.tsx`, `store.ts` | Add/edit/delete with amount, status, account, date, business unit, product/project and historical FX |
| Paid / pending / overdue / cancelled | `finance.tsx`, `calc.ts` | Paid cash differs from recorded revenue; cancelled ignored |
| Accounts | `finance-controls.tsx`, `calc.ts` | Add/edit name/type/delete unused empty, opening balances in reporting LKR, dated account balances |
| Budgets | `finance-controls.tsx`, `calc.ts` | Set/edit/delete monthly category limits, display spending for selected month |
| Recurring rules | `finance-controls.tsx`, `calc.ts` | Add/edit/activate/deactivate/delete, frequency conversion for forecasts, optional product or Studio project link |
| Categories | `finance-admin.tsx` | Income/expense create/edit/delete with in-use reference protection |
| Historical exchange rates | `finance-admin.tsx`, `calc.ts` | Manually maintained dated USD/LKR history, date-aware lookup, sample currency converter |
| Import / export | `csv.ts`, `finance-controls.tsx` | CSV preview, quoted field parser, size limits, validation, safe spreadsheet export, entity mapping and FX roundtrip |
| Financial reports | `finance-review.tsx`, `finance-reports.ts` | 12-month revenue/expense/profit and cashflow charts, MoM comparison, equal-period YoY, downloadable CSV |
| Account reconciliation | `finance-reports.ts` | Account sum = company cash balance as-of date (internal ledger reconciliation, not bank reconciliation) |

## Calculation contract

- All recorded amounts are in **integer minor units** (cents).
- Ledger amounts are preserved in original currency plus **frozen historical FX at entry time**.
- The reporting currency is LKR in the shipped seed. Display conversion is presentation-only; it must not rewrite historical records.
- Incoming founder contributions and internal transfers **never** increase revenue or profit.
- Founder withdrawals and transfers are **not operating expenses**.
- Refunds reduce recognized revenue; `cancelled` transactions do not contribute to totals.
- Paid receipts/expenses affect cash, while pending/overdue recorded invoices may be counted in **simple accrual-like reporting** but not cash.
- Recurring rule MRR is a **forecast**, not actual billed or collected revenue.
- Transfers net to zero at the company level; individual account balances receive equal and opposite values in reporting currency.
- Refunds and adjustments carry explicit status/direction, and only paid cash movements affect balances.
- Budgets are limits by expense category for each calendar month; expenses counted are **recorded**, including unpaid commitments (not a measure of cash spent).
- This is internal management reporting, **not certified GAAP/SLFRS books, tax advice, a general ledger, or audited statements**.

## Demo acceptance checklist

Test on the branch preview once the deployment quota and CI runners are available:

1. Create a manual USD income entry with a verified historical rate, link to E-Pen, set it pending. Revenue increases, but cash stays unchanged.
2. Mark the entry paid. Cash receipts and its account increase without double-counting revenue.
3. Add a USD-to-LKR rate after the entry date. The saved historical reporting amount must remain unchanged.
4. Create an expense, refund, founder contribution, founder withdrawal, and an adjustment. Confirm revenue/profit/cash rules for each.
5. Transfer funds between two accounts. One decreases, the other increases, and company cash remains constant.
6. Enter a future-dated transaction. It must not appear in earlier as-of account balances.
7. Add category / edit category; deletion must fail when in use by budget, recurring or ledger.
8. Add/edit/delete monthly budget. Choose different month and verify category spending changes correctly.
9. Add/edit/deactivate a recurring income rule linked to a product. Confirm forecast MRR changes without creating a ledger transaction.
10. Create account, rename it, and refuse deletion while referenced or nonzero.
11. Export a ledger CSV; import into an isolated demo state; confirm date, status, account, product/project, rate, notes and tags survive.
12. Try invalid dates, unsupported currencies, unsafe transfers, duplicate reference numbers, formula cells and malformed CSV. Confirm safe rejection.
13. Select October 2026 in reports: current month vs Sep 2026 and Oct 2025; January–Oct 2026 compared with January–Oct 2025.
14. Validate reconciliation of accounts against company cash; verify CSV report has all 12 months.
15. Test all controls in mobile width and keyboard-only mode. Inspect focus states and assistive text.
16. Run `bunx tsc --noEmit`, `bun run test`, `bun run build`, plus a dedicated manual smoke test after combining with Phase 1.

## Single-merge integration plan

- Keep PR #3 **unmerged** while implementing upcoming HQ phases.
- Phase 1 PR #2 still needs secure database provisioning, owner allowlist, MFA, policy tests, cross-device tests and verified build. It is not a confirmed production deployment.
- Before the final merge, bring Phase 1 changes into a combined integration branch and resolve conflicts in `finance.tsx`, `csv.ts`, `store.ts`, `README.md` and other shared code.
- Do **not** move demo records into cloud data by default. A fresh secure workspace begins **empty**, never seeded with fake financial records.
- Test RLS as anon, authenticated nonowner, owner AAL1, owner AAL2, unauthorized AAL2 and cross-device race scenarios.
- Only after all agreed phases, build/test/security gates, and the user's final go-ahead merge into `main` **once**.
- Keep Vercel deployment authentication enforced. Review access policies before processing real transactions.

## Verification record (update when executed)

- Source code and regression tests: **implemented / committed**.
- TypeScript, Vitest, production build: **not verified** — GitHub Actions jobs have failed before executing steps.
- Vercel preview: **not verified** — daily deployment API quota returned HTTP 402.
- Financial manual acceptance, secure backend, cloud sync: **not verified / incomplete**.

Do not relabel a source commit as “tested” or “production ready” without tool evidence.
