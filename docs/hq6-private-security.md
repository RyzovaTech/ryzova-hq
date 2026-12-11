# HQ6 — private HQ security candidate

No live migration, login or account enrollment has occurred. Ryzova Core database inspection still times out. HQ5 and HQ6 SQL are staged only; the existing app remains a fictional local demo.

- Two membership slots from HQ5; HQ6 checks signed JWT identity, AAL2, membership and current auth.sessions row including expiry. The authorization helper is in an unexposed schema with pinned search_path and no user input.
- Server trigger validates aggregate structure, unique IDs, transaction types/statuses, dates, money, frozen FX and ledger links. This is not full validation of every non-ledger domain property or a normalized accounting system.
- Database-generated revision audit is append-only for app roles; it is revision metadata, not detailed immutable transaction history, and privileged DB operators can modify it.
- Private hq-assets candidate includes restrictive policies to defeat broad existing object policies for anon/authenticated. Inspect actual Storage policies, API behavior and bucket names before applying. Assets are not yet connected to the app; avoid long-lived signed URLs.
- HQAuth is a standalone memory-only password/TOTP challenge coordinator for already-enrolled accounts. It releases tokens only after database membership checks; it has no signup, no MFA enrollment UI, no persisted refresh token. It is not mounted in the current demo UI. Use approved enrollment outside the app before activation; qualify actual Auth API responses.
- Disposable PostgreSQL fixture stubs Auth and Storage, tests both HQ5 and HQ6, and cannot establish real Supabase Auth/Storage behavior. Mocked HTTP tests are not live authentication.

## Activation gates
1. Restore live database access; inspect existing namespaces, privileges, session schema, storage policies and migrations. Review/apply candidates to a disposable Supabase first; verify actual authenticated, anonymous, unapproved and revoked sessions.
2. Founder explicitly confirms exactly two existing Auth UUIDs. No guessing, inviting or editing other product accounts. Provision only approved members after backend/security review.
3. Complete UI login gate and secure repository wiring; prevent any demo data from entering private workspace and never fall back to localStorage when real mode fails. Full domain validation, reconciliation, recovery/backup and UI/accessibility checks remain.
4. Keep schema hq_guard out of exposed schemas. Do not change global signup, Auth, Storage or grants affecting unrelated apps. Inspect advisor findings. No production data or release until qualification and founder approval.

Official references: https://supabase.com/docs/guides/auth/auth-mfa and https://supabase.com/docs/guides/auth/auth-mfa/totp.
