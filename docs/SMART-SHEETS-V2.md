# CodeSync Smart Sheets V2.0 + UI Hotfix

## Apply
Requires Smart Sheets V1.0 and SyncMate V1.1 (including earlier roadmap and mentor patches). Extract the changed-files-only ZIP at the repository root. Run the new SQL migration `backend/supabase/migrations/20261224001000_smart_sheets_v2.sql` in the existing Supabase project's SQL Editor before deploying a backend that serves V2. Do not rerun historical migrations. Take a database backup or use a staging project first. The migration is transactional and additive, can be reapplied, and does not replace existing sheets, manual completions or notes. No new dependencies, environment variables, AI models or Gemini quotas are required. V1 routes remain available during rolling updates.

## Catalog and attribution
On the unmodified V1 seed, V2 raises the bank from 34 to 211 unique problem references (177 new: 81 LeetCode DSA, 29 LeetCode SQL, 67 CSES). Seven new independent CodeSync collections plus the four existing collections give 11 public sheets. Existing admin-edited or custom data may change actual counts. No third-party complete sheets, statements, editorials, solutions or creator ordering are copied. Problem titles, canonical links, platform difficulty labels and CodeSync topic/stage metadata only; CSES difficulty is Unrated. The public source pages/indexes were checked on 2026-12-24; provider links and availability can change. This is not a license grant or a live link monitoring service.

Publisher sources:
- LeetCode problem pages: https://leetcode.com/problemset/
- LeetCode public interview reference: https://leetcode.com/studyplan/top-interview-150/
- CSES official problem index: https://cses.fi/problemset/
- Existing Codeforces reference: https://codeforces.com/problemset/
- External creator links (not copied): https://takeuforward.org/prep-hub/strivers-a2z-dsa-sheet and https://neetcode.io/practice/practice/neetcode-150

## Functionality
A compact server-side practice browse returns a 24-item page, scope totals, topic progress and a recommended problem. Search and filters are debounced and stale requests are canceled. Notes are returned only for the requested page. Summaries derive from the shared bank and owner progress, never mutate analytics. Stage and topic order provide soft prerequisite progression; the recommendation prioritizes due reviews, then topics whose in-scope prerequisites have two foundation completions (or all if fewer exist), then stage/topic/attempted state. This is guidance, not a hard lock or formal proficiency assessment. Topic completion is a practice coverage measure. Daily goals count unique self-reported completions/reviews on the IST calendar day. Review intervals are 1, 3, 7, 14, 30 days, with a 30-day cap. Marking a review explicitly resets the schedule. Verified Codeforces and imported LeetCode evidence remain separate; CSES/manual progress does not enter leaderboard or achievement stats. The existing platform sync contracts are unchanged.

Custom sheets use a paginated picker. The existing protected V1 save/delete and admin RPCs retain optimistic revision checks, admin MFA and audit logging. Student reads/writes for V2 use a service-role-only function with existing student eligibility, site controls, ownership and strict request validation. Admin picker has local search and 50-row pages; the existing admin snapshot and V1 custom mutation responses still load the bounded full bank (existing limit 1000 and 500 members per sheet). The 24-item student browse computes aggregate summaries from the catalog; no claim of large-scale production load testing.

Roadmap topic navigation uses existing session storage and now handles DP shorthand. Revision imports use the existing canonical server lookup. Hint buttons populate a SyncMate prompt, never send automatically; actual sends use the existing SyncMate consent/quotas. Feedback is mounted only while Settings is active; route changes reset scroll; the heatmap's user-visible name and aggregate platform label change without changing data; SyncMate uses constrained scroll areas and a reachable composer.

## Tests
From repository root (no real secrets required for fixture tests):
```sh
npm ci
npm --prefix backend ci
npm --prefix console-tests ci
npm run build
node console-tests/sheets-v2.cjs
node console-tests/sheets-v2.mjs
node console-tests/sheets.cjs
node console-tests/sheets.mjs
node console-tests/mentor.cjs
node console-tests/syncmate.cjs
node console-tests/roadmap-v102.cjs
```
Backend route and PGlite SQL fixtures passed, including idempotency, authorization, MFA, old data retention, pagination, rule-based progression, DP search, private notes and review scheduling. Student/admin production build passes with existing large-bundle warnings. Headless Chromium smoke harness with mocked authenticated API responses tested 1440x900, 390x640, 390x480: overview, pagination, search, solving, bookmark, notes, hint preparation (no model request), and composer reachability. These browser tests were local integration smoke tests, not production account tests. Real Supabase/RLS migration, upstream platform sync, authenticated full app routes, device keyboard behavior, accessibility audit, actual Gemini, admin write UI, and production load testing remain staging verification tasks. No production DB, commit, push or deployment performed.
