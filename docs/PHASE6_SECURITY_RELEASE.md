# Ryzova HQ — Phase 6: Owner-only Cloud Integration, Security & Release Gates

> **Current database status (2026-11-10):** Founder-approved shared Supabase project `bykvgvsffhqwvbpljnbx` (ModiSquad organization) has Ryzova HQ owner/MFA-RLS tables, private revision-history trigger and an 8 MiB size limit **applied**. 33 ModiSquad legacy public tables, 2 legacy private tables, 61 marketplace RPC/helper functions, 13 storage RLS policies and one cron job removed under guarded RESTRICT migrations. Four requested public tables and the DevCanvas schema/RPCs were preserved and verified. Both HQ read-only SQL audits passed. **This is NOT a separate database, and live owner MFA/RLS tests, Vercel config, recovery checks and production authorization are still pending.** See [shared-project migration record](PHASE6_SHARED_MODISQUAD_HQ_MIGRATION.md).
>
> **Critical for shared Auth:** Never disable global sign-ups, delete shared Auth users, or rotate project-wide keys without DevCanvas impact review. HQ access must rely on explicit approved membership and verified AAL2.
>
> Historical context below records the 2026-10-31 pre-provisioning status; it is superseded by the 2026-11-10 database migration report.

> **Historical status (2026-10-31): source-code integration committed into existing Draft PR #3; production deployment is NOT complete or verified.** No merge to `main` and no database schema applied to a live project. Do not put sensitive Ryzova finances or real Studio client records into the public demo.
>
> Founder instruction: finish all planned HQ phases, validate, then conduct **one** final merge only when explicitly approved.

## Source implementation on PR #3

| Requirement | Source status | Verification |
|---|---|---|
| Combine Phase 1 AuthGate with Phases 2–5 | Implemented in shared branch | No E2E or cloud owner test yet |
| Email/password sign-in + mandatory TOTP | `src/components/hq/auth-gate.tsx` | Supabase owner login not provisioned |
| Authorize approved owner and AAL2 in RLS | `supabase/hq_phase1_schema.sql` | SQL not deployed or RLS impersonation-tested |
| No insecure default production dashboard | `src/lib/hq/cloud.ts` production fail-closed | Production build/browser test pending |
| Dedicated empty cloud state (no fictional data) | `createEmptyWorkspace()` with all Phase 5 arrays | `cloud.test.ts` committed, not run |
| Browser-demo/cloud storage isolation | Store mode transitions; `cloud-security.test.ts` | Unit tests authored, not run |
| Optimistic concurrency / multi-device conflict | `CloudWorkspace` + revision trigger | Two-device conflict E2E pending |
| Secure document revision recovery | `supabase/hq_phase6_hardening.sql` private archive and 8 MiB cap | SQL not applied, restore untested |
| Basic deployment headers/noindex | `vercel.json`, robots meta | Not checked on live preview |
| CI checks and deployment gates | `.github/workflows/hq-verify.yml` | GitHub Actions failing **before steps** |
| Founder Desk, Finance, Products/Studio, BI | Phase 2–5 code preserved on PR #3 | UI smoke/manual QA pending |
| GitHub/Vercel authenticated remote monitoring | **Not implemented** | Needs server secrets, verified owner backend, OAuth, project scoping |
| Automatic backups, restore drill, alert delivery | **Not implemented/verified** | Provisioning, plan capabilities and testing required |

## What the integrated architecture does

1. A **production build always requires the dedicated HQ Supabase URL/publishable key** and opens an error/login gate instead of exposing the fictional dashboard when env is missing. Local development with neither variable can still explore a clearly labeled demo.
2. Signed-in users cannot load a cloud document until TOTP grants **`aal2`** and a privileged administrator has approved their exact Supabase `auth.users.id` in `hq_members`. Browser UI checks complement, but do not replace, **database RLS**.
3. Cloud data is stored in `hq_documents` as versioned JSONB. UI edits from Finance/Studio/Products/BI/Founder Desk share this same document; no seed data or existing browser-local demo records are imported. State sync uses expected revision and fails on a stale revision.
4. Edits in cloud mode never write the demo `ryzova-hq-demo-state` localStorage key. A server refresh does not trigger a reupload; sign-out discards in-memory cloud state.
5. A separate **admin-only private schema** archives the previous JSONB document on each update, with no direct client grants. This is recovery history, **not** audited per-transaction records or a substitute for physical backups.
6. Financial records remain management-reporting data. They are **not** audited accounts and the JSONB envelope is **not** a normalized accounting ledger. Hard transactional guarantees and external accounting integrations require later modeling.

## Required environment provisioning (not performed here)

**CRITICAL:** The connected Supabase account lists a project with a generic name, not a confirmed dedicated HQ database. Do NOT reuse another product's existing project or deploy HQ SQL to E-Pen/Modisquad.

