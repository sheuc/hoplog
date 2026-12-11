# Review Resolution Report: Match-Attendance Tracker, revision 2

*   **Date:** 2026-12-10
*   **Revised design:**
    [docs/designs/match-attendance-tracker.md](../designs/match-attendance-tracker.md)
*   **Review being answered:**
    [consolidated_review_report.md](consolidated_review_report.md), action
    items C1–C34
*   **Research record:**
    [docs/decisions/0006-provider-findings.md](../decisions/0006-provider-findings.md)
*   **Pre-review version:** [design_draft.md](design_draft.md), kept for
    comparison

## Verdict

The design is ready to build once Step 0 passes. Step 0 is a one-hour check
against the real API using your own key.

*   **Blockers:** all six (C1–C6) are resolved in the document.
*   **Major items:** all 21 (C7–C27) are resolved.
*   **Nits:** all seven (C28–C34) are applied.
*   **Departures from the review:** four resolutions differ from what the
    review proposed, each for a reason found in the research. They are
    listed below under [Where I departed from the review](#where-i-departed-from-the-review).

What is still open, and none of it blocks writing code:

1.  The Step 0 results. They need a football-data.org key, and only you can
    get one.
2.  The public name. (Since decided: Hoplog.)
3.  Whether a domain at about $10 a year is allowed.

## My recommendations

1.  **Switch from Auth.js to Better Auth.**
    *   Auth.js v5 never left beta. Since September 2025 its maintainers
        have been the Better Auth team, who point new projects to Better
        Auth.
    *   Better Auth is stable (1.x) and has a Drizzle adapter. It also has a
        hook that runs before a user is created, which is a clean place to
        enforce the approved list by GitHub account ID.
    *   For a portfolio, "I chose the maintained library and can say why"
        is a better story than "I used a beta."
2.  **Use one database driver (`pg`) everywhere, including against Neon.**
    *   The review proposed two drivers: `pg` locally and in CI, and Neon's
        serverless driver in production.
    *   Two drivers means two code paths, and only one of them would be
        tested. With one user, the latency gain doesn't justify that.
    *   Neon's pooled connection works with `pg`.
3.  **Build production with webpack (`next build --webpack`).**
    *   Serwist's Next.js plugin is a webpack plugin, and Next.js 16 builds
        with Turbopack by default.
    *   Development stays on Turbopack, with the service worker turned off.
        Revisit when Serwist's Turbopack support is confirmed for Next 16.
4.  **Do Step 0 before writing any app code.** Three outcomes change code:
    *   check (a), whether one request covers all 9 leagues;
    *   check (c), whether the separate score fields are present;
    *   check (e), how far back the free tier goes.

    The rest of the design already has a fallback for each answer.
5.  **Budget most of your time for curating the seed data.** About 320
    teams, 330 grounds and 40 clubs that moved is the largest manual job in
    version 1. The Wikidata snapshot only drafts it. Start with the 9
    looked-up leagues, then add the 5 manual ones.
6.  **Choose the public name before the first deploy that anyone else
    sees.** The code reads `APP_NAME`, so changing it later is one line.
    The GitHub repo name and the Vercel subdomain are harder to change.

## Where I departed from the review

| Item | The review said | Revision 2 does | Why |
| --- | --- | --- | --- |
| C4 | `node-postgres` locally and in CI, `neon-serverless` on Neon | `node-postgres` everywhere | Removes a code path that only runs in production. Neon's pooled endpoint accepts `pg`. Recorded as Alternative L. |
| C3 | "Production" means `VERCEL_ENV === 'production'` | Production means `VERCEL` is set | Previews are off (C26), so every Vercel build is production. `VERCEL` is the stricter guard for keeping the test sign-in out. |
| C15 | One provider, approved by account ID (library unspecified) | Better Auth, GitHub only, approved by GitHub numeric ID in a hook that runs before the user is created | Auth.js v5 is still a beta (see Recommendation 1). Recorded as Alternative K. |
| C1 | Map six provider statuses to `pending` | Also maps `SUSPENDED` to `pending` | `SUSPENDED` is the eleventh status in the provider's list. A suspended match can resume, and the user can set it to `abandoned` by hand. |

## How each action item was resolved

### Blockers

| ID | Resolution | Where in the design |
| --- | --- | --- |
| C1 | Added the `pending` status, which counts as a match and a ground but no goals. Wrote the full 11-status mapping table; an unknown status fails the lookup as `bad_shape`. Refresh happens when the app opens, at least 3 hours after kickoff, in one `?ids=` request. Only `pending` rows are refreshed, and only status and scores change. | Provider integration: Status mapping, Refreshing pending matches; Stats; CUJ 1 |
| C2 | `/log` is a static page shell; its data comes from `/api/*`, which checks sign-in. Serwist precaches it. Offline entry uses catalog entities only. The outbox sends with `confirmNearDuplicate: true` and keeps entries on 401 or 400. The app calls `navigator.storage.persist()`. Playwright blocks service workers except in the Chromium `offline` project. | Rendering rules; Offline behaviour; file 8 |
| C3 | Test sign-in needs `E2E_TEST_AUTH=1` and no `VERCEL`, and the build fails if both are set. CI sets the flag only on the e2e step and sets `BETTER_AUTH_URL` and a throwaway secret. | Sign-in and security; files 4 and 15 |
| C4 | One `pg` driver. Imports, seeding, attendance creation with the near-duplicate check, and linking a team run in transactions. | Stack; Export and import; file 18 |
| C5 | Added Risks & Mitigations (10 rows, with an exit plan). Goal 11 is now "a multi-user data model." | Risks & Mitigations; Goals |
| C6 | Ran the free-tier and terms checks from public documentation. The results are in Appendix: Verified facts and in decision record 0006. The checks that need a key are Step 0. | Appendix; Build order, step 0; `docs/decisions/0006-provider-findings.md` |

### Major items

| ID | Resolution |
| --- | --- |
| C7 | Removed `lookup_cache`. Recorded as Alternative M. |
| C8 | Next.js 16 with Cache Components. `loadPublicProfile` uses `'use cache'`, `cacheLife('max')` and two tags. Ordinary changes call `revalidateTag(tag, 'max')`; changes that reduce what's public are Server Actions calling `updateTag`. `generateStaticParams` returns the author's handle. |
| C9 | Added `competitions.time_zone` (Brazil `America/Sao_Paulo`). The lookup filters by local date first, then suggests the ground. There is a test for a Brazil kickoff that falls on the next UTC day. |
| C10 | `awarded` means never played. A match that was played and then awarded stays `played`. |
| C11 | Score mapping table by `duration`, using `regularTime`, `extraTime` and `penalties`, with `fullTime` subtraction as the fallback. The research found that `fullTime` includes shootout kicks, so using it directly would have counted shootout kicks as goals. |
| C12 | Demo candidates are built from fixtures by `demo:build`, committed, and checked in CI. `catalog.json` fields are listed. The provider client is in `src/server`, and server modules import `server-only`. |
| C13 | `teams.football_data_team_id` replaces `external_ids`. |
| C14 | Search runs in the browser over `catalog.json` and the user's own entities. Removed the `team_aliases` table and `/api/catalog/search`. Aliases now live in `team-aliases.csv` and go into `catalog.json` only. |
| C15 | GitHub sign-in only, approved by GitHub ID. A handle must be set before the profile can be public. See the departures table. |
| C16 | Wrote out every column, with `[)` ranges and null meaning open-ended. Unique and check rules live in `schema.ts`. The exclusion constraints are in a custom migration. The unique rule applies only to day-precision dates. `played` may have a null score. |
| C17 | Added the API contracts table, Server Actions, shared types, the `AttendanceStore` signatures and the flow for an unlinked team. |
| C18 | Defined the export format. Import matches by catalog ID, then normalized name plus country; skips duplicates; runs in one transaction; and is limited to 4 MB. The round-trip test resets the whole database. |
| C19 | Listed the seed CSV columns. Home grounds come from the curated CSV only. |
| C20 | Wrote the exact CSP, adding `form-action https://github.com` for the sign-in redirect. No nonces. |
| C21 | Test infrastructure: a database per test file from a template; the mock server's failure dates as constants; `db:seed:test`; Playwright's fixed clock; a `server-only` stub; the missing tests; 100% coverage on `stats.ts`. |
| C22 | Listed the dependencies and the missing files: `pg`, `server-only`, `@tailwindcss/postcss`, coverage, ESLint configs, `@types/*`, `vite-tsconfig-paths`, icons, `drizzle/meta`, the update-names route and the global setup files. |
| C23 | Every file is mapped to a build step. Added step 0 (provider checks) and step 11 (deploy). |
| C24 | The map fallback is a second MapLibre style with the Natural Earth land outline. Removed FallbackMap and the equirectangular map. |
| C25 | Removed `/status` and `event_log`. The outbox badge and the pending count are shown in the app. |
| C26 | No preview deployments and no preview databases. Only `main` deploys. |
| C27 | Goals 1–4 are release criteria, each with a measurable check and a named test. |

### Nits

| ID | Resolution |
| --- | --- |
| C28 | Editorial fixes throughout; the document was rewritten rather than patched. |
| C29 | The Championship stays in automatic lookup, because the coverage page lists ELC in the free tier. If Step 0 shows otherwise, it becomes manual-only. |
| C30 | Notes are never published. This is stated in Goals, the Public profile section and the e2e test. |
| C31 | The match list filters by year and competition. Removed the extra stats. |
| C32 | Toned down claims: "a non-exhaustive search found no web tracker"; the cold-start figure is marked unverified; the Cloudflare rejection is "in the author's reading of job ads." |
| C33 | Precision: league counts (9 looked up, 14 in the catalog), file numbers and limits are exact. |
| C34 | Contracts stay in the plan. Algorithm details, such as normalisation and handle rules, are pinned down by tests instead. |

## What the research changed

1.  **The score rule.**
    *   **Finding:** `fullTime` includes shootout kicks (the provider's
        example: fullTime 7–6, after regular time 1–1 and penalties 6–5).
    *   **Effect:** without the C11 fix, a shootout match would have
        counted 13 goals instead of 2.
2.  **The Championship.**
    *   **Finding:** it is in the free tier.
    *   **Effect:** it is no longer conditional.
3.  **Auth.**
    *   **Finding:** Auth.js v5 is still a beta.
    *   **Effect:** the design uses Better Auth.
4.  **Cache invalidation.**
    *   **Finding:** `updateTag` only works in Server Actions.
    *   **Effect:** hiding, deleting and making the profile private are
        Server Actions, not route handlers.
5.  **Service worker.**
    *   **Finding:** Next 16 builds with Turbopack by default, and Serwist
        needs webpack.
    *   **Effect:** production builds use `--webpack`.
6.  **Pending refresh.**
    *   **Finding:** the match list accepts an `ids` filter.
    *   **Effect:** pending matches are refreshed in one request.
7.  **Import limit.**
    *   **Finding:** Vercel accepts request bodies up to 4.5 MB.
    *   **Effect:** import is limited to 4 MB.
8.  **Attribution.**
    *   **Finding:** football-data.org's terms require an attribution line,
        and OpenFreeMap requires credits.
    *   **Effect:** both are on the profile page, the `/sources` page and
        the map.

## What you need to do

| # | Task | When |
| --- | --- | --- |
| 1 | Register for a free football-data.org key | Done |
| 2 | Run the Step 0 checks and fill in Part 2 of decision record 0006 | Done 2026-12-10: `venue` is empty and `dateTo` is exclusive, and both are applied to the design |
| 3 | Create a GitHub OAuth app (callback `/api/auth/callback/github`) and look up your numeric GitHub ID for `ALLOWED_GITHUB_IDS` | Step 4 |
| 4 | Create the Neon project and the Vercel project | Step 11 (you can create them earlier) |
| 5 | Curate the seed CSVs | Step 2 onward |
| 6 | Choose the public name and your handle | Name done: **Hoplog** (address `hoplog.vercel.app`). Handle still open. |
| 7 | Decide on a custom domain | Any time |

## Residual risks accepted

*   **Past seasons on the free tier are unknown.** Manual entry covers any
    gap.
*   **Neon's 100 compute hours a month.** Not expected to be reached with
    one user and pages served from the CDN. Check usage monthly.
*   **Vercel Hobby is for non-commercial use.** Fine while the site earns
    nothing.
*   **There is no account deletion.** It is needed only before sign-up
    opens.
*   **Exact match dates are public** on a public profile. The profile is
    private by default, and each match can be hidden.
