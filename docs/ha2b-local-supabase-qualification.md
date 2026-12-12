# HA2B — Disposable Supabase qualification

HA2 preflight PR #13 merged after CI run 48797669434. No live migration has been applied.

The hq-local-supabase job starts a fresh local Docker Supabase stack on a GitHub-hosted runner, pinned CLI v2.122.0 and PostgreSQL major version 17. It applies the four exact candidate SQL files to that local database, then runs verify_local_supabase.py against loopback only. No hosted Supabase credentials or project link are required. The generated local keys and synthetic users are disposable. The workflow stops the stack and removes its local credential file.

Acceptance requires actual Auth password/TOTP, two authorized members, denied AAL1/anonymous/third-user reads and writes, PostgREST revision conflict and cancellation history, private Storage upload/download and denial, and session revocation. This supplements the existing stubbed PostgreSQL tests. A local pass does not certify hosted service versions, actual project API exposure, live account identities, existing product compatibility, or restore readiness.

HA2 live execution remains blocked until a recoverable backup and disposable restore are verified. No paid project or branch, migration, account creation, global API settings changes or production data on Ryzova Core. GitHub Actions runtime usage is subject to the repository's existing quota. Do not skip failed checks or interpret a pending CI run as a pass.
