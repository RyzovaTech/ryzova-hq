# Ryzova HQ — Shared ModiSquad Supabase migration, 10 November 2026

## Authorization and target

The founder explicitly authorized repurposing the existing **ModiSquad** Supabase project to host Ryzova HQ while preserving the four public tables `shops`, `profiles`, `categories`, and `seller_channels`, and leaving **all DevCanvas data and integration code untouched**.

- Supabase connection: `Modisquad`; organization `ModiSquad` (`ypkphmnnlsucdemihzye`).
- Existing, reused project ID: `bykvgvsffhqwvbpljnbx`, displayed as `RyzovaTech's Project`; existing region **ap-southeast-2**. No new Supabase project was created or charged for.
- This is a **shared Supabase Auth and database instance**, *not* a dedicated HQ Supabase project. The founder explicitly chose this after the zero-cost new-project attempt failed due to the two-active-free-project cap.
- Do not touch the Primary/E-Pen connection or any other Supabase project. DevCanvas is hosted under `devcanvas` and `devcanvas_internal` schemas with public `devcanvas_cloud_*` RPC wrappers.

## Changes applied successfully (provider migration records)

1. `ryzova_hq_owner_only_foundation`: created `public.hq_members`, `public.hq_documents`, owner + MFA (`aal2`) RLS, forced RLS, access grants, revision trigger.
2. `ryzova_hq_private_history_and_size_limit`: created `hq_private.document_history` (no client RLS policies or grants, by design), append-only history trigger, 8 MiB payload limit.
3. `ryzova_hq_retire_modisquad_legacy_tables`: guarded migration removed 33 identified legacy ModiSquad `public` tables and two `private` API-secret/sync tables using **RESTRICT, never CASCADE**; removed all 13 ModiSquad storage object policies; unscheduled `modisquad-ebay-api-catalog-six-hour-sync`; removed old RLS policies and triggers which referenced deleted tables while restoring direct owner-only policies for retained `shops`.
4. `ryzova_hq_remove_legacy_modisquad_rpcs`: guarded **RESTRICT** removal of 61 old ModiSquad `public` and `private` helper/RPC functions. The 9 public DevCanvas RPC wrappers, two DevCanvas internal trigger functions, `hq_enforce_revision`, and 4 generic helpers needed by `auth.users` / retained tables remain unchanged.

These SQL migration records are already applied to the **single specified** Supabase project. **Do not blindly re-run migrations** against any other project, and never reset shared Auth or DevCanvas schemas. The preceding ModiSquad migration history also remains intact; deleting migration metadata can damage schema management.

## Exact preservation verification

| Object | Before | After |
| --- | ---: | ---: |
| `public.shops` | 1 row | 1 row |
| `public.profiles` | 3 rows | 3 rows |
| `public.categories` | 8 rows | 8 rows |
| `public.seller_channels` | 2 rows | 2 rows |
| `devcanvas.projects` | 0 rows | 0 rows |
| `devcanvas.project_revisions` | 0 rows | 0 rows |
| `devcanvas.entitlements` | 0 rows | 0 rows |
| `devcanvas.usage_events` | 0 rows | 0 rows |
| `public.hq_members` | New | 0 rows |
| `public.hq_documents` | New | 0 rows |
| `hq_private.document_history` | New | 0 rows |

Remaining regular tables are precisely 4 preserved public + 2 HQ public + 4 DevCanvas + 1 private HQ history. All are RLS-enabled. DevCanvas's 9 `public.devcanvas_cloud_*` functions and its 2 internal trigger functions remain; shared Auth and profile-creation trigger remain. The only old Modisquad cron job is absent.

**Old marketplace rows outside the preserved tables were deleted.** These deletions are not automatically reversible. No independently validated restore backup of the deleted legacy data was made. Do not claim a restoration guarantee.

## Security validation

