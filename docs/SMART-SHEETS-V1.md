# Smart Sheets V1.0
Apply after Roadmap V10.2, AI Mentor V1 and SyncMate V1.1. Apply the new migration `20261224000900_smart_sheets.sql` before deploying the new backend. No environment variables, package changes or AI quota changes are required.

## Sources and scope
The seed contains 34 unique public problem references: 14 LeetCode, 4 Codeforces, 16 CSES. Four independently assembled CodeSync collections use these references. Each canonical problem title and link was checked against the source website on 2026-12-24 (public search/index and source pages; not an authenticated account or automated link monitor). CSES tasks are Unrated; Codeforces starter difficulty is CodeSync's indicative classification. No copied statements, editorials, solutions, creator-specific ordering, premium content or creator endorsement is included.

Official external collection links:
- takeUforward Striver A2Z: https://takeuforward.org/prep-hub/strivers-a2z-dsa-sheet
- NeetCode 150: https://neetcode.io/practice/practice/neetcode-150
- CSES: https://cses.fi/problemset/

Do not bulk import other creators' lists without checking applicable permissions/licensing. Super Admins can add canonical reference metadata after manually verifying source and title. Provider/source availability can change.

## Progress semantics
The central sheet catalog is deduplicated by platform and external key. Every sheet references the same key. This catalog does not replace the existing public problems table used by analytics. Codeforces completion reads owner-bound accepted activity records for an account currently marked VERIFIED and an enabled provider. LeetCode completion reads accepted extension import records (not independently verified). Manual marks and imported evidence are not written to competitive stats. CSES is manual only. The refresh button reads current stored evidence without triggering an upstream sync or spending manual-sync quota. Existing automatic sync and extension import paths are unchanged. Historical evidence may be limited to what those integrations retained.

Personal notes, bookmarks and manual progress live in a private owner-bound schema. Custom sheets select from the bank; deleting one does not delete progress. Admin public collections can be created, edited and unpublished; bank entries are append-only through this V1 UI to avoid breaking references. Catalog cap 1,000; public sheets 50, custom sheets 30 per student, members 500 per sheet. The V1 snapshot is bounded but not paginated; test actual scale before expanding these caps.

Smart Revision import uses the existing server-side validated import RPC, without changing scheduling or setting a solved date. Roadmap Practice opens a topical bank filter (no automatic roadmap completion). SyncMate opens a proposed hint request; the student must accept it into the draft and explicitly Send. No sheet operation invokes Gemini.

Smart Sheets follows the existing smart_revision feature flag and maintenance controls; Super Admin management uses the existing admin session/MFA middleware, requires recent MFA for writes, and records audit events. No admin access to private notes or custom sheets is granted.

## Test commands
```bash
npm run build
node console-tests/sheets.mjs
node console-tests/sheets.cjs
node console-tests/mentor.cjs
node console-tests/syncmate.cjs
node console-tests/roadmap-v102.cjs
```
SQL tests use PGlite fixtures that model the existing auth/session, controls and source tables. Express tests mock the DB/provider; local UI smoke checks use mocked API responses. Live Supabase, live provider sync, Render/Vercel deployment and load tests remain unverified.
