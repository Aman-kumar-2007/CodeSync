# CodeSync Page Maintenance V1.0

For the Top Performers V1.0 + Smart Sheets V2.0 + SyncMate V1.1 patch stack. No new npm dependencies, environment variables, AI requests or changes to student progress, quotas, leaderboard scores or achievement catalog.

## Usage
Admin → Platform Settings → Page maintenance. Select one page, switch maintenance on/off, optionally enter a public message (500 characters) and estimated recovery in IST. Enter an internal audit reason and save. Only active SUPER_ADMIN members with MFA may read/change these settings; writes additionally require a TOTP verification in the previous five minutes. The existing Admin Audit logs show PAGE_MAINTENANCE operations including actor, before/after and reason. Concurrent changes to the same page are rejected until refreshed.

The default is off for every page. An ETA is informational; it never reopens a page. The switches are independent of global maintenance and existing feature switches: turning maintenance off does not override an existing disabled feature. New requests are gated immediately on the backend process handling the admin write; other processes refresh cached controls within 15 seconds (plus request latency). Open student tabs check every 30 seconds, when visible and manually via Check again. Previously admitted operations/streams may complete; this is not an emergency kill switch. On a first status check failure, student page content remains unmounted until status is fetched. After a successful status check, the last known UI status is retained on a temporary read failure; backend requests fail closed on an expired cache/read failure.

## Scope
| Page | Enforcement |
|---|---|
| Dashboard | Notice and dashboard manual sync endpoint. Shared stats, rank, activity and readiness reads stay available. |
| Analytics | Notice; shared analytics/profile/activity data endpoints remain available for dashboard and other pages. |
| Student Profile | Profile write endpoints and featured badges. Account verification remains available for onboarding; own profile reads are shared. |
| Leaderboard | Full ranking API blocked; own rank-only request available for Dashboard/Rewind. |
| Contests | Contest APIs blocked. |
| Smart Revision | All revision sections, revision APIs including Google routes, explicit imports from Sheets/Roadmap, interactive extension status/code/library APIs. Existing extension batch sync, pairing with an already-issued code and disconnect remain available. |
| Smart Learning Roadmap | All roadmap routes. |
| Smart Sheets | All sheet routes. |
| SyncMate | Chat, history, generation endpoints; floating widget unmounted. |
| Notifications | Inbox API and header bell; background delivery remains available. |
| Settings | Preferences and direct feedback RPC. Auth, recovery, sign-out and existing local theme settings remain independent. |
| Public Student Profiles | Both public profile route families. |

Page maintenance controls are **not data-access revocation**: APIs used by healthy pages, onboarding, authentication, authorized internal reads, background jobs and existing RLS ownership are preserved. No page identifier from clients is trusted for gating. Maintenance checks precede student route handlers. Legacy revision RPCs, if present, are restricted to service_role; restrictive policies on known existing RLS-enabled revision and inbox tables block direct browser access while their page is paused without changing existing ownership policies. Admin routes are mounted before the gate and cannot be selected for maintenance; health and OPTIONS remain available. Global maintenance retains existing behavior. The source ZIP does not include all live legacy revision SQL definitions; confirm the actual deployed schema in staging, including any external clients using those legacy RPCs.

## Apply
1. From the project root, verify branch and working tree; apply the ZIP only on the indicated patch stack.
2. Run only `backend/supabase/migrations/20261225000100_page_maintenance.sql` in Supabase SQL Editor (or use your established migration runner after verifying previous migrations are recorded). The separate SQL is identical to the file included in the ZIP. Do not run historical migrations again.
3. Build and verify the backend and frontend before deploying. Apply SQL first; then the backend and frontend. No new Render/Vercel env values required.
4. Verify `select public.cs_site_controls()->'pageMaintenance';` shows 12 disabled pages on first apply. Re-applying preserves existing settings. Check admin audit entries, and test with a student session before using on production.

## Tests performed
- New PGlite migration tests: default off, RLS/revokes, service-only operations, live role and AAL2 sessions including expired/revoked sessions, validation, audit, revision conflicts, public status sanitization, direct feedback + legacy revision grants/restrictive RLS, global setting independence, reapply.
- New HTTP tests: origin/MFA/freshness, validation, stale-write conflict, page-specific 503, encoded cross-workspace path, shared reads, extension batch path, admin and health availability, invalidation race and controls-read failure. Uses isolated Express mount and mock Supabase.
- Existing HTTP: controls (updated obsolete V6 expectation to actual V7 delegation), administration, performance, Top Performers, Smart Sheets V2, SyncMate and Roadmap V10.2; existing SQL: Top Performers, Smart Sheets V2 and SyncMate. All passed.
- Vite production build passed (existing large-bundle warning).
- Playwright Chromium at 1440×900 and 390×844, light/dark: actual control panel and student Layout/notice in mock harness, save/restore, ETA conversion, dynamic refresh, unmount, healthy navigation, floating chatbot hidden, no horizontal overflow. No live credentials/data used.
- Existing legacy `console-tests/controls.mjs` failed on the unchanged historical migration `20261223000400_console_controls.sql` at a duplicate semicolon in its PL/pgSQL body (`WHERE singleton = true;;`). This is unrelated to the new migration; do not reapply it or edit historical SQL as part of this patch. Fresh full-schema bootstrap, real Supabase/PostgREST RLS and production Render/Vercel sessions, real network timing, external clients and physical devices are unverified.

## Reproduce
```sh
npm ci
(cd backend && npm ci)
(cd console-tests && npm ci)
node console-tests/page-maintenance.mjs
node console-tests/page-maintenance-routes.cjs
node console-tests/controls-routes.cjs
npm run build
```

Optional local browser test (Python Playwright installed):
```sh
python -m pip install playwright
python -m playwright install chromium
# Terminal 1: mock harness only
VITE_SUPABASE_URL=https://example.supabase.co VITE_SUPABASE_KEY=placeholder npm run dev -- --host 127.0.0.1 --port 5179
# Terminal 2:
python console-tests/page-maintenance-browser/test.py
```
An existing Chromium executable can be selected with CHROMIUM_PATH. These harness files are development-only; production build has only the existing student and admin entry points.
