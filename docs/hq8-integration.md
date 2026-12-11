# HQ8 — Integrated private candidate

## Implemented
- Official hq.ryzova.com hostname always requires private mode. A preview can opt in with VITE_HQ_MODE=private. The server-rendered entry is a loading shell rather than a pre-auth dashboard.
- Configure VITE_HQ_SUPABASE_URL and VITE_HQ_SUPABASE_PUBLISHABLE_KEY only. Never place a secret/service-role key in a VITE variable. No credentials are committed. Missing configuration locks the gate.
- Password + pre-enrolled TOTP + database membership check + authorized workspace load are required before mounting the existing HQ app. No automatic workspace initialization, no public signup, no demo fallback.
- Existing HQ actions stage edits in memory in private mode. Daily Sheet submits the current staged workspace in one revision-checked server request. Other editors stage changes; the top Save workspace control commits them. The persistence indicator distinguishes staged, saving, confirmed and failed. No browser localStorage writes or reads in private mode; demo reset/migration disabled.
- Logout clears the in-memory workspace and session; focus and 15-second membership checks lock the candidate on failure. In-flight responses cannot restore private state after locking. Unsaved work can be lost on logout or connectivity loss. Revision conflicts require reload; automatic overwrite is prohibited.

## Remaining qualification
Actual Supabase project connectivity, migration application, confirmed two Auth UUIDs, enrolled authenticators and an explicitly initialized clean USD workspace remain prerequisites. No real records, live config, production deployment or release were performed. Prior database read attempts timed out; no repeated production SQL calls during HQ8.

Unit and UI tests exercise mocked transport and lock/staging boundaries, not real Auth/Storage. Full actual browser desktop/mobile journeys and cross-account integration remain HQ9 gates. Private assets still use bounded inline logos in the authenticated payload; the bucket candidate is not wired. Revision audit is server-generated metadata, not a detailed immutable ledger. Aggregate server validation is not full domain validation. Existing demo UI is retained; modules that were previously read-only are not newly claimed complete. Explicit Save workspace outside Daily Sheet is a design trade-off to preserve synchronous existing editors without false server confirmation.

Do not enable private mode on a publicly accessible production deployment until HQ9 security and recovery checks pass. Review deployment-level access protection and all previews, verify RLS with live accounts, configure a clean initial workspace, confirm backup/restore and resolve remaining validation and asset risks before entering real records.