1. Confirm an independent Supabase project **named and owned for Ryzova HQ**, correct account/organization and appropriate data region. Creating a new billable project requires separately confirmed organization/billing.
2. In Authentication settings disable public self sign-up. Confirm allowed site/redirect URLs for `hq.ryzova.com`, configure secure email, and use short-lived access tokens where possible. Do not create users from the browser.
3. Create the founder's Auth user administratively; require verified email, strong password and approved MFA. Copy the intended `auth.users.id` by checking the owner identity directly.
4. Apply the files in this order **only to the dedicated HQ database**:
   - `supabase/hq_phase1_schema.sql` (RLS, members, documents, revision trigger)
   - `supabase/hq_phase6_hardening.sql` (protected revision archive and envelope size)
   - Run `supabase/tests/hq_readonly_security_audit.sql` in a disposable HQ test database; this checks declarations and grants, not end-to-end auth.
5. Insert **only the correct founder UID** via a privileged admin session (NEVER ship this UID as a client authorization switch):
   ```sql
   insert into public.hq_members (user_id, role, active)
   values ('<CONFIRMED_FOUNDER_AUTH_UUID>', 'owner', true)
   on conflict (user_id) do update set active=true, role='owner';
   ```
6. Configure only the intended HQ Vercel project with these build-time PUBLIC variables:
   ```text
   VITE_HQ_SUPABASE_URL=https://<DEDICATED_HQ_PROJECT_REF>.supabase.co
   VITE_HQ_SUPABASE_PUBLISHABLE_KEY=sb_publishable_...
   ```
   Never use a `service_role`, `sb_secret_`, GitHub/Vercel API token, or SQL password in `VITE_*` variables or frontend source. The Supabase publishable key is safe to expose only because RLS denies unauthorized rows.
7. Stage a protected branch deployment. Confirm account authorization, MFA and RLS on a disposable staging DB BEFORE mapping `hq.ryzova.com`. Never weaken deployment protection just to obtain a preview URL.

## Release and regression checks (ALL required before merging)

### Security matrix

- Unconfigured production build: fail closed; no founder console, no fictional data.
- Anonymous request to `hq_members` and `hq_documents`: denied, including read/write.
- Authenticated `aal1` user: denied all HQ data; MFA flow required.
- Wrong approved? unapproved `aal2` user: denied even with valid MFA.
- Approved owner `aal2`: can SELECT and INSERT only their own HQ document; UPDATE with expected revision; no DELETE grants.
- Cross-owner `aal2`: cannot read, write or change another owner's document.
- Client direct access to `hq_private.document_history`: denied including anonymous and authenticated AAL2; private schema not exposed.
- SQL trigger creates one private prior revision on each authorized update; no premature overwrite and no direct audit-table write.
- Supabase security advisors and database grants inspection: no unresolved high-severity findings.
- Confirm Auth self-signup disabled; test a nonowner signup route fails, including through published client.

### Persistence and conflict matrix

- First approved login: **empty cloud** clients, transactions, products, metrics, valuations, reminders, notes, links, and charts.
- Existing fictional `localStorage` is NOT uploaded, even after the user signs in.
- Add an income, expense, product, Studio client, and Founder Desk task; verify cross-module totals and latest data on a second device.
- Two-device edit conflict: stale revision refused; UI displays conflict. Resolve by explicitly reloading/discarding or restoring from reviewed history—never silently replace.
- Network outage: unsynced status visibly shown; no misleading `synced` badge. Sign-out warns before discarding pending work.
- After sign-out: UI is locked and in-memory sensitive state cleared; visiting the route without MFA does not reveal data.
- Change founder authorization to inactive: next authenticated reads/writes must be denied under RLS.
- Imported CSV and linked Product/Studio records must not duplicate or omit ledger entries.
- Add a reminder, category, milestone, review, chart and valuation; reload, verify persistence and safe deletion guards.

### QA and reproducibility

- Regenerate **`bun.lock`** with pinned Supabase SDK and commit it. Current lock was already stale in Phase 1 and the temporary CI install uses `bun install` for diagnostics; restore `bun install --frozen-lockfile` before release.
- Run `bun run typecheck`, `bun run test`, `bun run build`, `bun run lint` and inspect runtime/browser errors. Must all pass.
- Run manual mobile (375px), tablet and desktop smoke checks for all eleven sections, keyboard accessibility and UI interactions. Fix any failures.
- Run private E2E with two devices, owner/non-owner Auth users, MFA challenge, read/write/refresh/conflict/logout.
- Verify Vercel protected preview status, HTTP security headers, noindex and domain certificate; Vercel HTTP 402 deployment quota must be resolved.
- Scan dependencies, ensure no real secrets in code, Git history, client bundles, docs, logs, or saved manual URLs.
- Validate Supabase backups or PITR availability **for the chosen plan**, retention requirements, restore permissions and at least one completed recovery drill. Do not assume backup features are included.
- Confirm monitoring/error capture and a rollback process using the last verified deployment and DB recovery (avoid silently downgrading a schema).
- Only after all checks pass ask for a **single explicit founder merge authorization**; merge consolidated PR to `main` once. Do NOT merge PR #2 separately or enable auto-merge.

## Runbook: privileged revision recovery (staging first)

Recovery must be performed by a trusted database administrator and confirmed against the intended owner. The history is not accessible from the browser.

