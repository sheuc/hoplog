# Stage 9: Implementation Readiness Test

*   **Target:** `docs/designs/match-attendance-tracker.md`, DetailedRange
    (lines 719–1592). Reviewers read lines 1–718 only to resolve references.
*   **GoldfishContext:** `concepts_brief.md`
*   **Reviewers** (single pass, consolidated run):
    *   `egm-implementation-readiness` (IR), using the
        `implementation-readiness-standard`;
    *   `egm-codebase-details` (CD), using the
        `implementation-readiness-standard`;
    *   `egm-style` (St), with no standard.
*   **Date:** 2026-12-10
*   **Failed reviewers:** none.

| Reviewer | Blocker | Major | Nit | Verdict |
| --- | --- | --- | --- | --- |
| Implementation readiness | 3 | 18 | 15 | **Not ready** |
| Codebase details | 2 | 14 | 8 | **Not ready** |
| Style | 1 | 18 | 47 | Plain tone; most findings are about precision |

**Overall:** the file list is unusually thorough. But three contradictions
would stop the build or its tests, and several contracts are named without
being defined:

*   the database schema;
*   the API request and response shapes;
*   the browser store interface;
*   the export format;
*   the seed file layouts.

An implementer would have to make those decisions themselves.

--------------------------------------------------------------------------------

## 🔴 Blockers

### R-B1: Test-only sign-in can never turn on in the planned end-to-end setup

*   **Raised by:** IR-B3, CD-B1 and St-B1, all three reviewers
    independently.
*   **Lines:** 802–803, 1150–1152, 1567–1569, 1578; also 658–660.
*   **Problem:**
    *   `next build` and `next start` always run with
        `NODE_ENV=production`.
    *   The plan registers the test sign-in only "when not in production,"
        and fails the build if `E2E_TEST_AUTH=1` is set in "a production
        build."
    *   CI builds the app and then runs Playwright against it. So either
        the build check fails CI, or the test sign-in is hidden and every
        signed-in end-to-end test fails.
*   **Fix:**
    *   Define "production" once as `VERCEL_ENV === 'production'`, not
        `NODE_ENV`, and use that in both places.
    *   CI sets `E2E_TEST_AUTH=1` only for `next start`, never for
        `next build`.
    *   Specify what the test sign-in accepts: a fixed email that is in
        `ALLOWED_EMAILS`.
    *   Add a test that the test sign-in is absent when
        `VERCEL_ENV=production`.

### R-B2: The Neon serverless driver can't talk to the CI or local Postgres

*   **Raised by:** IR-B2 and CD-B2.
*   **Lines:** 767, 897–899, 924–929, 1536–1541, 1570–1572; the README
    claim at line 871.
*   **Problem:**
    *   `@neondatabase/serverless` talks to Neon's own HTTP/WebSocket
        endpoint, not to standard Postgres. Migrations, database tests,
        seeding and end-to-end tests against the Postgres container all
        fail.
    *   The plan also doesn't choose between Drizzle's `neon-http` driver,
        which has no transactions, and `neon-serverless`. Import and
        "create with copied names" need transactions.
*   **Fix:**
    *   Add `pg`.
    *   In `src/db/client.ts`, use `drizzle-orm/node-postgres` unless the
        URL is a Neon host, and `drizzle-orm/neon-serverless` (WebSocket
        pool) for Neon.
    *   State which operations run in a transaction.

### R-B3: A match logged at the stadium has no valid status

*   **Raised by:** IR-B1, CD-M4 and St-M10.
*   **Lines:** 1044–1047, 1013–1016, 347–348, CUJ 1.
*   **Problem:**
    *   "Scheduled or in play are kept, with the score left empty," but the
        status list has no matching value, and `played` requires a score.
    *   The status mapping is only given "for example," and `CANCELLED`,
        `TIMED`, `PAUSED`, `EXTRA_TIME` and `PENALTY_SHOOTOUT` are not
        mapped. Yet test 68 asserts "every provider status maps
        correctly."
    *   The plan doesn't say how a match logged before full time gets its
        final score.
*   **Fix:**
    *   Give the full status table for the provider's API.
    *   Add a status for matches not yet finished.
    *   Change the validation and the counting table to match.
    *   Say how the final score arrives.

--------------------------------------------------------------------------------

## 🟡 Majors

