# Ryzova HQ — Phase 5 · Founder Desk, Local Automation & Integration Readiness

**Branch:** `feature/phase2-financial-control` | **Pull request:** SAME Draft PR #3 used in Phases 2–4.

**Merge policy:** The founder requested all agreed phases to be completed on one integration line and **merged to `main` only once**, after Phase 1 security integration, full validation and explicit final approval. DO NOT merge PR #3 yet.

> **Data warning:** All seeded financial figures, customers, statuses, users and tasks are fictional examples. The branch is **not production-ready** and currently uses insecure localStorage with no owner-only backend or reliable cross-device synchronization. Never store real client contacts, company finances, banking data, API keys or OAuth secrets in this prototype.

## Phase 5 features implemented

| Area | Founder-facing behavior |
| --- | --- |
| Founder Desk | Single Operations destination with Today, Tasks & reminders, Goals & notes, Weekly reviews, Automation rules, Integrations tabs |
| Daily briefing | Open, blocked and overdue tasks, due reminders, urgent operational signals, seven-day tasks and upcoming milestones |
| Reminders | Add/edit/delete, due date, priority, mark complete, one-day snooze, product/Studio link, save note |
| Unified tasks | Add/edit/delete, task kind, priority, date, status, product/project association, complete/reopen; reuses `state.tasks` already linked to Product/Studio workstreams |
| Goals | Create/edit/delete weekly/monthly goals with manually adjusted 0–100% progress |
| Founder notes | Create/edit/delete, pin/unpin notes; internal demo only |
| Quick links | Validated HTTPS shortcuts; rejects query strings and URLs with userinfo to discourage accidental credentials |
| Weekly operating reviews | One Monday-based review per selected week, record wins/risks/next priorities and frozen week-specific revenue/expenses/profit + tasks due snapshot, edit/delete/export |
| In-app rules | Enable/disable task deadlines, milestone deadlines, overdue invoices, category budget threshold, weekly review missing; configure advance windows/threshold |
| Rule alerts | Evaluate records **synchronously on HQ open/render only**; show prioritised suggestions with source keys, optional user-action conversion to reminder; do not auto-post transactions or tasks |
| Rule deduplication | A signal converted into a reminder carries `sourceKey`; repeated clicks do not create another tracked reminder |
| Integration readiness | GitHub and Vercel show **Not connected**. Founder can store/edit/remove manually reviewed HTTPS repository/deployment references, link them to a product, and note human-verified health |
| Exports | Local operations task/reminder CSV and week-review CSV with explicit fictional-demo provenance |
| Overview | Founder daily briefing card with open tasks, late tasks, reminders and urgent rule count; sidebar says Founder Desk and bell badge includes due local reminders |
| Historical browser data | Additive hydration fills new collections on existing version-3 localStorage states without discarding prior edits, with rules defaulted and references empty |

## Source files

- `src/lib/hq/types.ts` — `HQReminder`, `HQAutomationRule`, `HQOperatingReview`, `HQIntegrationReference` and HQState arrays.
- `src/lib/hq/founder-ops.ts` — calendar validation, ISO week start, deterministic rule signals, daily summary, due reminder selector, weekly frozen review and CSV rows.
- `src/components/hq/founder-workspace.tsx` — Founder Desk UI, local CRUD, in-app automation settings, client-side manual URLs and exports.
- `src/lib/hq/seed.ts` — fictional reminders and in-app rules, no fake live provider connections.
- `src/lib/hq/store.ts` — additive browser migration and activity labels.
- `src/components/hq/other.tsx` — route `operations` to the Founder Desk.
- `src/components/hq/app.tsx` — sidebar label and due-reminder bell link.
- `src/components/hq/overview.tsx` — today briefing card.
- `src/lib/hq/founder-ops.test.ts`, `src/components/hq/phase5.test.tsx` — domain and UI smoke tests.

## Rule behaviour — important limitations