1. Confirm the exact owner UUID and requested target revision. Export a fresh independent backup of the current `hq_documents` row before any mutation.
2. Read historical versions in private SQL admin context:
   ```sql
   select owner_id, revision, replaced_at, octet_length(payload::text) as bytes
   from hq_private.document_history
   where owner_id = '<CONFIRMED_FOUNDER_AUTH_UUID>'
   order by revision desc;
   ```
3. In a **test database**, perform a transactionally locked restore after verifying the present revision. Update **only `payload`** from the selected historical row; the existing database trigger advances revision and archives the previous current state. Never manually decrement revision or overwrite `owner_id`.
4. Re-run financial and cross-device smoke checks. If results are correct, authorize a controlled production recovery window; record who approved the action, backup location, restored revision and outcome.
5. Do not put `service_role` credentials or the stored JSONB history into GitHub, chat messages, browser localStorage or exported public pages.

## November 1, 2026 follow-up audit — source fixes and external blockers

The previous Phase 6 source was already committed to PR #3 before this review. The follow-up audit confirmed:
- PR #2 (`phase1/secure-cloud-foundation`) remains open and unmerged; its AuthGate and cloud adapter have been ported onto PR #3, together with Phases 2–5.
- PR #3 is **Draft**, unmerged, and includes `supabase/hq_phase1_schema.sql`, `supabase/hq_phase6_hardening.sql`, cloud tests, a security audit script and release runbook.
- Fixed AuthGate initialization to **stop safely at an error/login screen** when an incomplete production Supabase configuration is detected, without attempting to construct a client with invalid env.
- Tightened remote document shape validation so malformed optional collections, missing company profile, or missing notification settings are rejected before the UI uses the object. This is structural validation, **not comprehensive runtime schema validation**.
- Supabase has **two existing connected projects**, both generic project names and neither confirmed as dedicated Ryzova HQ; **neither was modified**. Confirm ownership and create/select a distinct HQ instance before any schema execution.
- Vercel `ryzova-hq` project exists but recent phase-branch deployments show **ERROR**, not READY. Do not present the staging URL as working or deploy/merge from the broken build.
- GitHub Actions workflow runs show **failure**. No passing full TypeScript, Vitest, build, lint, SQL impersonation, MFA or browser E2E test evidence is available. Re-running without a working runner or pinned lockfile is not meaningful.

**Source readiness is not production readiness.** GitHub/Vercel real-time integrations, secure outbound reminders, and independently verified backups were not completed in this review. Do not advertise these features as live. Do not enable or use real company data until owner-only MFA, RLS tests, deployment build and recovery exercises have been witnessed on the dedicated HQ project.

## 2026-11-01 Step 2 provisioning attempt — free-project quota blocker

**Authorized by founder:** Create a NEW dedicated `Ryzova HQ` Supabase project in existing **ModiSquad** organization, region `ap-south-1` (Mumbai), at the provider-quoted **$0/month**. Do **NOT** change DevCanvas, ModiSquad, or any other existing Supabase project, and do not merge PR #3.

- Supabase Modisquad connection lists organization `ModiSquad`, organization ID `ypkphmnnlsucdemihzye`.
- Provider `get_cost(type=project)` returned `{"type":"project","recurrence":"monthly","amount":0}`. The founder approved the exact quoted cost and the provider returned a cost confirmation ID.
- `create_project(name="Ryzova HQ", organization_id="ypkphmnnlsucdemihzye", region="ap-south-1")` **FAILED** with a provider-side `BadRequestException`: owner/member **RyzovaTech has reached its 2 active free-project limit across organizations where it is an admin/owner**.
- Re-listed Modisquad connection afterward: only preexisting project `bykvgvsffhqwvbpljnbx` was present. `Ryzova HQ` was **NOT created**. No SQL was applied to any project; no existing database was modified or paused.
- **Next non-destructive choice requires founder decision:** upgrade eligible Supabase billing/plan after obtaining a new explicit cost quote/approval, or connect a separate eligible Supabase account/organization able to provision a new project. Do not reuse the existing database or remove/pause the other products.
- Step 1 CI status has improved since this runbook's earlier audits: GitHub Actions workflow run `41265811788` reported successful for commit `ead1bcbe9c6e8a7b69b6c876f67215a82ba5790d`. This does not validate live HQ database security, MFA, RLS, or backup recovery.
- **Release remains blocked** until new project provisioned and the owner-only schema is applied and tested on that **new project ID only**.

## Unresolved status at end of this implementation

- Source code of Phases 1–6 combined on **Draft PR #3**: **yes**, with hardening SQL and tests authored.
- Live dedicated HQ database and approved owner account: **no confirmed deployment**.
- Supabase migration applied, RLS tested against real users, backup/restore drill: **not performed**.
- Automated TypeScript, unit tests, build, browser E2E: **not verified** (GitHub Actions jobs fail before executing steps).
- Vercel preview and `hq.ryzova.com` owner-only production: **not verified/live**.
- Actual GitHub/Vercel API integrations, alerts while app is closed: **not implemented**.
- Final `main` branch merge: **NOT performed**, as requested.