| ID | Finding | Raised by | Fix |
| --- | --- | --- | --- |
| R-M1 | **The score mapping may count shootout kicks as goals.** The reviewers recall, unverified, that the API's `fullTime` includes shootout goals (for example the 2022 World Cup final showing as 7–5). The plan leaves the exact fields undecided. | CD-M5, IR-M2, St-M11 | Use `score.regularTime` when present, and `fullTime` only when `duration === 'REGULAR'`. Take `extraTime` and `penalties` directly. Record one sample response for each case. |
| R-M2 | **`awarded` is ambiguous.** | IR-M1 | Define `awarded` as "never played." A match played and then awarded stays `played`. Add a validation rule for whether an awarded match has a score. |
| R-M3 | **The free-tier checks shape the design but aren't a build step.** `btree_gist` on Neon is also unconfirmed. | IR-M3 | Add a "Step 0" that runs the checks and records the results in `docs/decisions/0006-free-tier-findings.md`. Give a fallback for each assumption. |
| R-M4 | **The schema is named but not specified.** Undecided: ID types (the Auth.js adapter expects text IDs), score column names, country format, how date ranges are stored, their end-point rules, what a null `valid_to` means, normalized columns for ground names, and a unique key on `lookup_cache`. | IR-M4, CD-M11, St-M8 | Write a column table for each table, plus the exact constraint SQL. Declare unique and check constraints in `schema.ts`. Create the hand-written migration with `drizzle-kit generate --custom`, so the journal includes it, and list `drizzle/meta/*`. |
| R-M5 | **The lookup steps go in a circle, and there's no column for the competition's time zone.** | IR-M5, CD-N4, St-M12 | Add a `default_time_zone` for each competition. Filter by date first, then suggest the ground. |
| R-M6 | **The cache can be poisoned by failed responses**, matches from other competitions aren't filtered out, and future dates have no rule. | IR-M6 | Only successful, valid responses count as cache hits. Throw away competitions not on the list. *(This finding goes away if the cache is removed; see the Stage 8 report, M1.)* |
| R-M7 | **The flow for a team that isn't linked yet is undefined.** | IR-M7 | Describe the screens, the `/api/teams/link` request and response, and whether a link counts toward the 3-tap goal. |
| R-M8 | **API request and response shapes, and the `AttendanceStore` interface, are missing.** This includes error codes (409 for "already logged"?) and how the near-duplicate warning is returned. | IR-M8, St N18/N24 | Add a table of routes with request, success and error shapes. Give TypeScript signatures for the store. |
| R-M9 | **Demo and offline modes can't reuse server-only logic or data.** `catalog.json` doesn't have the fields they need. The API client holding the key sits outside the folder the lint rule protects. A lint rule can't tell client files apart from server files. | IR-M9, CD-M6, CD-M7, St-M4, St-M13 | Move pure logic to `src/lib/` and put the API client in `src/server/`. Add `import 'server-only'` to server files. List the exact fields in `catalog.json`. *(Stage 8 recommends building the demo candidates ahead of time instead of sharing the whole pipeline.)* |
| R-M10 | **Offline: no service-worker strategy.** A hand-written worker can't know the per-build file names Next.js generates. Creating teams offline is undefined, and so is a queued entry that hits a near-duplicate warning. | IR-M10, CD-M8, St-M16 | Use Serwist, or list each route and how it's cached. State the offline limits. |
| R-M11 | **The service worker clashes with Playwright.** Request interception misses requests the worker handles, and Playwright supports service workers only in Chromium. | CD-M9 | Use `serviceWorkers: 'block'` in every test except the offline one, which runs on Chromium only. |
| R-M12 | **The export and import format is undefined.** Re-importing would duplicate the user's own teams and grounds. Catalog entries without a QID can't be resolved. | IR-M11 | Give the JSON schema, a way to detect duplicate user-created entities, and a fallback way to match catalog entries. |
| R-M13 | **The 5 MB import limit is above Vercel's 4.5 MB request-size cap.** | CD-M10 | Set the limit to 4 MB. |
| R-M14 | **Seed files have no formats and no precedence order.** | IR-M12 | Give CSV headers and JSON shapes, the precedence order (snapshot, then CSV, then overrides), and the Wikidata properties to query. |
| R-M15 | **Public profile caching doesn't work as described.** Drizzle queries can't be tagged automatically; the tag uses a user ID but the page is keyed by handle; Next 15 and 16 behave differently; there's no pre-build, so the first visit after a deploy hits the database; a new handle can stay cached as "not found." | IR-M13, CD-M1, St-M14 | Pin Next 16.x. Use `'use cache'` with `cacheTag()` inside `loadPublicProfile`, then `revalidateTag(tag, 'max')`. Have `generateStaticParams` return the public handles. Revalidate both the old and new handle paths. |
| R-M16 | **The security policy (CSP) is underspecified.** As described it breaks MapLibre's workers and Next.js inline scripts, and using nonces would make every page dynamic. | IR-M14, CD-M2, St-M3 | Give the exact header, with `'unsafe-inline'` scripts, `worker-src blob:` and OpenFreeMap in `connect-src`. Rule out nonces and say why. |
| R-M17 | **Auth.js details are undecided.** No v5 version is pinned. The user ID isn't added to JWT sessions. The adapter can't set a required `handle`. GitHub email verification isn't checked. A second provider fails with `OAuthAccountNotLinked`. `AUTH_TRUST_HOST` is needed in CI. | IR-M15, CD-M3, St N22/N23 | Pin v5. Add the session callbacks and type augmentation. Make `handle` nullable, or set it in `events.createUser`. Define the GitHub verification check. *(Stage 8 recommends a single sign-in provider.)* |
| R-M18 | **The build order doesn't match the tests,** and no step lists its files. | IR-M16, St-M2 | Give each file a step number. Move or split test 69. |
| R-M19 | **Test infrastructure is undefined.** One schema per test file clashes with Drizzle's migration log. The mock server's failure dates are unspecified. CI never seeds the database. There's no way to fix the clock for the 3-tap test. | IR-M17, CD-M12, St-M17 | Use a database per test file built from a template, or truncate between tests. Define the failure dates as constants. Add `db:seed:test` to CI. Fix the clock with Playwright. |
| R-M20 | **Tests are missing** for: a refused sign-in; the venue-name suggestion path; validation rules; handle rules; the outbox; search with accents and aliases; refresh leaving the names unchanged. | IR (test gaps) | Add them. |
| R-M21 | **Missing dependencies and files.** Dependencies: `server-only`, `@tailwindcss/postcss`, `@vitest/coverage-v8`, `eslint-config-next`, `typescript-eslint`, `@types/*`, `pg`, and a path-alias plugin. Files: icons, `tests/fixtures/football-data/*`, `drizzle/meta/*`, the update-names route, global setup files, and the auth types file. `server-only` also needs a stub under Vitest. | IR (allowlist), CD-M13, CD-M14 | Add them, and pin major versions. |
| R-M22 | **No deployment or production migration step.** | IR (deploy), CD-M14 | Add a "Deploy" step: Vercel setup, environment variables, and when `db:migrate` and `db:seed` run against Neon. |
| R-M23 | **Partial records conflict with validation and stats.** | IR-M18 | Define the date stored for approximate dates and the `StatsInput` type. Allow `played` with a null score (counts 0 goals, flagged), or require a score. |
| R-M24 | **Recorded fixtures under `tests/fixtures/` are committed publicly,** but only the demo fixtures are covered by the terms check. | CD-M14, St-M17 | Extend the terms check to all committed responses. |
| R-M25 | **Wording that misleads.** The name change isn't "one line." The CSP wording is ambiguous. The 100% coverage target isn't configured. "Runs locally without any API keys" isn't true. The licence for the seed data is unclear. "Rules Drizzle can't express" is wrong. The cache times have no labels. "Filters by season" is undefined. Some tests can't be checked as written. | St-M1, St-M3, St-M5–M9, St-M15 | Apply the style reviewer's suggested rewrites. |

