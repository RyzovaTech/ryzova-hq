# Unified HA2B–HA6 activation mission

One existing branch and PR #14. No force-push, no intermediate merge. HA2B exact-head 3c845db6 CI run 48799742832 passed all three Actions jobs. Vercel reported a separate rate limit. Disable Git-triggered previews for this exact branch via vercel.json; main remains unchanged. Use a single protected manual preview only when live tests are authorized. Final merge only after all critical gates pass and founder approves.

## HA2C: APPLIED (backup risk accepted by founder)
2026-12-12: Founder deferred backup/restore. Migration 20261212045853 hq_ha2c_isolated_activation applied atomically after preflight; four RLS tables, six HQ storage policies and private bucket verified, Library policy unchanged. No workspace initialized. Backup/restore risk remains; do not represent it as passed.

## HA3: MEMBERSHIP PROVISIONED; MFA pending
Two founder-approved existing Auth UUIDs provisioned and verified. IDs are deliberately not committed. No passwords, OTPs, recovery secrets or tokens in chat. Exactly two membership slots are occupied; both share identical access rules. Both users must independently enroll verified TOTP. Confirm membership count exactly two, nonmember/AAL1 access denied, session revocation and removal work. Do not change shared Auth signup settings.

## HA4: candidate
Private asset transport converts supported inline logos to content-addressed private bucket references on save, downloads through authenticated API, verifies digest and size, never uses public/signed URLs or overwrites objects. Existing logo editor and demo preserved. Old inline logos remain readable; next save converts them. Upload-before-revision means a rejected commit can leave orphaned objects; no unsafe automatic deletion. Existing workspace API and MFA are wired. HA4 enrollment candidate adds a boolean-only authenticated RPC for approved active sessions before MFA; existing AAL2 table/storage policies remain unchanged. Enrollment code requires CI pass before applying this extra candidate to Core. Actual API exposure must preserve existing schemas; add only hq, never hq_guard. Shared Auth settings remain untouched. Enrollment affects the two users’ shared Core Auth identity, not other users; do not remove existing factors. Actual hosted integration, storage backup/cleanup policy and full domain validation still require qualification.

## HA5: pending independent live evidence
Run final-head full-stack CI and independent protected preview tests: two users, third-user denial, MFA1/2, revocation, reload, project logo upload, USD income 20 and expense 5 -> net 15 across modules, corrections/cancellation/history, CSV, conflicts, network loss, desktop/mobile and localStorage isolation. Verify existing Library and Studio integrations still work; do not assume Studio has a dedicated schema. Record exact revision, execution source and outcome; no real records or fake evidence. Record deferred backup risk and review security issues; no false recovery claim.

## HA6: NO-GO
Do not merge, promote or enable live data until HA2C–HA5 pass and founder explicitly approves. Verify protected preview, project-specific environment variables (publishable key only), deployment protection, noindex, rollback/restore readiness and zero-data initialization. Merge once; verify actual deployment and all health checks. No paid upgrade or live mutation authorized by this document.
