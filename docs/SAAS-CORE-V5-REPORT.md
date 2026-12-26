# CodeSync V5.0 — SaaS Core upgrade and test report

## Release status

**Local candidate patch, not deployed.** The restored baseline was reconstructed from the locally available Creator Branding commit 1067a7b, Rewind V3 patch and Authentication V2.1 patch. The user identified 39f3d37 as the last good commit. Remote Git fetch failed TLS certificate verification, and 39f3d37 is not present in the local shallow Git object store. Actual remote main and exact commit identity have not been independently verified. Do not apply if the baseline checks below fail. No TLS bypass, no commit, no push, no deploy.

## Audit and changes

| Area | Evidence / implemented | Remaining limit |
|---|---|---|
| Authentication | Student auth middleware previously returned 401 for upstream Supabase 429/5xx failures. Now returns 503, keeps fail-closed suspension checks and private no-store. Existing OAuth PKCE recovery and MFA flows preserved. | Live Google OAuth and MFA devices not exercised. |
| Cache isolation | Leaderboard used a global browser cache before resolving session. Now keys by authenticated user, validates owner and shape, rejects malformed data; Analytics uses user-scoped cache. Logout/platform/identity changes invalidate relevant keys. Reject invalid/future timestamps. | This is client isolation, not authorization; server checks remain. |
| Dashboard/Analytics | GET requests now have 65s timeout, no retries and no-store. Session lookup moved inside guarded error/finally; stale account responses cannot update shared state. Storage write failures do not convert successful requests to failures. Configured API URL honored by App, Analytics and Leaderboard, production default retained. | No new UI, no measured live latency or cold-start guarantee. |
| Platform sync / data accuracy | Topic aggregation had treated a failed provider as empty, overwriting combined topic totals. GFG invalid or non-JSON snapshots and LeetCode missing/partial topic datasets now fail, while genuine empty arrays remain valid. Wait for all topic calls, write only on complete success, preserve paused-provider behavior. Other platform syncs and achievements still run. | Last good topic totals remain visible during outage; no invented zero counts. Live provider schema and coverage need staging checks. |
| Database reads | Analytics rating and current/previous-month problem activity were single capped PostgREST queries. Read pages with unique secondary id ordering until an empty page; fail on errors or malformed pages. Daily activity uses same pager and each page has 20s timeout. Profile analytics and calendar share one request-local read rather than two scans; daily activity upsert avoids returning rows, reports atomic upsert row count. | Offset scans can still see concurrent modifications. No new indexes or migration; require production EXPLAIN and measurements before index decisions. |
| Smart Sheets | Custom sheet picker cancels obsolete debounced requests on search/page/dialog change, matching existing browse cancellation. Reject missing/errored auth before request. Existing verified solves, notes, bookmarks, spaced review and catalog unchanged. | Server may already be executing a canceled request; no guaranteed quota savings. |
| Smart Revision | Missing or errored auth fails before API fetch; existing data/imports and SQL untouched. | Live import not verified. |
| SyncMate | NDJSON incomplete-buffer guard did not bound already newline-terminated frames; now same 120,000-character limit is checked per complete frame. Existing provider, streaming, recovery, quota and retention rules remain. | No live Gemini requests; streaming route tests use mocks. |
| AI Roadmap/Gemini quotas | Reviewed reserve/retry/release flow, model fallback, error handling, deterministic curriculum, verified practice links and provider quotas. Existing route, AI and SQL tests exercised these; no unsupported quota or billing assumptions; no changes to business rules. | Real API key, counters, model availability and lesson quality not tested. |
| Admin/security | Reviewed role/MFA, maintenance gates, ownership, staff restriction and performer analytics; exercised mock routes and local SQL tests. No permissions, MFA duration, achievement rules, leaderboard score, RLS, audit or admin UI changes. | See pre-existing migration test failure. No live security audit, production DB or user records accessed. |
| Scalability | Bounded reads, complete paginated analytics, duplicate calendar scan removed, smaller upsert response, obsolete picker request cancellation. Existing per-sync memo and leaderboard single-flight kept. | No production load test. No distributed cache or paid service introduced. |

## Visual and compatibility checks

All 19 existing CSS files byte-identical. No changes to admin, public, rewind, achievement catalog, migrations, package.json, package-lock.json, Google verification file, image assets or theme definitions. Changed JSX files contain only data/effect/import changes; rendered markup and class strings untouched. Local production builds of reconstructed baseline and candidate compared under identical mocked account data, viewport, and paused CSS animations. External fonts blocked in both to remove network variation. Eight pixel-identical screenshots (1440x900 and 390x844, light/dark, login and dashboard); heatmap markup/styles unchanged. Other routes not pixel-diffed.

## Test results

- Vite production build passed using existing installed dependencies and dummy Supabase/API values. Existing chunk-size warning remains.
- Existing Node/Express/PGlite scripts: **49 passed, 4 failed**. All four failures reproduced on reconstructed baseline. Individual script counts, not assertion counts.
- New automated tests saas-core-v5.cjs and saas-core-cache.mjs passed (provider failure/malformed/empty, partial topic sync, paused provider, upsert shape, capped paging, error propagation, auth 401/403/503, cache invalidation and bounded reads).
- public-profile-parallel.cjs expanded to check single activity snapshot shared by both consumers; passed.
- Existing mocked Chromium auth browser: ten checks passed (desktop/mobile light/dark wrong-role, callback cleanup, onboarding, expired session, student blocked from admin, MFA still required, canceled callback).
- New Chromium visual comparison: eight screenshot comparisons passed.
- Backend JS syntax checked for changed modules. Real backend startup with actual secrets and live DB not performed.

