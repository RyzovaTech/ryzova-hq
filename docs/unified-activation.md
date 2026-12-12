# Unified HA2B–HA6 activation mission

One existing branch and PR #14. No force-push, no intermediate merge. HA2B exact-head 3c845db6 CI run 48799742832 passed all three Actions jobs. Vercel reported a separate rate limit. Disable Git-triggered previews for this exact branch via vercel.json; main remains unchanged. Use a single protected manual preview only when live tests are authorized. Final merge only after all critical gates pass and founder approves.

## HA2C: BLOCKED
Live preflight previously passed; a recoverable Core backup and independently verified restore are still required. The connector has no backup operation. Operator must use a trusted terminal and official Supabase backup guide, keep encrypted copies outside repository/chat, and separately back up Storage. Rehearse restoration on a separate local instance. Do not restore over Core. Re-run supabase/ha2/preflight_readonly.sql before applying the four original migrations in order; inspect postflight and advisors. No schema/API configuration changes until that gate is met.

## HA3: BLOCKED
Confirm two specific existing Auth UUIDs with founder through a private operator workflow. No passwords, OTPs, recovery secrets or tokens in chat. Provision only these two slots after migrations. Both users independently enroll verified TOTP. Confirm membership count exactly two, nonmember/AAL1 access denied, session revocation and removal work. Do not change shared Auth signup settings.

## HA4: candidate
Private asset transport converts supported inline logos to content-addressed private bucket references on save, downloads through authenticated API, verifies digest and size, never uses public/signed URLs or overwrites objects. Existing logo editor and demo preserved. Old inline logos remain readable; next save converts them. Upload-before-revision means a rejected commit can leave orphaned objects; no unsafe automatic deletion. Existing workspace API and MFA are wired. Actual hosted integration, storage backup/cleanup policy and full domain validation still require qualification.

## HA5: pending independent live evidence
Run final-head full-stack CI and independent protected preview tests: two users, third-user denial, MFA1/2, revocation, reload, project logo upload, USD income 20 and expense 5 -> net 15 across modules, corrections/cancellation/history, CSV, conflicts, network loss, desktop/mobile and localStorage isolation. Verify existing Library still works. Record exact revision, execution source and outcome; no real records or fake evidence. Test backup restoration and review security issues.

## HA6: NO-GO
Do not merge, promote or enable live data until HA2C–HA5 pass and founder explicitly approves. Verify protected preview, project-specific environment variables (publishable key only), deployment protection, noindex, rollback/restore readiness and zero-data initialization. Merge once; verify actual deployment and all health checks. No paid upgrade or live mutation authorized by this document.
