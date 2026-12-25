# CodeSync Legal & OAuth Compliance V1.0 + Legal UI Hotfix V1.1

V1.0 baseline: GitHub main, ff55854 (Google site ownership verification). V1.1 baseline: main, 487955f (Legal & OAuth Compliance V1.0 applied). Frontend-only patch. No SQL, backend, auth scopes, MFA, RLS, quota, or data deletion implementation changes.

## Source audit

- Google sign-in: src/components/AuthPage.jsx -> admin/src/adminOAuth.js -> Supabase Auth. No extra custom Google scopes are requested in application code; Supabase's documented defaults are openid, userinfo.email, userinfo.profile. Confirm actual Google Auth Platform Data Access and Supabase provider configuration manually.
- Calendar: backend/src/revision/google.js requests calendar.app.created with offline consent. Stores encrypted refresh token, calendar and event mappings; disconnect clears the secret and attempts provider revocation. Does not delete the external calendar/events.
- AI: backend/src/roadmap/ai.js and backend/src/mentor/{context,provider,routes}.js send learning context, not deliberately selected direct identity fields or calendar data. Free-text fields can contain personal information. Gemini free-tier data processing is disclosed.
- GitHub verification: backend/src/services/verification/github.js specifies an empty scope; synchronization uses public information. Public profiles render supplied identity, social and academic details. Existing support email and deletion-request workflow are described without inventing a self-service deletion feature.
- Retention: individual roadmap/chat deletion exists. AI usage cleanup is opportunistic; no comprehensive fixed account/backups retention policy was evident.

## Configure Google Auth Platform only after deploy and checking pages

- Application home page: https://code-sync-track.vercel.app/
- Application privacy policy link: https://code-sync-track.vercel.app/privacy-policy
- Application terms of service link: https://code-sync-track.vercel.app/terms
- Keep authorized domain, existing client IDs, redirect URLs and verified Search Console HTML file unchanged.
- App name: CodeSync. Confirm support email and developer contact in console. Confirm actual requested scopes (sign-in and Calendar may be configured in separate Google clients/projects). Do not add extra scopes merely because the app has optional features.
- Test all three pages in incognito (no sign-in), including links and the exact existing verification URL. Then resubmit brand verification. V1.1 restores the original sign-in homepage at / and retires /welcome (legacy redirect only). Google may still require a more descriptive public homepage if the existing sign-in hero is deemed insufficient; no verification outcome is guaranteed.
- Google can make additional requests; this patch does not guarantee approval. It does not change the Supabase OAuth host label.

## Operator review before publication

Confirm the existing support address is monitored and document an internal, verified account/data deletion process covering Auth identity, application records, provider grants and applicable backup retention. Verify production infrastructure, permissions, actual public visibility and logs. Legal text is a source-based draft, not a legal compliance certification.

Gemini free-tier terms prohibit supplying personal/confidential information and restrict use where minors are likely to access the app; the terms also impose regional requirements. Current CodeSync code does not enforce an adult age gate or regional AI eligibility. The patch displays a warning without changing existing AI logic. Before enabling AI in production, assess eligibility, require appropriate age/region safeguards and decide whether the free tier and personalized learning inputs are appropriate (or pause AI using existing controls until resolved). Do not send OAuth-derived data to Gemini. A privacy notice alone cannot fix provider-contract compliance.

Sources reviewed:
- https://support.google.com/cloud/answer/13464321
- https://support.google.com/cloud/answer/13807376
- https://support.google.com/cloud/answer/13806988
- https://developers.google.com/terms/api-services-user-data-policy
- https://developers.google.com/workspace/workspace-api-user-data-developer-policy
- https://supabase.com/docs/guides/auth/social-sign-in/auth-google
- https://ai.google.dev/gemini-api/terms

## Test locally

npm ci
npm run build
npm run preview -- --host 127.0.0.1 --port 5189

In a second terminal, with Python Playwright and Chromium installed:
TEST_BASE=http://127.0.0.1:5189 python console-tests/legal-public-browser.py

The public browser test does not require Supabase credentials. For live login/admin smoke testing, configure your existing frontend environment privately; do not put secrets in the ZIP or commit them.

Optional repeatable anonymous login, maintenance and authenticated Settings return smoke test with fake credentials and intercepted requests (never deploy this build):

VITE_SUPABASE_URL=https://codesync-test.supabase.co VITE_SUPABASE_KEY=local-test-key npm run build
npm run preview -- --host 127.0.0.1 --port 5189
# In a second terminal:
LEGAL_TEST_LOGIN=1 TEST_BASE=http://127.0.0.1:5189 python console-tests/legal-public-browser.py

Existing auth regression checks:
node console-tests/unified-oauth.mjs
node console-tests/auth-routing.mjs
node console-tests/admin-session.mjs

The test suite checks local Vite routing and production assets, not live Vercel or actual Google/Supabase credentials.
