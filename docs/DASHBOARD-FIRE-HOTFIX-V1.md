# Dashboard and Heatmap Hotfix V1.0

Apply on top of CodeSync Design System V1.0, with P0 already applied. The student dashboard no longer reserves an asymmetric 84px right-side column for SyncMate. Desktop uses symmetric margins and a compact floating bot in the outer right margin; mobile retains the previous topbar button. Other pages retain their previous P0 collision clearance.

The shared coding heatmap restores a Lucide flame on each active day, not on days without activity. Its original intensity colors, date units, platform filters and totals remain unchanged. High-activity flames briefly animate; hover animation is bounded and reduced-motion users get static flames. The monthly grid fits the tested desktop widths and is horizontally scrollable on smaller screens with a keyboard-focusable scroll region.

No SQL, API, authentication, AI or database changes.

Validation: production build; student design and P0 unit regressions; mocked browser fixtures for 1440x900, 1280x800, 390x844 and 360x640 in both themes; P0 browser regressions at 1440x900, 390x844, 360x640 and 1024x600 in both themes. Actual live production and remote main are not verified. Existing Vite large-chunk warning remains.

To run the added test against a local development server:
```sh
VITE_SUPABASE_URL=https://sample.supabase.co VITE_SUPABASE_KEY=test VITE_API_URL=https://example.test npm run dev -- --host 127.0.0.1 --port 5196
# Separate terminal, with Python Playwright and Chromium installed:
TEST_BASE=http://127.0.0.1:5196 CHROMIUM_PATH=/path/to/chromium python console-tests/dashboard-fire-browser.py
```

Apply either the changed-files-only ZIP or the patch, never both. The patch is safer if you have local edits.
