# CodeSync Admin Access Hotfix V1.0
Apply after Maintenance Preview V1.0 and its SQL migration. Run
`backend/supabase/migrations/20261225000600_staff_account_guard.sql` before deploying
the updated backend, then frontend. No historical migrations are edited.

## Confirmation UI
The native browser confirmation popups in the admin console (preview grants,
unsaved maintenance/SyncMate changes, and announcement withdrawal) are replaced
with accessible, themed CodeSync dialogs. Preview final confirmation shows the
students, scopes, duration and audit reason. Cancel/escape never submits.

## Staff separation
A student identity is detected from actual persisted evidence: username,
completed setup, student profile, linked platform account, historical coding
activity/contest participation or a suspension record. Supabase already creates
a default empty public.users row for every auth account, so the empty row and
its default role alone cannot prove student status. Provision staff with a
separate, unused, email-verified account. An unused account is not proof that
the person is not a student; the Super Admin must verify the person separately.
Student accounts cannot be granted Admin or Moderator. Account lookup and
grant use the service-only authorized dispatcher and fail closed if the migration
is missing. A membership-table trigger blocks grants through older RPCs too.
Row locks serialize profile/username/platform creation against staff assignment.
Existing membership rows are not rewritten or automatically disabled. The
protected Super Admin remains untouched; conflicting legacy non-Super Admin
memberships can be disabled but not promoted or re-enabled. Existing RLS,
authorization, reasons, audit logs and session revocation remain in place.

## MFA
All protected console API operations (including reads and writes) require a
verified AAL2 JWT with a Supabase TOTP authentication timestamp less than
14,400 seconds old. The pre-MFA check only tests membership/session so login
and enrollment still work. The new sessionStatus endpoint is checked every
minute while open and on visibility changes. The server blocks at the actual
4-hour boundary even between UI checks. Token refresh or API activity does not
extend the window. Successful authenticator re-verification opens another four
hours without requiring password login if the underlying Supabase session
remains valid. An expired/invalid/revoked session still requires sign-in.
A longer assurance window increases the time an unattended unlocked admin
tab may be usable; lock your device or sign out when leaving. Reverification
locks the console; unsaved edits can be lost. Authenticator enrollment and
Supabase password-change restrictions retain their existing explicit checks.
Supabase live AMR refresh behavior and production deployment were not tested.

## Regression tests
From the root with existing dependencies:
```bash
NODE_PATH="$PWD/console-tests/node_modules" node console-tests/staff-mfa-routes.cjs
node console-tests/staff-account-guard.mjs
node console-tests/admin-session.mjs
npm run build
```
Browser tests use the real React maintenance and staff components with a
mocked API, Playwright, Chromium, and Vite; local SQL tests use PGlite with
actual existing staff dispatchers and fixture data. Test live login, MFA
reauthentication and separate staff provisioning after applying the migration.
