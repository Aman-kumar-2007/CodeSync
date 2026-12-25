# Admin Settings UI V1.1

Apply after Page Maintenance V1.0, Smart Sheets V2.0, SyncMate V1.1 and Top Performers V1.0. Frontend only: no SQL, new dependencies, environment variables, API contracts, security checks, or student UI changes.

The settings screen now shows one selected section at a time:
- Platform controls: global availability, student features, integrations and administrative controls.
- Page maintenance: a responsive searchable page selector, available/paused counts, paused-only filter and separate editor.
- SyncMate: quota settings and usage history in independent columns on wide screens.
- Smart Sheets: separate public collections and problem bank views, search, pagination (10 rows), dedicated edit/add forms. The existing 50-item picker and verification requirement are retained.
- Sync & limits: automatic sync and system limits. The general and sync tabs share the same draft and review dialog; saving retains the full original API payload.
 
Tabs are keyboard-accessible (arrow keys, Home and End). Visited tabs retain their drafts while switching tabs; secondary controls only load on first visit. A successful general settings refresh preserves other tabs. Leaving the entire settings page, or an authorization/refresh failure, can reset local drafts; unsubmitted settings are not saved to the database. Existing MFA and audit reasons still apply. Header refresh remains available; panel-specific refresh is available in Maintenance, SyncMate and Smart Sheets.

Run from project root:
```
npm ci
npm run build
```

Optional browser regression (local mock fixture, no production credentials):
```
python -m pip install playwright
python -m playwright install chromium
# terminal 1
npm run dev -- --host 127.0.0.1 --port 5179
# terminal 2
python console-tests/settings-browser/test.py
```
Set CHROMIUM_PATH if using a separately installed Chromium. Browser fixtures are not part of the production entry points. Real authenticated production sessions and real database saves are not tested by this local fixture.
