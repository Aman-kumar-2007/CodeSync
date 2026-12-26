# CodeSync Design System V1.0 (P1, part 1)

Baseline: CodeSync Experience V4 P0 patch applied to the existing local main snapshot. This is a presentation-only patch, not a new app or dashboard rewrite.

- Student-shell scoped light/dark surfaces, typography, focus, controls and spacing.
- Six existing saved accent choices map to separate high-contrast colors; raw accent values used outside the shell are unchanged.
- Neutral platform cards with distinct identity colors, restrained elevation, readable podium rank colors, and no decorative flame overlay on the heatmap.
- Consistent visual rules for Smart Sheets, Smart Revision, Roadmap and SyncMate.
- Original page functionality, routes, login/setup, public pages, admin console, poster rendering, database and security code remain unchanged.

## Validation
Run `node console-tests/student-design.mjs` and `npm run build` from the repository root. Browser test scripts expect a development server with mocked public URLs:
```sh
VITE_SUPABASE_URL=https://sample.supabase.co VITE_SUPABASE_KEY=test VITE_API_URL=https://example.test npm run dev -- --host 127.0.0.1 --port 5193
# In another terminal, with Python Playwright and Chromium installed:
TEST_BASE=http://127.0.0.1:5193 CHROMIUM_PATH=/path/to/chromium python console-tests/student-design-browser.py
TEST_BASE=http://127.0.0.1:5193 CHROMIUM_PATH=/path/to/chromium python console-tests/experience-p0-browser.py
TEST_BASE=http://127.0.0.1:5193 CHROMIUM_PATH=/path/to/chromium python console-tests/auth-recovery-browser.py
```
The browser fixtures mock Supabase and Express; no production accounts, AI calls or secrets are used. The CSS focus and contrast checks are scoped, not a complete accessibility audit. Actual production deployment and remote main alignment are not verified. The production build retains the pre-existing large-chunk warning.

Apply only on top of P0, with a clean working tree, using either the changed-files-only ZIP or the Git patch (not both). No SQL migration. Do not overwrite unrelated local work. The dashboard/sidebar layout redesign is the next separate P1 task.
