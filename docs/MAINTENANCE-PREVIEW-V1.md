# CodeSync Maintenance Preview V1.0
Apply on the latest Page Maintenance, Admin Settings and Profile/Rewind stack. Run
`backend/supabase/migrations/20261225000500_maintenance_preview.sql` before deploying the changed frontend/backend.

Open Admin > Platform settings > Page maintenance > Preview access. Search for
completed student accounts, select up to ten, select each independent scope,
choose duration, provide an audit reason and confirm. The same permission can be
updated with a new expiry. Grant and revoke require recent MFA and Super Admin.
The list includes expired/ineligible permissions; they can be revoked.

Global access bypasses only the global maintenance switch. If a page is also
paused, the user needs its page permission as well. Page-specific access never
bypasses global maintenance. Disabled features, RLS owner policies, account
suspensions, auth session validity and quotas are unchanged. Normal users may
authenticate to establish their identity but remain blocked while maintenance is
active. Backend grant decisions are not cached; a revoked or expired permission
blocks the next protected request. UI polls every 15 seconds and expires
temporary permissions locally. In-flight requests are not retroactively
cancelled. Scheduled jobs and globally paused synchronization remain paused.
Shared page-neutral APIs retain their original behavior.

The migration verifies the exact existing global maintenance guard for seven
named interactive RPCs before changing it, preserving their full current
implementation and grants. If a guard differs from the expected versions, the
transaction stops; do not remove the check without reviewing the live schema.
No historical migrations are modified.

Local tests (from repository root, dependencies installed):
```bash
node console-tests/maintenance-preview.mjs
NODE_PATH="$PWD/console-tests/node_modules" node console-tests/maintenance-preview-routes.cjs
NODE_PATH="$PWD/console-tests/node_modules" node console-tests/page-maintenance-routes.cjs
node console-tests/page-maintenance.mjs
NODE_PATH="$PWD/console-tests/node_modules" node console-tests/mentor.cjs
npm run build
```
Browser test uses Vite, Playwright and Chromium with mock student/admin data:
```bash
TEST_BASE=http://127.0.0.1:5185 CHROMIUM_PATH=/path/to/chromium python console-tests/maintenance-preview-browser/test.py
```
Test the live Supabase migration and deploy backend before enabling real tester
permissions. Use dedicated test accounts; preview is production access, not a
sandbox. No production requests or database writes were made by these tests.
