# Ryzova HQ — Phase 4 · Advanced Business Intelligence

**Implementation branch:** `feature/phase2-financial-control` — SAME **Draft PR #3** as Phases 2 and 3. **Do not merge** into `main` until ALL agreed phases and secure integration tests are complete and the founder explicitly approves the final one-time merge.

**Scope:** BI built over the existing, entirely **fictional**, browser-local HQ dataset. This branch has **no verified owner-only cloud database, real payment integrations, verified business revenue, investor valuations or unique company-wide user identifiers**. It is a design + domain logic implementation, not an externally audited business report.

## Phase 4 delivered in source

| Capability | Implementation |
|---|---|
| Analytics KPIs | Selected-period recorded revenue, expenses, net contribution and margin, per-business-unit contribution |
| Current recurring forecast | Active rules normalized to MRR, ARR = current MRR × 12, recurring monthly expenses and forecast net |
| Custom chart builder | Add/edit/delete charts, title, metric, dimensions, display currency, date window, grouping, product/business-unit/category filters, chart type |
| Chart types | Line, area, bar, donut (negative slices show as bars), with labels and numbers; explicit missing-data handling |
| Saved charts | Save configurations into `HQState.charts`, pin/unpin on overview, export chart CSV; max 8 pinned visible in Overview |
| Money source | Central transactions ledger with historical reporting amount frozen at time of entry |
| User growth source | Monthly manually recorded DAU/WAU/MAU, paid/registered/new users, per-product scores and prior recorded MONTH comparison |
| Metric quality | Latest snapshot per product per month, avoiding same-month duplicates; missing periods as gaps, no zero-filled retention/churn |
| Retention/churn | Manually entered optional percentages with validation and editable/deleteable snapshot history; no cohort reconstruction from MAU |
| Valuation | Manual record and transparent formula scenario with annual revenue, multiple, margin, growth, risk discount, dated FX, confidence and assumptions |
| Estimate history | Company/product/Studio snapshots, manual notes, date, edit/delete, CSV export; company value not sum of estimated product values |
| Founder reports | Rule-based source-labelled attention signals, product performance/forecast table, 12-month MoM review and CSV export |
| Navigation | Analytics, Users & Growth, Valuations, Reports and Overview connected to the new modules |

## Technical files

- `src/lib/hq/intelligence.ts`: pure financial BI chart data, source validation, growth coverage, recurring forecasts and explainable signals.
- `src/components/hq/bi-chart.tsx`: Recharts renderer with no inferred missing points, captions, and tabular category values.
- `src/components/hq/chart-studio.tsx`: CRUD for saved chart configurations, dashboard pinning, filtered chart previews and export.
- `src/components/hq/insights-dashboard.tsx`: analytics metrics, MRR/ARR forecasts, business-unit comparison, founder review.
- `src/components/hq/growth-intelligence.tsx`: as-of monthly product scorecards, manual snapshot CRUD, retention/churn.
- `src/components/hq/valuation-studio.tsx`: manual/scenario snapshot editor, annotated estimate history, date and currency handling.
- `src/components/hq/other.tsx`: routes to new sections.
- `src/components/hq/overview.tsx`: pinned custom-chart display.
- `src/components/hq/products.tsx`: preserves manually entered retention/churn when updating an existing metric snapshot from Product detail.
- `src/lib/hq/types.ts`: expanded metrics and recurring chart-source unions.
- `src/lib/hq/intelligence.test.ts`: financial, FX, missing data, current MRR/ARR, historical metric dedup, valuation segregation tests.
- `src/components/hq/phase4.test.tsx`: UI smoke checks of chart builder, analytics, user growth, valuation and founder review.

## Critical calculation rules

