# Authentication Hotfix V2.1

Apply over Authentication V2.0 and Creator Branding (base auth source 1067a7b). The Rewind patch does not overlap these files.

Keep the production Supabase redirect URL allowlisted:
https://code-sync-track.vercel.app/auth/callback

The dedicated callback remains the preferred path. If the provider returns to the root, the same tab's explicit Google login intent and Supabase PKCE verifier are required. Orphan codes are removed without exchange or session revocation. Password recovery keeps its existing URL handling. No change to backend permissions, RLS, membership, MFA or SQL.

Recover confirmed invalid refresh/session errors only; retry transient errors without blanket storage deletion. A verified role mismatch still rejects access. Login notices distinguish errors, warnings and success; wrong mode links lead to the appropriate sign-in tab.

Regression commands:
- node console-tests/auth-recovery.mjs
- node console-tests/auth-routing.mjs
- node console-tests/unified-oauth.mjs
- node console-tests/admin-session.mjs
- npm run build

The Python Playwright browser regression uses mock responses and a development server launched with VITE_SUPABASE_URL=https://sample.supabase.co VITE_SUPABASE_KEY=test VITE_API_URL=https://example.test npm run dev -- --host 127.0.0.1 --port 5186. Run TEST_BASE=http://127.0.0.1:5186 CHROMIUM_PATH=/path/to/chromium python console-tests/auth-recovery-browser.py. No real OAuth credentials should be used for this mock test.

Before production, test old and new accounts, password reset, Google login, admin MFA, logout, account switching and Back/Forward on a preview using real test accounts. Never delete Supabase users or disable MFA to resolve browser session errors.
