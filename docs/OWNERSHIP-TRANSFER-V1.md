# CodeSync Super Admin Ownership Transfer
Apply on Admin Access Hotfix V1.0. Run the new SQL migration after staff guard,
then release backend before frontend. No historical migrations were modified.

1. In Staff access, grant Admin or Moderator to a separate, verified non-student
   identity. Recipient signs in and enrolls their own mandatory authenticator.
2. Current Super Admin opens Admin Settings > Transfer ownership, enters the
   recipient's exact verified staff email and audit reason, then types REQUEST
   and verifies their own authenticator.
3. Recipient independently opens Admin Settings, refreshes, reads incoming
   request, types ACCEPT and verifies their own authenticator. No email link or
   external delivery is sent. A single pending request exists system-wide;
   expiration is 24 hours, and either participant can cancel/decline with MFA.
4. The transaction promotes the recipient before disabling the sender. The
   disabled sender retains their historical protected membership record but
   cannot sign in to the console. Existing console sessions for both identities
   are revoked, including the accepting session. Recipient signs in again.
   Other owners, if any, remain unchanged. No student data or Supabase project,
   Vercel, Render or GitHub ownership changes.

All requests are bound to verified JWT subject/session. Every mutation requires
a TOTP AMR under five minutes old (server-derived, not accepted from client)
and an active AAL2 database session. UI prompts for a fresh code each time.
General admin operations retain the four-hour hotfix window. SQL rechecks both
identity/role/email bindings, recipient student evidence and expiration. The
private transfer table is RLS-enabled, no browser grants; one service-role RPC.
Member locks and unique pending index serialize writes. An after-row trigger
prevents update/delete that would remove the last active verified Super Admin.
The membership transaction includes session revocation and audit; on any
failure it rolls back. Expired requests cannot be accepted or cancelled;
next request marks expired pending records expired. Last-owner guard protects
membership updates/deletes, not direct Supabase project-owner actions such as
disabling triggers, deleting Auth identities or changing project credentials.
Existing in-flight requests cannot be retroactively cancelled. Test on staging
before changing ownership of real production; do not remove your own Supabase
project access. Live Supabase authenticator behavior and production not tested.

Local tests:
```bash
NODE_PATH="$PWD/console-tests/node_modules" node console-tests/ownership-transfer-routes.cjs
node console-tests/ownership-transfer.mjs
npm run build
```
Browser fixture uses mock API and MFA, local Vite and Playwright:
```bash
TEST_BASE=http://127.0.0.1:5199 CHROMIUM_PATH=/path/to/chromium python console-tests/ownership-browser/test.py
```