1. Rules **only evaluate while HQ is open and rendering**. This is not a background worker, a scheduled job, a recurring webhook, a push delivery service, a notification guarantee, or a 24/7 monitor.
2. `operationSignals(state, today)` is pure and deterministic. It does not mutate the ledger, re-post payments, send emails or open external connections. No duplicate reminder is created without direct founder action.
3. Tasks due in the configured lead window and overdue tasks are surfaced. Completed tasks never trigger.
4. Milestones are shown if due/overdue or explicitly flagged at risk. Completed milestones do not trigger.
5. An overdue-invoice signal requires a **recorded** `income` transaction with `status=overdue`; pending/cancelled transactions do not trigger.
6. Budget alerts are calculated from recorded ledger expenses in the current month. Threshold is 1–100%; this is not a bank event.
7. The weekly review signal is a reminder of missing review data for the current Monday-based ISO week. Once a snapshot exists, it disappears.
8. A reminder's due date and snooze are display rules **only inside HQ**. Completing a reminder does not mark the underlying finance invoice, milestone or task as done.
9. The week-review revenue/expenses/profit are a **snapshot of the linked demo financial ledger**, not audited records or automatic financial filings. Task completion is a snapshot of *current task statuses* of due-in-week tasks, **not historical completion timestamps**.
10. `todayISO()` currently follows the legacy HQ UTC-based calendar helper; founder-local timezone preferences and remote scheduling must be resolved during Phase 6 before making reminder delivery guarantees.

## GitHub and Vercel — strictly manual for now

The founder's goal is remote visibility into repositories, issues, deployments and incidents. **This phase does not claim those remote integrations are connected**. A URL in the manual reference list is not verification that any deployment is live or healthy.

These must be implemented **server side after Phase 1**:
- GitHub App / OAuth with minimal read scopes to selected repositories; installation permission verification and safe callback handling.
- Vercel team-scoped OAuth/API credentials, protection-aware deployment inspection and scoped project allowlist.
- Encrypted token storage on server only. Never `VITE_*` tokens, browser `localStorage`, client props or rendered HTML.
- Explicit owner session authentication, MFA/AAL2, backend RLS and per-tenant authorization on every request.
- Signed/verified provider webhooks, idempotency keys, replay protection, rate limits, backoff, logging without raw secrets.
- Auditable source timestamps (`fetchedAt`), stale-data indicators, permission errors and disconnected states.
- Server-side scheduled checks / queue and explicit user notification consent, notification delivery audits, retries and opt-out.
- Map provider deployment/repo entities to existing Ryzova Product IDs; display verified provider status separately from manual founder labels.
- Private data must never be exposed through an unauthenticated public API or a demo Vercel build.

## Manual acceptance checklist (after Phase 1 + later integration)

1. Load a version-3 browser demo state without Phase 5 collections. Ensure tasks, projects, notes, activity and transaction IDs are preserved. New rules are present, references default empty.
2. On Overview, confirm open/late task counts and due-reminder badge match Founder Desk.
3. Create a task linked to E-Pen. It appears in Product roadmap and Founder Desk; status edits sync because they share `state.tasks`.
4. Add a manual reminder, set its due date, mark complete and snooze another. Complete ones disappear from due list and snoozed ones do not appear until their new date.
5. Disable task_due and milestone_due rules: their signals disappear without deleting tasks or milestones. Set lead days to 0 and 7 to compare.
6. Change budget warning 85% to 100%; alerts only trigger when the recorded threshold is crossed.
7. Mark an invoice pending/paid/overdue: alert only appears for overdue, and can be promoted to a reminder once. It must not create another transaction.
8. Record a Monday-based weekly review with wins, challenges and next focus; verify reporting amounts. Save same week again: update, do not duplicate. Export CSV.
9. Add/edit weekly/monthly goals, pin/unpin a note, add/edit a secure HTTPS quick link; try a malicious/credential-bearing link and ensure it is rejected.
10. Try GitHub and Vercel reference URLs: accept `https://github.com/org/repo` and `https://sample.vercel.app`; reject `http://`, lookalike domains, credentials and query-string tokens.
11. Mark a manual provider reference reviewed; the top-level provider card must still say **Not connected**.
12. Test responsive widths, keyboard navigation, long notes, empty states, and local-only persistence warning.
13. Run `npx tsc --noEmit`, `npm test`, `npm run build` and manual browser smoke tests. Add real provider integration tests **only after** secure Phase 1 infrastructure is present.
14. Combine Phase 1 PR #2 + Phases 2–5 Draft PR #3 in the final integration branch; verify MFA/RLS/cross-device, audit logs, backups and secret handling before using real records.
15. **Single final merge into `main` only after all phases and final founder approval.**

## Verification status

- Phase 5 **source implementation and tests: committed to Draft PR #3**.
- Real GitHub/Vercel API monitoring, scheduled jobs, outbound reminders: **not implemented (blocked on secure foundation)**.
- TypeScript, Vitest, build, accessibility and E2E run: **not verified**, GitHub Actions has been failing before job steps run.
- Preview deployment: **not verified**; prior Vercel deployment creation returned HTTP 402 daily free deployment limit.
- Production authentication, MFA, private database, RLS and reliable cross-device storage: **unmerged/unverified Phase 1 PR #2**.