- `supabase/tests/hq_readonly_security_audit.sql` executed successfully on the reused project. It checked RLS, forced RLS, restricted table grants, unexposed history schema, and both revision/history triggers.
- Supabase Security Advisor after cleanup: legacy anonymous and authenticated callable ModiSquad `SECURITY DEFINER` RPC warnings cleared.
- Remaining advisor finding: `hq_private.document_history` has RLS but no client policy — **intentional**, it is an administrator-only audit history table.
- Remaining advisor warning: leaked-password protection for shared Supabase Auth is not enabled. Changing this is project-global and must be coordinated with DevCanvas.
- **No live user impersonation or real MFA/RLS integration test has been run.** Source validation and catalog checks are not equivalent to a real signed-in owner session.

### Shared-Auth safety requirements

**Do not disable global sign-ups, reset/delete users, rotate instance-wide keys, change global email provider settings or modify Auth redirect URLs blindly.** DevCanvas also uses this project. Ryzova HQ must exclusively permit approved owner UUID(s) in `public.hq_members` and require a Supabase `aal2` session in **RLS**. A DevCanvas account, even if authenticated, must never gain HQ access without independently approved HQ membership and TOTP.

Keep the new `hq_members` empty until the founder's exact Auth user UUID is identified and explicitly reviewed. Never bootstrap an owner by guessing or matching an unverified email. Frontend preview secrets must be set in Vercel's protected environment settings, not committed in GitHub or exposed as a service-role key.

## Intentionally not deleted / remaining tasks

- **Three empty ModiSquad Storage buckets**: `modisquad-layout-media`, `modisquad-products`, `modisquad-shop-media`, each with **0 files**. Their 13 legacy policies have been removed, so they are effectively inaccessible through old client policies. Delete empty buckets through the **Supabase Storage API/dashboard**, not direct SQL writes to storage metadata, after validating there are still zero objects. This could not be completed with the currently available connector actions.
- The generic profile-creation trigger `modisquad_new_user_profile` on shared `auth.users` remains because the founder asked to preserve `profiles`; it is not a live marketplace service. Generic touch/guard helpers necessary for the four tables remain.
- Existing shared Auth users, historical migrations and Supabase-managed system schemas remain untouched.
- **Owner bootstrap pending:** identify the correct `auth.users.id`, approve it in `hq_members`, enroll TOTP and test AAL1 denial, AAL2 approval, and unauthorized user denial.
- **Ryzova HQ Vercel configuration pending:** use the shared project's **publishable key** (never secret/service_role), HTTPS URL, appropriate Auth redirect configuration and protected environment settings. Do not replace DevCanvas's environment or global settings.
- Backup strategy, real restore drill, cross-device conflict test, founder workflow E2E, rate limiting, monitoring and separate project isolation need verification before production.
- Production site should remain fail-closed; no real financial/client records until live Auth/RLS/backup testing passes.
- **Draft PR #3 remains unmerged**, and the founder wants one final merge only after all release gates and explicit approval.

## CI/release check at the end of this migration

- Current branch GitHub Actions run `42821300122` for `4091ac590` reported **failure before any job steps executed**; the GitHub job-steps API returned an empty list and the job-log request returned `404 BlobNotFound`. The November 1 successful CI run is historical, not proof that the current PR commit passed.
- This CI runner/blocking issue is **separate** from the four successful Supabase SQL migrations and two read-only database audits, which were executed directly against the authorized reused project.
- Do not merge PR #3 or use real HQ financial/client records until owner MFA/RLS, recovery/backup, preview deploy, current CI and browser E2E checks are verified.

## Re-audit command

Read-only guard script: `supabase/tests/hq_shared_project_readonly_audit.sql`. Run against this reused project only. Avoid changing the DevCanvas schema or public DevCanvas RPC wrapper signatures.

**Deployment caveat:** Shared Supabase project is a pragmatic free-tier compromise and has a greater blast radius than a dedicated private instance. Consider separating HQ later as soon as plan/capacity permits, with an independently verified migration and zero interruption to DevCanvas.
