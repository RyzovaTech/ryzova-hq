# HQ5 — Ryzova Core integration candidate

Status: **not connected to production**. Ryzova Core metadata was previously reachable, but the database schema inspection returned a connection timeout. No migration has been applied and no real data or account has been provisioned.

## Architecture

- `supabase/hq5/001_workspace_candidate.sql` creates a dedicated `hq` schema, an empty two-slot UUID membership table and a revisioned single-company workspace. It fails on a namespace collision rather than taking over existing objects.
- The existing complete HQ domain is stored in one JSONB aggregate for this first backend candidate. The aggregate preserves modules and atomic Daily Sheet saves without translating demo IDs. This is intentionally **not** a normalized financial ledger.
- Direct client access is blocked by empty membership and RLS; members can only see their own membership at MFA assurance level 2. No anon or service-role grants, no global API/auth changes, no public registration flow. Membership cannot be edited by app accounts.
- The REST adapter uses an injected authenticated access token and publishable key, explicit schema, no silent demo fallback, explicit initialization and compare-and-swap revisions. The existing app is still a local-only demo; the adapter is not wired to UI.
- Logo data remains bounded inside the workspace for now. A private Storage bucket and restrictive policy qualification are deferred until existing shared storage policies can be inspected.
- The workspace payload includes UI settings and a client-maintained activity feed; it is not a tamper-proof audit log. Full server-side schema/financial validation, immutable audit history and session/revocation enforcement are activation gates.

## Live preflight and activation gates

1. Restore database connectivity; inspect schema names, grants, shared storage policies, existing migrations, backups, API exposure and RLS. Do not modify unrelated products or shared authentication settings.
2. Test candidate on disposable Postgres/Supabase; inspect SQL and run negative tests. Use the project migration tooling after inspection, not a blind SQL editor paste. Do not apply against an unknown schema.
3. Confirm the two approved existing Auth user UUIDs with the founder; do not infer them or invite arbitrary accounts. Do not enable public signup for HQ or disable signup globally for other products.
4. HQ6 implements login/MFA, access tests, revocation, safe server validation, private storage and audit. Connect the UI only after authentication and access checks; real mode must never render or persist demo records.
5. HQ7 implements USD-first ledger migration; start production with empty records, never copy fictional seed balances/users or transactions. Any explicit migration must preserve original rates and reconcile sums.
6. Verify cross-account conflict handling, backup/restore, reports and browser UX. No deployment or real data entry before HQ9 approval.

## Existing local behavior

No change to the current browser demo. The backend adapter is separately unit-tested with mocked HTTP, not a claim of live persistence. SQL under this directory is a reviewed migration candidate, not an automatically applied migration.
