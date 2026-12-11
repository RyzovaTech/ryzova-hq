# HQ9 production qualification — release gates

**Status: NO-GO for live company data.** Source candidate only. On 2026-12-11 the Ryzova Core management API reported ACTIVE_HEALTHY, but the read-only database preflight failed with connection timeout. No production DDL, provisioning, deployment or real records were written. HQ8 exact-head CI passed (run 48793578299, head c92f82966e49b02a8d4e1d562f2b2887d426727f); HQ9 CI is separately required.

## Changes
- Explicit clean USD workspace initializer after authentication/MFA/membership, with no demo seed, sample FX or fake balances. Existing row cannot be overwritten by initialization; server confirmation required.
- Bounded auth/API requests. Missing API access never switches to demo.
- Private financial records are cancelled rather than deleted. SQL candidate enforces USD reporting and retention of every ledger ID, and captures changed transaction records before/after in a server-generated audit table. Application roles cannot modify history. Privileged DB operators still can. History begins at activation, not retrospectively.
- Disposable SQL fixtures cover HQ5–9. This is not a hosted Supabase end-to-end test.

## Required live sequence (operator must verify each gate)
1. Confirm correct Core project, backup/restore path, live SQL connectivity, schema collision absence, Auth session schema, existing grants/storage policies and API configuration. Do not change unrelated product permissions or global Auth settings.
2. Review and apply the four staged SQL candidates in order on a disposable Supabase first, then authorized production migration only after preflight and backup. Verify actual SQL and advisors; expose only hq, never hq_guard. Confirm migrations and schema changes with read-only queries.
3. Obtain exactly two explicitly approved existing Auth user UUIDs from founder; provision slots 1 and 2 through privileged operator workflow only. Do not paste credentials, OTPs, recovery keys or access tokens into chat, repo, logs or issue comments. Each user enrolls their authenticator independently.
4. Verify actual member and nonmember login, MFA1 denial, MFA2 success, revoked session, anonymous access, third-account rejection, and private asset isolation against real Storage API. Test existing product access unchanged.
5. Configure protected preview with VITE_HQ_MODE=private, VITE_HQ_SUPABASE_URL and VITE_HQ_SUPABASE_PUBLISHABLE_KEY. Use only publishable key, never service-role. Set deployment-level protection and noindex. No public production promotion.
6. Initialize only a blank test workspace. Add a test project and logo, record USD income 20 and expense 5, verify net 15 across all views, reload both accounts, correct/cancel, export CSV, verify history, simultaneous edits/conflict, timeout/failed writes, logout, mobile/desktop usability. Verify browser storage contains no private records.
7. Verify backup/restore on disposable environment, reconciliation, performance/size limits, audit retention, full non-ledger domain validation and security findings. Inline logos remain bounded in aggregate payload; Storage bucket upload UI not integrated. Existing read-only modules remain read-only. Explicit Save workspace outside Daily Sheet remains intentional.
8. Independent review and founder sign-off; only then approve production activation with clean zero-data workspace. No real company data until all critical gates pass.

## Evidence classification
- Repository CI: exact commit, logs, test reports.
- Hosted database and browser qualification: blocked until live connectivity, confirmed accounts, protected deployment and test evidence.
- No inferred or fabricated pass. A green fixture is not a live GO.