### Baseline failures (not claimed fixed)

- administration.mjs, controls.mjs, notifications.mjs: PGlite fails applying 20261223000400_console_controls.sql with SQLSTATE 42601 at WHERE singleton = true;; (duplicate statement terminator inside historical function). Reproduced before upgrade. No historical migration edited; existing live function may already differ. Inspect live function and plan a separately reviewed clean-install repair.
- special.cjs: fixture loads real Supabase client without config; with placeholder config fails on unavailable site controls. Reproduced without config on baseline. Existing merits and other achievement tests passed, but special script is not counted as passing.

## Apply safely on your Mac

Run from your own repository. If status is not empty or baseline differs, stop and share output. Do not apply ZIP and patch both. Patch preferred because git apply --check verifies context.

    git switch main
    git pull --ff-only origin main
    git status --short
    git diff --exit-code 39f3d37 HEAD -- src admin backend public console-tests package.json package-lock.json

Only if status and diff clean:

    git branch backup/before-saas-v5
    git apply --check ~/Downloads/CodeSync-SaaS-Core-V5.0.patch && git apply ~/Downloads/CodeSync-SaaS-Core-V5.0.patch
    git diff --check
    git status --short
    npm ci
    npm run build
    node console-tests/saas-core-cache.mjs
    node console-tests/saas-core-v5.cjs
    node console-tests/public-profile-parallel.cjs

For existing integration and browser tests use installed backend/console-tests dependencies and fake test configuration, not production secrets or users. For local app testing use existing .env files and npm run dev; start backend separately with cd backend && npm run dev. Visual comparison needs baseline and candidate builds served at 5187/5186, Python Playwright, Pillow and Chromium; see console-tests/saas-core-visual.py. Do not commit/push until staging checks and baseline verification pass. No SQL migration required by patch.

## Staging checklist before release

1. New/returning student login in normal/private windows, username/password, Google cancel and browser Back; staff MFA and suspended account fail closed.
2. Connect/sync supported platforms using test accounts; simulate provider timeout, verify old topics retained; genuine zero, unlink/relink, daily activity and leaderboard scores compare against baseline.
3. Smart Sheets rapid search, create/edit a test sheet, notes/bookmarks/progress, cross-sheet evidence and review dates. Test Revision import with synthetic test items.
4. Test Roadmap and SyncMate with staging Gemini quota; reservation, cancellation, limits and retry without duplicate generation.
5. Test admin maintenance + preview, staff roles, ownership, audit and Top Performers with test users; check RLS and API bypass controls. Review migration history and SQL fixture failures.
6. Measure actual p50/p95 latency, query counts, memory, scheduler and Postgres EXPLAIN; compare all secondary routes. Monitor logs and quotas before release.

## Existing suite inventory
- PASS: academic-leaderboard.cjs
- PASS: academic-profiles.mjs
- PASS: admin-session.mjs
- PASS: administration-routes.cjs
- FAIL (baseline also fails): administration.mjs
- PASS: auth-recovery.mjs
- PASS: auth-role.mjs
- PASS: auth-routing.mjs
- PASS: controls-routes.cjs
- FAIL (baseline also fails): controls.mjs
- PASS: maintenance-preview-routes.cjs
- PASS: maintenance-preview.mjs
- PASS: mentor-sql.mjs
- PASS: mentor.cjs
- PASS: merits.mjs
- PASS: migration.mjs
- PASS: notification-job.cjs
- FAIL (baseline also fails): notifications.mjs
- PASS: operations-routes.cjs
- PASS: operations.mjs
- PASS: ownership-transfer-routes.cjs
- PASS: ownership-transfer.mjs
- PASS: page-maintenance-routes.cjs
- PASS: page-maintenance.mjs
- PASS: performance-routes.cjs
- PASS: performance.mjs
- PASS: population.mjs
- PASS: profile-identity.mjs
- PASS: profile-rewind-polish.mjs
- PASS: public-profile-parallel.cjs
- PASS: roadmap-ai.cjs
- PASS: roadmap-insights-routes.cjs
- PASS: roadmap-insights.mjs
- PASS: roadmap-routes.cjs
- PASS: roadmap-v10.cjs
- PASS: roadmap-v101.cjs
- PASS: roadmap-v102.cjs
- PASS: roadmap.mjs
- PASS: routes.cjs
- PASS: sheets-v2.cjs
- PASS: sheets-v2.mjs
- PASS: sheets.cjs
- PASS: sheets.mjs
- FAIL (baseline also fails): special.cjs
- PASS: staff-account-guard.mjs
- PASS: staff-mfa-routes.cjs
- PASS: syncmate-sql.mjs
- PASS: syncmate.cjs
- PASS: top-performers-routes.cjs
- PASS: top-performers.mjs
- PASS: trends.mjs
- PASS: unified-admin-route.cjs
- PASS: unified-oauth.mjs

Google verification file SHA-256 (identical in both copies): 9fe32a87c45ff044ad88f004a0e6484ab0ca3c651b1cff7c574fab40b28f8d5e
