# CodeSync Top Performers V1.0

## Installation
Apply on top of Smart Sheets V2.0 + UI Hotfix and existing previous patches. Extract the patch over the repository root after reviewing/backing up local changes. Run only `backend/supabase/migrations/20261224001100_top_performers.sql` in the existing Supabase SQL Editor (prefer staging first). It creates one index and one service-role-only read-only function; no student data is rewritten. Reapplying is safe. Deploy only after approval, with the migration before the backend and frontend. No new dependencies or environment variables are needed. The admin sidebar item is Student insights → Top Performers.

## Evidence audit and decisions
The existing CF sync writes date-bucketed **all attempts** and independently stores accepted unique problems. LC calendar also represents submissions, not unique accepted problems, and the current sync fetches the current calendar year. GFG stores per-sync lifetime-count deltas, which cannot establish actual solve dates. GitHub stores contribution calendar day counts, including zero days for complete snapshots. It does not store a historical breakdown of commits, PRs, reviews or code quality. Source dates already persisted by the integrations are used (LC/CF date buckets are IST; GitHub uses provider-supplied dates, with no time-of-day available to re-bucket). No live provider fetches or AI calls are made.

Consequently this is an activity ranking, not a claim of coding ability, quality or accepted problems. Coder compares LeetCode and Codeforces using comparable activity dates and identical per-day normalization. GFG-only students are reported as unsupported, not assigned an invented score. More platforms are not required. Developer compares the complete stored GitHub calendar. Unsupported signals (including difficulty, ratings, contest performance, unique accepted solves and PRs) are not part of the score, because their consistent dated coverage across available platforms cannot be established. All-time totals, Smart Sheets manual/extension marks and student leaderboard points are excluded.

## Reproducible scoring
Calendar weeks Monday–Sunday, months and years are selected in IST. Date anchor is validated, future anchors rejected, current periods are calculated through today, and closed history uses the actual calendar length. A current period is provisional. Every eligible student has the same elapsed-period denominator. Minimum active days is min(period target, max(2, ceil(elapsed days / 5))) with targets 2/4/12 for week/month/year. A period with too little activity has no fabricated leader.

For each date use maximum qualifying submission count across LC/CF, never their sum (GitHub is one source). Active = count > 0. Daily depth credits for 0/1/2/3/4/5+ units are 0/1/1.5/1.75/1.875/2; further events confer no benefit. Coder = 80 × active days / elapsed + 20 × total depth credits / (2 × elapsed); developer uses 70 and 30 weights. Each component rounded to 2 decimals, sum is score; equal scores share rank (competition ranking). Up to 10 rows per category, ordered by score and stable ID solely for display; leaderCount reports the total joint rank-1 population even if truncated.

## Security and limitations
The backend validates input, origin, bearer identity and AAL2, then calls a service-role-only SQL RPC that independently validates live staff membership, auth session, revocation, expiration, deleted auth users and AAL2. Moderators retain read-only student insights. Current students only: staff, deleted and suspended accounts excluded. Verified accounts must have a verification timestamp, and daily rows must be refreshed on/after that verification; this protects against stale history after relinking but cannot independently certify every provider event or historical account identity. Duplicate current handles (case-insensitive) are excluded for the affected source. Coder requires platform sync and selected period activity refresh on/after the last included day (after its end for closed periods). Sparse coding calendars do not establish total day coverage: zero vs missing cannot always be distinguished; scores are explicitly provisional recorded activity. GitHub requires every elapsed calendar date including zeros and a sufficiently recent period refresh. Missing sources are not scored as zero; if no usable source or insufficient activity, student is not ranked. No external bot/copy detection is claimed. User photos load exclusively from the existing configured Supabase profile-images bucket and matching student path; others fall back to initials. Existing profile permissions and student/leaderboard UI are unchanged.

Existing schema has historical day rows keyed by user/platform, not immutable platform-account snapshots. The verification and refresh filters mitigate current-account relinking; historical rankings can change after sync or verification, with no guarantee of full historical coverage (especially annual LC/GitHub). A historical period with no reliable data may show no eligible performer. The system does not claim a permanent winner or complete anti-cheating system. Verify live DB grants/RLS, storage URLs, sync quality and query performance in staging.

## Tests
```sh
npm ci
npm --prefix backend ci
npm --prefix console-tests ci
npm run build
node console-tests/top-performers.mjs
node console-tests/top-performers-routes.cjs
node console-tests/performance.mjs
node console-tests/performance-routes.cjs
node console-tests/sheets-v2.mjs
node console-tests/sheets-v2.cjs
```
Local PGlite tests passed: ISO week, leap-year month/year, current boundary, historical period, minimum activity, duplicate handles, relink, stale/partial calendars, equal single/dual-platform scoring, capped spam, tie across top-ten cap, actual profile fields, auth/MFA/expired/revoked sessions, RLS/RPC privilege, idempotency and no activity changes. HTTP tests passed for actor binding, origin, invalid input, MFA, no-store and missing migration. Student and admin production build passed (existing chunk-size warning). Existing performance and Smart Sheets V2 regression tests passed. Chromium component smoke test with mocked data at 1440×920 and 390×650 validated responsive layout, image rendering from permitted source (mocked), empty state, ties, period controls, breakdown and dark mode. Production Supabase migration, live provider data quality, real photo loading, complete authenticated admin navigation and production-scale timing are unverified. No commits/pushes/deployments performed.
