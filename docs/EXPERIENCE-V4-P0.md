# CodeSync Experience V4 — P0 stability patch

Baseline: local main snapshot 1067a7b (Creator Branding); tested with the available Authentication V2.1 and Rewind V3.0 changes applied. Remote main could not be verified from this environment. Inspect the current branch before applying; do not overwrite diverged files blindly.

## Changes
- BrowserRouter now owns student page URLs/history. All main sections have canonical deep links; revision URLs, /dsa-import, /mentor, /roadmap, /sheets and /settings remain valid. No new backend API. Show the active cached page immediately rather than waiting for the visited-page effect. Initial anonymous access preserves the intended path rather than pushing a dashboard history entry. Explicit logout still signs out and replaces the URL as before.
- Select the heatmap heading, description, total label and tooltip units by platform. GitHub is contributions, combined DSA and GFG are recorded activity, not unique solved problems. No changes to activity math or backend data.
- Desktop (>=1280px) SyncMate launcher has a reserved 84px workspace gutter. Compact viewports use a topbar shortcut; chat still opens as an overlay. Changing routes closes the closed/open overlay without replacing its session while Layout remains mounted. No changes to chat quota or consent.
- Empty chat initializes at scroll top, welcome items don't shrink, consent/disclosure text wraps normally, roadmap path avoids fixed topbar.
- No SQL, backend or dependencies changed. No changes to OAuth, MFA, role checks, RLS, maintenance enforcement, achievement calculations or theme/font.

## Tests
```bash
node console-tests/experience-p0.mjs
node console-tests/auth-recovery.mjs
node console-tests/auth-routing.mjs
node console-tests/unified-oauth.mjs
node console-tests/admin-session.mjs
npm run build
```
For browser regressions, run a local Vite server with a mock Supabase configuration (not actual keys):
```bash
VITE_SUPABASE_URL=https://sample.supabase.co VITE_SUPABASE_KEY=test VITE_API_URL=https://example.test npm run dev -- --host 127.0.0.1 --port 5191
```
In another terminal, with Python Playwright and compatible Chromium installed:
```bash
TEST_BASE=http://127.0.0.1:5191 CHROMIUM_PATH=/path/to/chromium python console-tests/experience-p0-browser.py
TEST_BASE=http://127.0.0.1:5191 CHROMIUM_PATH=/path/to/chromium python console-tests/auth-recovery-browser.py
```

Build and mocked browser tests passed on available baseline; the build retains pre-existing large bundle warnings. Verify real student first-time/returning sign-in, real admin MFA, sign-out/account swap, provider browser history, public profile back navigation and mobile Rewind/notification-enabled topbar on a preview before production. No live API, database or Google auth was exercised. No production deployment or commit was performed.
