# HA2 — Ryzova Core migration preflight

2026-12-11; reviewed exact merged revision 81581b922f96bdadb5642d8b6de5977820c488b7. HQ9 disposable PostgreSQL CI run 48795745324 passed. This was not a full disposable Supabase Auth/Storage test.

## Observed live results

- SQL connectivity restored. hq and hq_guard schemas and hq-assets bucket absent.
- Auth session id and user_id are UUID; not_after is timestamp with time zone.
- storage.objects RLS enabled. Existing restrictive library_content_client_denial policy denies anon/authenticated access to ryzova-library-content. Keep that policy unchanged.
- Existing library schema and eight migration history entries identified; latest library_l7_community. Do not reset, replace or recreate this project.
- No verified recoverable backup available through connector; dashboard previously showed no backups. Do not treat a schema inventory as backup.
- No production migration performed. No paid branch/project created.

## Required recovery gate

Use the official CLI backup/restore guide at https://supabase.com/docs/guides/platform/migrating-within-supabase/backup-restore to take encrypted/offline logical backups of roles, schema and data using a trusted local terminal. Obtain connection details via project Connect dialog; never commit credentials or dumps to GitHub or send them in chat. Storage objects require separate backup. Verify restore on a disposable local Supabase environment. Do not reset or restore over Core.

Run preflight_readonly.sql again immediately before applying. Review actual disposable Supabase behavior for all four candidates at the pinned revision. Apply only with backup/restore readiness, no collisions, correct project and no unexpected shared policy changes. Use migration tooling; retain existing exposed schema list when adding hq later; never expose hq_guard. No HQ members or workspace data during HA2.

## Postflight

Run postflight_readonly.sql after authorized migration. Verify all four HQ tables have RLS and empty membership/workspace, candidate functions/triggers exist, hq-assets private and existing library policy remains unchanged. Check security advisors and migration history. Test real Auth/Storage behavior separately during activation. No production data until HA5/6.