--------------------------------------------------------------------------------

## 🟢 Nits (summary)

*   **Exact values to write down:**
    *   Name the exact Next.js release to pin.
    *   Change the heading to "Target Files to Create."
    *   Give the exact `Cache-Control` value.
    *   Name the Playwright iPhone device profile.
    *   Give the API's base URL.
    *   List the ignore patterns.
    *   Give the default `APP_NAME` value.
*   **Library and setup details:**
    *   `Service-Worker-Allowed` isn't needed.
    *   `Intl.DateTimeFormat` could replace `@date-fns/tz`.
    *   `normalizeName` needs a map for ø, ß, æ, ł and đ.
    *   Substring search needs `pg_trgm`, or a note that a sequential scan
        is fine.
    *   Name the rate-limit headers (unverified).
    *   The MapLibre stylesheet import is missing.
    *   If WebGL isn't available, show the fallback map.
    *   Match CI's Postgres version to Neon's.
*   **Behaviour to specify:**
    *   `requireUser` returns 401 in API routes but redirects on pages.
        Specify both, plus a wrapper that turns the error into a 401.
    *   Store the copied-name columns.
    *   List the reserved handles in full.
    *   Spell out the handle-generation rule.
    *   Add `AUTHOR_HANDLE` to config.
    *   State `ground_source` for a manual entry that accepts the
        suggestion.
    *   "Not in the future" needs a time zone.
    *   Say whether `dateTo` is inclusive.
    *   Start the demo on a sample date.
*   **Consistency and test precision:**
    *   Pick one term ("unlinked").
    *   Don't use 53a-style numbering.
    *   Use 15 km haversine distance consistently.
    *   Give concrete test values, for example a Buenos Aires kickoff at
        `2024-03-10T00:30Z` resolving to `2024-03-09`.
    *   Add pass criteria to manual checks 1–3.
*   **Leftovers:**
    *   Drop claims about how readers behave ("employers read these").
    *   Account deletion has no matching task in the plan. Confirm it's
        intentionally deferred.

--------------------------------------------------------------------------------

## Claims checked and found accurate (CD)

*   `btree_gist` is needed for the exclusion constraint.
*   MapLibre clusters points without a plugin.
*   `@photostructure/tz-lookup` and `idb` are real and suitable.
*   `app/manifest.ts` is supported.
*   Credentials sign-in requires JWT sessions.
*   iOS Safari has no Background Sync.
*   The `X-Auth-Token` header and the `/v4/matches` endpoint are correct.
*   The free competition codes are correct: PL, ELC, PD, BL1, SA, FL1, DED,
    PPL and BSA.
*   Wikidata is CC0, and Natural Earth is public domain.
*   The equirectangular projection needs no library.
*   The Wikidata Query Service requires a User-Agent.
*   MLS Cup Round One goes straight to penalties.