1. **Reporting money** starts from historical `transaction.reportingAmountMinor`. Chart display conversion is presentation-only, using saved manual sample FX. This changes the display, not ledger amounts.
2. **Recorded revenue** = income − refunds from uncancelled transactions (including pending/overdue entries in simple management reporting). **Cash receipts** include only paid customer income/refunds.
3. **Transfers, founder contributions and withdrawals** are not revenue, and internal transfers are not expenses.
4. **MRR/ARR are a point-in-time recurring-rule forecast**, *not* signed contracts, actual invoices, bookings, paid subscriptions or bank cash. ARR = forecast MRR × 12, not historical revenue.
5. **User counts cannot be globally deduplicated** without privacy-safe user identifiers across products. HQ shows summed product users with an overlap warning. Daily/weekly/monthly relationship and nonnegative counts are validated.
6. A product's **latest monthly snapshot per reporting month** is used. Multiple snapshots for one product/month are not summed as independent populations. Unknown retention/churn remains `null`, not 0.
7. **Retention/churn are self-entered measurements**, not extrapolated from total user counts. User/cohort definitions must be supplied separately in any future production analytics ingestion.
8. **Valuations are subjective estimates**. Scenarios apply the existing documented heuristic: revenue × multiple × profit factor × growth factor × risk factor; illustrative ±30% range is not statistically calibrated. Product valuations must never be added to declare the company value.
9. **Product contribution** includes only linked product transactions. Company costs and Ryzova Studio do not get automatically allocated to products.
10. No cash, revenue, user or valuation metric is invented from missing records; chart data keeps explicit `null` gaps.

## Founder acceptance checklist (run after secure Phase 1 integration)

- Open Analytics: compare Revenue/Expenses/Net contribution by business unit to Finance ledger for the same global range. Ensure no double counting.
- Create a Revenue monthly bar chart, filter E-Pen, switch dates/currency, save it; pin to Overview. Reload after secure cloud sync is available; verify configuration persisted.
- Switch chart metric to DAU/MAU; reject incompatible category/business-unit combinations. Missing metric months must be gaps.
- Create a product revenue donut with negative slices; renderer must fall back to bar, never invent positive pie areas.
- Export saved chart CSV: validate data values, source/metric/units, period and fictional-data disclaimer.
- Add two user snapshots in the same month for one product; latest replaces earlier for charts. Compare monthly MAU with the *previous month*, not two dates within same month.
- Add optional retention 65% and churn 11%; inspect trend. If percentage is blank, display Not recorded. Reject impossible active-user relationships or percent outside 0–100.
- Record recurring income in USD. Verify current MRR/ARR with sample currency. Deactivate rule: forecast should disappear; ledger actual revenue must not change.
- Add manual company valuation with assumptions, confidence and date. Record a separate product valuation much larger than company valuation. Company estimate MUST remain the company snapshot.
- Preview scenario: edit multiple, margin, growth and risk; saved result matches the visible formula, with ±30% explicitly illustrative range.
- Export founder report for a chosen month. Verify monthly series, product profitability, unpaid receivables and source-labelled alerts; beware shared expenses.
- Test desktop and mobile layouts, keyboard accessibility, empty records, unverified data states, and large input bounds.
- Run TypeScript, Vitest, production build, manual workflows and security tests after combining Phase 1 PR #2 + Phases 2/3/4 branch.
- Confirm production owner-only MFA, database RLS, backups, cross-device persistence and privacy before enabling real records.

## State and merge gates

- Phases 2, 3 and 4 source changes are committed to SAME Draft PR #3.
- Phase 1 (owner-only secure cloud database and MFA) remains a **separate, unmerged and unverified PR #2**.
- **CI/tests/build not verified**; previous GitHub Actions jobs failed before starting, and previous Vercel preview attempts hit deployment quotas.
- The existing `ryzova-hq.vercel.app` preview is based on `main` and will not include unmerged Phase 2/3/4.
- The final consolidated branch must reconcile Phase 1 database schema/types/store with Phase 2/3/4 UI and selectors. Start clean with no fictional finance records in a real workspace.
- Perform the user-requested **single final merge only after all planned phases are integrated, all release/security checks pass and the founder explicitly approves it**.
