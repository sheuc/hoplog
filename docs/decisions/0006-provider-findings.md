# 0006: Provider and free-tier findings

*   **Status:** Part 1 checked from public documentation on 2026-12-10.
    Part 2 (Step 0, live API checks) completed on 2026-12-10.
*   **Used by:** the Technical Plan in
    [match-attendance-tracker.md](../designs/match-attendance-tracker.md)

## Part 1: Checked from documentation (2026-12-10)

### football-data.org v4

| Question | Finding | Source |
| --- | --- | --- |
| Which competitions does the free tier cover? | 12: CL, PL, ELC, PD, BL1, SA, FL1, DED, PPL, BSA, WC, EC. **The Championship (ELC) is included.** | https://www.football-data.org/coverage |
| Limits | 10 calls a minute. Scores and schedules are delayed. | https://www.football-data.org/pricing |
| Match statuses | SCHEDULED, TIMED, IN_PLAY, PAUSED, EXTRA_TIME, PENALTY_SHOOTOUT, FINISHED, SUSPENDED, POSTPONED, CANCELLED, AWARDED | https://docs.football-data.org/general/v4/lookup_tables.html |
| Score fields | `duration` is REGULAR, EXTRA_TIME or PENALTY_SHOOTOUT. `fullTime` **includes** extra-time goals and shootout kicks: the docs' example has fullTime 7–6, regularTime 1–1, extraTime 0–0, penalties 6–5. | https://docs.football-data.org/general/v4/overtime.html |
| Match list filters | `ids`, `date`, `dateFrom` + `dateTo` (they must be used together; `dateTo` is inclusive), `status`, `competitions` (comma-separated codes) | https://docs.football-data.org/general/v4/match.html |
| Single match | `GET /v4/matches/{id}` | same |
| Venue | `venue` is a plain string on the match | same |
| Auth header | `X-Auth-Token` | same |
| Attribution | "Football data provided by the Football-Data.org API" | https://api.football-data.org/register (terms dated 2018) |
| Caching or storage rules | None found in the terms | same |
| Past seasons on the free tier | **Not stated** | pricing page |

### Hosting and libraries

| Question | Finding | Source |
| --- | --- | --- |
| Neon free plan | 100 compute hours a month per project; 1 GB of storage per project; 10 branches | https://neon.com/faqs/free-plan-limits-and-quotas |
| `btree_gist` on Neon | Supported | https://neon.com/docs/extensions/btree_gist |
| Vercel request body limit | 4.5 MB | https://vercel.com/docs/functions/limitations |
| Vercel Hobby logs and duration | Runtime logs are kept for 1 hour. Functions can run for up to 300 s. | https://vercel.com/docs/plans/hobby |
| Next.js 16 cache tags | `cacheTag` needs `'use cache'` and `cacheComponents`. `revalidateTag(tag, 'max')` serves the old page while rebuilding. `updateTag` clears immediately, and only works in Server Actions. | https://nextjs.org/docs/app/api-reference/functions/revalidateTag |
| Auth.js v5 | Still a beta. Maintained by the Better Auth team since 2025-09-22. | https://github.com/nextauthjs/next-auth/discussions/13252 |
| Better Auth | Stable 1.x. Has a Drizzle adapter, a GitHub provider (needs `user:email`), and a database hook that runs before a user is created and can refuse it. | https://www.better-auth.com/docs/authentication/github |
| OpenFreeMap | No API keys, no limits, commercial use allowed | https://openfreemap.org |
| Serwist with Next.js 16 | Next.js 16 builds with Turbopack by default. Serwist's main plugin needs webpack (`next build --webpack`). Its Turbopack support was not confirmed. | https://serwist.pages.dev/docs/next/turbo |

## Part 2: Step 0 checks against the live API (2026-12-10)

Run from the author's machine with a free key. The raw responses were kept
outside the project and are not committed.

| # | Check | Result | Effect on the design |
| --- | --- | --- | --- |
| a | One `/v4/matches` request with 9 competition codes over 3 days | **Pass.** 72 matches across all 9 leagues (ELC 11, PL 9, PD 8, BL1 8, DED 8, FL1 8, SA 7, BSA 7, PPL 6). | One request per lookup; no per-competition fallback |
| b | `venue` is filled in | **Fail.** Missing from list responses, and `null` on `GET /v4/matches/{id}`. | Ground suggestion uses home-ground history only. Removed `provider_venue` from `ground_source`. |
| c | Separate score fields on extra-time and shootout matches | **Pass for shootouts.** Liverpool v PSG (CL, 2025-03-11): fullTime 1–5, regularTime 0–1, extraTime 0–0, penalties 1–4. Atlético v Real Madrid (2025-03-12): fullTime 3–4, regularTime 1–0, extraTime 0–0, penalties 2–4. `fullTime` is the sum of the three. Regular-time matches carry only `fullTime` and `halfTime`. No extra-time-only match was sampled. | Score table confirmed as written |
| d | `GET /v4/matches?ids=a,b,c,d` | **Pass.** Returned the 4 requested matches. | Pending refresh uses one `?ids=` request |
| e | How far back the free tier goes | Premier League: 2024-08-16 served; 2024-05-19, 2023-11-25, 2021-11-27 and 2016-11-26 return **403** ("restricted… check your subscription"). Brazil: April 2025 served; April 2024 returns 403. So the current and previous two European seasons, and the current and previous Brazilian season. | 403 maps to `not_available`. The window moves each season, so it isn't hard-coded. |
| f | Largest date range | **10 days.** Longer ranges return 400 "Specified period must not exceed 10 days." | The lookup uses 3 days |
| g | Not planned: is `dateTo` inclusive? | **No, on `/v4/matches`.** `dateFrom=dateTo` returns nothing, and 28th–30th returns the 28th and 29th only. On `/v4/competitions/{code}/matches` it is inclusive. This contradicts the docs. | The lookup window is `dateFrom=D−1&dateTo=D+2`. The mock server copies this behaviour. |

Other observations:

*   The response's `filters.permission` is `TIER_ONE`.
*   The `X-Authenticated-Client` header names the account the key is
    registered to.
*   About 9 requests a minute remain after each call, matching the
    10-a-minute limit.

## Decision

*   Use football-data.org v4 as the only provider.
*   Look up the 9 league codes listed in check (a).
*   Keep the Championship in automatic lookup, because the coverage page
    lists it in the free tier.
*   Commit no recorded responses. Fixtures are written by hand in the
    provider's format.
