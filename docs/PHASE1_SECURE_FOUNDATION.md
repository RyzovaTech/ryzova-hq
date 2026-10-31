# Ryzova HQ — Phase 1: secure foundation

## Status
**Implemented in code, pending dedicated Supabase project provisioning and testing.**
No actual financial or owner information has been imported. The existing public/protected Vercel demo remains browser-only when environment variables are absent.

## Design and threat boundary
- **Demo mode:** when both HQ Supabase environment variables are absent, keep the existing clearly labeled fictional dataset in browser localStorage. Never put real company information here.
- **Cloud mode:** when HQ environment variables are present, show login first and never load demo data. If the configuration is incomplete, fail closed with an error screen.
- **Authentication:** email + password on Supabase Auth (public signup MUST be disabled in Supabase Auth settings); mandatory TOTP authenticator second factor.
- **Authorization:** RLS on all HQ tables. Only the explicitly approved `hq_members` owner with `aal2` may access `hq_documents`. A logged-in outsider, including one who enrolled MFA, is rejected. The owner membership is bootstrap-inserted by a privileged administrator, never via the browser.
- **Persistence:** each approved owner gets an initially empty HQ state stored as a single JSONB document; existing demo localStorage is **never** uploaded. No service role/secret database keys in client code.
- **Sync:** client sends edits with an expected revision; the database increments revision using a trigger. A concurrent-device conflict blocks overwriting. Refresh on visibility and every 30 seconds while idle. Unsaved changes remain only in memory if the network is interrupted. Do not edit the same workspace in two browser tabs concurrently.
- **MFA:** enrollment and challenge/verify through Supabase Auth. RLS denies data access if JWT assurance level is not `aal2`.
- **Not covered yet:** database backups/restore proof, production end-to-end testing, formal accounting reconciliation, multi-owner permission grants, secure file attachments, full server-side audit log, per-transaction normalized SQL tables, and rate limiting/monitoring. These remain follow-up work.

## New dedicated Supabase project (REQUIRED)

Do NOT apply HQ schema to E-Pen or any unrelated Supabase application.

1. Create a dedicated Supabase project for **Ryzova HQ** in the correct organization and region; confirm pricing before creating.
2. In Supabase **Authentication → Providers → Email**, disable open public sign-ups. Configure allowed redirect / site URLs for your actual protected HQ domain.
3. Manually create/invite your founder email in **Authentication → Users**. Set a strong password and confirm the address. Do not put passwords, MFA secrets or invitation links in GitHub issues/ChatGPT.
4. Apply `supabase/hq_phase1_schema.sql` to the dedicated HQ project using its SQL editor, after reviewing the statements.
5. Bootstrap only the **exact** intended owner by copying the UID from Authentication → Users and executing, in the privileged SQL editor (replace with your UID):
   ```sql
   insert into public.hq_members (user_id,role,active)
   values ('<OWNER_AUTH_USER_UUID>', 'owner', true)
   on conflict (user_id) do update set active = true, role = 'owner';
   ```
   Never use your email as proof of ownership without confirming the UID; only an admin can write this table.
6. In the HQ Vercel project (not E-Pen), add build-time variables:
   ```
   VITE_HQ_SUPABASE_URL=https://<HQ_PROJECT_REF>.supabase.co
   VITE_HQ_SUPABASE_PUBLISHABLE_KEY=sb_publishable_...
   ```
   The publishable key is designed to be public; its security comes from the owner+MFA RLS policies. NEVER use `service_role`, `sb_secret_` or database passwords in client variables.
7. Build a **protected preview deployment** first. Test login, new TOTP enrollment, email/password sign-out, sign-in with TOTP, cloud sync from two devices, and access denied for another Supabase user. Check database RLS/advisor warnings.
8. Only when all checks pass, consider protecting `hq.ryzova.com` with the real authentication layer and an appropriately restricted Vercel deployment. Do not disable Vercel protection merely to make testing easier.

## Acceptance tests (must pass before real finances)

- No config => only DEMO mode.
- Incomplete config => fail-closed configuration error, no sample app.
- Unauthenticated browser => login only, no HQ dashboard or cloud data.
- Any signed-in user with AAL1 => MFA setup/challenge; no data read.
- Unapproved AAL2 user => denied. Membership INSERT/UPDATE via publishable key is forbidden.
- Approved AAL2 owner => empty cloud workspace on first login; initial demo amounts are absent.
- Save a transaction => reload from second device sees it; refreshing doesn't duplicate.
- Concurrent edits from two tabs => stale revision yields a visible conflict, does not overwrite.
- Simulated offline save => error visible; no misleading green 'synced' status.
- Sign out => in-memory cloud state discarded and dashboard hidden.
- Cross-account SELECT/UPDATE/INSERT/DELETE => denied under RLS.
- Cloud mode never writes real financial data into the demo `localStorage` key.

## Source
- `src/components/hq/auth-gate.tsx`: login and MFA UI, owner gate and cloud sync.
- `src/lib/hq/cloud.ts`: backend adapter with access checks and document revisions.
- `src/lib/hq/store.ts`: shared HQ state with separate cloud/demo persistence modes.
- `supabase/hq_phase1_schema.sql`: SQL policies and revision trigger.

## Follow-up recommended
Move the monolithic JSONB store into normalized tables for products, finance, and user snapshots (Phase 2), adding audited transaction history and database-enforced financial validations. The current document store is a Phase 1 owner-only synchronization foundation, not a fully production-ready accounting database.
