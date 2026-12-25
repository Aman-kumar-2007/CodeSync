# Authentication hotfix V2.0

Based on the available project archive plus saved patches through Legal UI V1.1; remote main could not be fetched in the build environment. Review the diff against your current main before applying.

Before deploying, add `https://code-sync-track.vercel.app/auth/callback` to Supabase Authentication > URL Configuration > Redirect URLs. Keep the old admin callback and password recovery URLs for compatibility. Google Cloud's authorized redirect URI remains the Supabase provider callback, not the new frontend URL.

Google login now uses the neutral callback, explicit PKCE exchange and server role RPC, then replaces the current URL. Student and admin login modes are enforced. Old external Google history cannot be removed by the app. Revisiting the callback without a pending intent returns to the normal entry flow without exchanging or revoking a session. Existing MFA enforcement remains in admin console. Password recovery URL handling remains unchanged. No SQL.

Run `node console-tests/unified-oauth.mjs`, `node console-tests/auth-routing.mjs`, `node console-tests/admin-session.mjs`, `npm run build`. The three Node tests passed in the patch environment; dependencies and live credentials were unavailable for build/browser tests. Before production, verify both login modes, new student onboarding, wrong role, canceled Google consent, Back/Forward, refresh, logout, account switch across tabs, maintenance and password recovery in a preview deployment. Browser Back may still show a Google-owned page, but the app should not automatically initiate OAuth or re-exchange a consumed code.
