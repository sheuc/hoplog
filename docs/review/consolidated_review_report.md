# Consolidated Review Report: Web Match-Attendance Tracker

*   **Target:** `docs/designs/match-attendance-tracker.md`, status Proposed
    (1,592 lines)
*   **Mode:** consolidated, all stages run without stopping (5 → 6 → 7 → 8 →
    9)
*   **Date:** 2026-12-10
*   **GoldfishContext:** `concepts_brief.md`
*   **Reviewers run:** 11, all completed. None failed.

**Stage reports:**

| Stage | Report | Reviewers |
| --- | --- | --- |
| 5 | [zoom_out_report.md](zoom_out_report.md) | Zoom Out, Inventive Catalyst |
| 6 | [comprehension_report.md](comprehension_report.md) | Comprehension |
| 7 | [critic_report.md](critic_report.md) | Design, Structural, Style |
| 8 | [intermediate_zoom_out_report.md](intermediate_zoom_out_report.md) | Zoom Out |
| 9 | [implementation_readiness_report.md](implementation_readiness_report.md) | Implementation Readiness, Codebase Details, Style |

--------------------------------------------------------------------------------

## Overall verdict

**Not ready to implement. The architecture holds up.**

Every stage approved the core decisions:

*   looking a match up when it's logged, not a nightly sync;
*   each attendance keeping its own copy of the match details;
*   one shared, pure stats module with a golden test;
*   Postgres refusing overlapping home-ground date ranges;
*   public pages built ahead of time;
*   export as the backup;
*   builds and tests that need no API keys.

What blocks it falls into three groups:

1.  **Two flows that don't work as written:**
    *   logging a match at the stadium, before it has finished;
    *   opening the logging screen offline.
2.  **Two contradictions in the test setup that would break CI on the first
    day:**
    *   the switch that turns on the test-only sign-in;
    *   the Neon-only database driver.
3.  **Missing material:**
    *   a Risks section;
    *   the results of the free-tier checks;
    *   the contracts an implementer needs (schema, API shapes, export
        format).

**A tension to manage when fixing.** Stage 8 warns that applying every
proposed fix would bolt a second system onto a one-user, $0 project. Stage 9
wants more specification. These are compatible if you:

*   **write down contracts:** schema, API shapes, file formats;
*   **cut machinery:** the cache, the event log, the status page, the second
    sign-in provider, preview databases, the second map renderer.

The action items below follow Stage 8's simpler form wherever stages
disagreed.

--------------------------------------------------------------------------------

## Prioritised action items

### 🔴 Blockers: fix before implementation starts

| ID | Action | Why |
| --- | --- | --- |
| **C1** | **Add a `pending` status for matches logged before they finish.** Map the provider's "scheduled," "timed," "in play," "paused," "extra time" and "penalty shootout" statuses to it. A pending match counts as a match and a ground, but its goals don't count. When the match list opens, refresh looked-up pending matches that kicked off more than about 3 hours ago, by match ID. A match where the user typed the score becomes `played` and is never refreshed automatically. Write the full provider-status table, with unknown statuses treated as failures. | CUJ 1, the main journey, has no valid status to save and no way to get its final score. Raised by 6 reviewers across 4 stages. |
| **C2** | **Make `/log` a static page shell (a third rendering rule).** The API checks sign-in, and the browser loads the user's own teams and grounds. Use Serwist for the service worker. Offline entry uses existing catalog teams and grounds only; creating new ones needs a connection. Queued entries are sent with `confirmNearDuplicate=true`. Entries are kept when the server says the user isn't signed in (401). Call `navigator.storage.persist()`. In Playwright, block service workers everywhere except the offline test, which runs on Chromium. | The logging screen can't open with no signal, which is CUJ 2. Raised by 8 reviewers across 5 stages. |
| **C3** | **Define "production" as `VERCEL_ENV === 'production'`,** not `NODE_ENV`. Allow test sign-in only when `E2E_TEST_AUTH=1` and `VERCEL` is unset. CI sets the flag for `next start` only. Add `AUTH_TRUST_HOST=true` and a throwaway `AUTH_SECRET` in CI. | As written, either the build fails in CI or every signed-in end-to-end test fails. On Vercel previews, the test sign-in could also be exposed. Raised by 3 Stage 9 reviewers independently, and twice in Stage 7. |
| **C4** | **Choose the database driver by environment.** Use `drizzle-orm/node-postgres` (with `pg`) locally and in CI, and `drizzle-orm/neon-serverless` (WebSocket pool) on Neon. State which operations run in a transaction. | The Neon-only driver can't connect to the CI Postgres container, so database tests, seeding and end-to-end tests can't run. |
| **C5** | **Add a short `## Risks & Mitigations` table** of about 8 rows, collecting what's already in the design, mostly marked "accepted." Rows: free-plan limits; provider outage or terms change; Neon's restore window; exact dates shown publicly; Vercel's non-commercial terms; no account deletion while the author is the only user; the test sign-in; an exit plan for each service. Reword goal 11 to "the data model is multi-user." | The feature-spec standard requires this section. Don't use it to add new mitigations. |
| **C6** | **Run the free-tier and terms checks, and record the results in `docs/decisions/0006-free-tier-findings.md`.** Also confirm: whether `fullTime` includes shootout goals; the single-match endpoint; `btree_gist` on Neon; Neon's and Vercel's limits; whether recorded responses may be committed (in `tests/fixtures/` and the demo). Then delete the branches that turn out unnecessary. | Several branches of the design hedge on these answers. Committed responses may count as republishing provider data. Every Zoom Out pass and Stage 9 call this a gate. |

### 🟡 Major: fix in the next revision of the design

| ID | Action |
| --- | --- |
| **C7** | **Remove `lookup_cache`.** Fetch on every lookup, and refresh by `source_match_id`. That also closes "refresh can't fetch corrections," the cache-poisoning risk and the overlapping-key problem, and leaves `/status` with no data. |
| **C8** | **Public profile.** Pin Next 16.x. Wrap `loadPublicProfile` in `'use cache'` with `cacheTag('profile:'+userId)`, and use `revalidateTag(tag, 'max')` for ordinary changes. Changes that reduce what's public (hiding a match, going private, changing handle) expire the page immediately. `generateStaticParams` returns the public handles at build time, or an empty list if the database can't be reached. Add "hide, then load, then it's gone" to `public-profile.spec.ts`. |
| **C9** | **Time zones.** Add a `default_time_zone` per competition, with Brazil as `America/Sao_Paulo`. Filter by local date first, then suggest the ground for the chosen date. |
| **C10** | **`awarded` means never played.** A match played and then awarded stays `played`, with the score from the pitch. A refresh never changes `played` to `awarded`. |
| **C11** | **Score mapping.** Use `score.regularTime` when present, and `fullTime` only for regular-duration matches. Take `extraTime` and `penalties` directly. Add recorded responses for extra time and for a shootout. |
| **C12** | **Demo and offline data.** Build the demo candidates at build time with the real server code; `BrowserStore.lookup` reads that JSON. List the exact fields in `catalog.json`, adding each team's current `home_ground_id` and each ground's time zone. Move the API client to `src/server/` and add `import 'server-only'`. Don't share the whole lookup pipeline. |
| **C13** | **Replace `external_ids`** with a unique `teams.football_data_team_id` column, and rewrite line 306 to say where each kind of ID lives. |
| **C14** | **One search path.** Search runs in the browser over `catalog.json` plus the user's own teams and grounds. Remove `/api/catalog/search`, the server's `searchCatalog` and the `team_aliases` table. Ground nicknames go in the seed files. |
| **C15** | **One sign-in provider (GitHub) in version 1,** approved by account ID. Pin Auth.js v5. Add the JWT and session callbacks that put `user.id` on the session, plus the type augmentation. `handle` starts empty, and the user must choose one before the profile can go public. The second provider moves to Future Improvements. |
| **C16** | **Write out the schema.** Give a column table for each table: ID types, score columns, country format, range columns with half-open `[)` bounds, and null `valid_to` meaning "still current." Declare unique and check constraints in `schema.ts`. Create the hand-written migration with `drizzle-kit generate --custom`. Apply the hard unique rule only when the exact day is known. An approximate date is stored as the first day of its period plus a precision. Allow `played` with a null score, counting 0 goals and flagged. |
| **C17** | **API contracts.** Add a table of routes with their request, success and error shapes (409 for "already logged," and how the near-duplicate warning is returned). Give TypeScript signatures for `AttendanceStore`. Describe the flow for a team that isn't linked yet. |
| **C18** | **Export and import.** Give the JSON schema, a way to detect duplicate user-created entities, and matching by Wikidata QID, falling back to name plus country. The round-trip test resets the whole database. Set the import limit to 4 MB. Optionally, show "last export N days ago" in settings. |
| **C19** | **Seed pipeline.** Give CSV headers and JSON shapes, and list the Wikidata properties to query. Home-ground ranges come only from the hand-curated CSV; Wikidata is used once, to draft it. Estimate the row count. |
| **C20** | **Exact CSP header:** `script-src 'self' 'unsafe-inline'`; `worker-src 'self' blob:`; `connect-src 'self' https://tiles.openfreemap.org`; `img-src 'self' data: blob:`; `style-src 'self' 'unsafe-inline'`. No nonces, because they would make every page dynamic. |
| **C21** | **Test infrastructure.** Use a database per test file built from a migrated template, or truncate between tests. Define the mock server's failure dates as constants. Add `db:seed:test` to CI. Fix the clock in Playwright. Stub `server-only` under Vitest. Add the missing tests (refused sign-in, validation, handle rules, outbox, search, refresh leaving names unchanged). Configure 100% coverage for `stats.ts`. |
| **C22** | **Complete the list of dependencies and files.** Dependencies: `pg`, `server-only`, `@tailwindcss/postcss`, `@vitest/coverage-v8`, `eslint-config-next`, `typescript-eslint`, `@types/*`, and a path-alias plugin. Files: icons, `tests/fixtures/football-data/*`, `drizzle/meta/*`, the update-names route, global setup files, and the auth types file. Pin the main major versions. |
| **C23** | **Build order and deployment.** Give each file a step number; move or split test 69. Add Step 0 (the checks, C6) and a final deploy step: Vercel setup, environment variables, and when `db:migrate` and `db:seed` run against Neon. Download an export before running migrations in production. |
| **C24** | **Map fallback inside MapLibre:** a Natural Earth GeoJSON style that needs no tiles, used for `MAP_MODE=outline` and on tile errors or no WebGL. Remove `FallbackMap`, `equirectangular.ts` and the custom grouping. |
| **C25** | **Remove `/status`** and the "nothing can fail unattended" claim. Show the outbox count in the app, and the count of unlinked teams in settings. Don't add `event_log`. |
| **C26** | **Turn off Vercel preview deployments, or run them with no database.** No Neon branch per pull request. |
| **C27** | **Goals.** Goals 1–4 are release criteria; 5–12 are in scope but don't block release. Make goals 1 and 2 measurable: how taps are counted, and at least 30 matches including at least one of each listed case. |

### 🟢 Nits: editorial and small fixes

| ID | Action |
| --- | --- |
| **C28** | **Editorial:**<br>• remove the "option B" label;<br>• define the ground rule where it's first used;<br>• remove the drafting notes;<br>• fix the heading levels (add an Appendix);<br>• align the diagram after C7, C13, C14 and C25;<br>• link the brief at its first mention;<br>• add URLs to Additional Resources;<br>• rename "one request per day";<br>• re-wrap long lines and fix the diagram border. |
| **C29** | **Championship:** say "14 leagues (13 if `ELC` is dropped)." If the free tier doesn't cover it, it stays in the catalog as manual-only. |
| **C30** | **Privacy:** list the public profile's fields, and never publish `notes`. |
| **C31** | **Scope:** filter the match list by year, not season. Drop "countries" and "grounds per competition" from the stats, or add them to the golden test. |
| **C32** | **Calibrate absolute or unsourced claims:**<br>• "costs $0" is a constraint;<br>• the competitor search wasn't exhaustive;<br>• "the stack employers name most often" is the author's own reading of job ads;<br>• mark each figure from memory "(unverified)";<br>• "nothing typed is lost" should say what actually happens. |
| **C33** | **Plan precision:**<br>• one term, "unlinked";<br>• no 53a-style numbering;<br>• 15 km haversine distance;<br>• concrete test values;<br>• pass criteria for the manual checks;<br>• the reserved-handle list in full;<br>• `requireUser` behaviour for pages and API routes;<br>• the demo starts on a sample date. |
| **C34** | **Implementation-plan detail:** keep contracts in the plan, and move algorithm-level rules (normalisation steps, timers) into tests. |

### Proposals considered and rejected (per Stage 8)

*   A smarter cache keyed on when data was fetched.
*   A server fallback that serves stale data, and keeping a copy of the
    day's matches on the phone.
*   A lookup pipeline shared between server and browser, behind an
    interface.
*   A four-step chain for choosing a time zone.
*   Two "awarded" statuses, or a `was_played` flag.
*   `event_log`.
*   A check that public pages finished rebuilding.
*   Automatic off-site backups.
*   IDs generated on the phone, "ground to be confirmed" placeholders, and
    idempotency keys.
*   `grounds.merged_into_id` and `teams.merged_into_id`.
*   A `ground_aliases` table.
*   Approximate dates stored as start and end dates.
*   A policy for linking several sign-in providers.
*   Sign-in on preview deployments.
*   A parallel set of invented test fixtures, before the terms have been
    read.

The ID-key point is contested. Stage 9 (codebase details, N8) argues an
idempotency key prevents a false "duplicate" when a response is lost. Stage 8
argues the unique rule already turns a resend into "already logged," which the
outbox treats as success. **Recommendation:** follow Stage 8, because the
outcome for the user is the same.

--------------------------------------------------------------------------------

## Traceability matrix

Raw finding IDs, by stage:

*   **S5-ZO** and **S5-IC:** Stage 5, Zoom Out and Inventive Catalyst.
*   **S6:** Stage 6, Comprehension.
*   **S7-D**, **S7-S** and **S7-St:** Stage 7, Design, Structural and Style.
*   **S8:** Stage 8, Intermediate Zoom Out.
*   **S9-IR**, **S9-CD** and **S9-St:** Stage 9, Implementation Readiness,
    Codebase Details and Style.

| Item | Raw findings |
| --- | --- |
| C1 | S5-IC-F1, S6-#1, S7-D-M1, S8-B1, S9-IR-B1, S9-CD-M4, S9-St-M10 |
| C2 | S5-ZO-M3, S5-IC-F3, S5-IC-F2 (rejected part), S6-#6, S6-#9, S7-D-B1, S7-D-N1, S8-B2, S9-IR-M10, S9-CD-M8, S9-CD-M9, S9-St-M16 |
| C3 | S7-D-M13, S7-St-M8, S8-M9 (part), S9-IR-B3, S9-CD-B1, S9-CD-M3 (`AUTH_TRUST_HOST`), S9-St-B1 |
| C4 | S9-IR-B2, S9-CD-B2 |
| C5 | S7-S-B1, S7-D-M11, S8-M10 |
| C6 | S5-ZO-M8, S7-D-M9, S8-M11, S9-IR-M3, S9-CD-M14 (licence), S9-St-M17 |
| C7 | S5-ZO-M1, S5-ZO Nit 7, S5-IC-F2, S6-#2, S6-#13, S7-D-M4, S8-M1, S9-IR-M6 |
| C8 | S5-ZO-M4, S5-IC-F6, S6-#4, S7-D-M3, S8-M5, S9-IR-M13, S9-CD-M1, S9-St-M14 |
| C9 | S5-ZO Nit 1, S6-#5, S7-D-M5, S7-S-M4, S7-St-M12, S8-M4, S9-IR-M5, S9-CD-N4, S9-St-M12 |
| C10 | S6-#7, S7-D-M2, S7-S-M5, S7-St-M13, S8-M3, S9-IR-M1 |
| C11 | S7-D-M1 (scores), S9-IR-M2, S9-CD-M5, S9-St-M11 |
| C12 | S5-ZO-M2, S5-ZO Nit 4, S5-IC-F4, S6-#3, S8-M2, S9-IR-M9, S9-CD-M6, S9-CD-M7, S9-St-M4, S9-St-M13 |
| C13 | S5-ZO-M6, S7-D-N2, S7-St-M3, S8-M7 |
| C14 | S5-ZO-M7, S6-#15, S8 Nit 3, S9-CD-N3 |
| C15 | S7-D-M12, S8-M8, S8 Nit 7, S9-IR-M15, S9-CD-M3, S9-St N22/N23 |
| C16 | S5-ZO Nit 2/3, S5-IC-F7, S6-#11, S7-D-M6, S8 Nit 1/2, S9-IR-M4, S9-IR-M18, S9-CD-M11, S9-CD-N8, S9-St-M8 |
| C17 | S9-IR-M7, S9-IR-M8, S9-St N18/N24/N26 |
| C18 | S5-IC-F5, S7-D-M7, S8 Nit 5/6, S9-IR-M11, S9-CD-M10 |
| C19 | S7-D-M10, S8 Nit 4, S9-IR-M12, S9-St N39/N40 |
| C20 | S9-IR-M14, S9-CD-M2, S9-St-M3 |
| C21 | S9-IR-M17, S9-IR (test gaps), S9-CD-M9, S9-CD-M12, S9-CD-M13 (Vitest stub), S9-St-M5, S9-St-M17 |
| C22 | S9-IR (allowlist), S9-CD-M13, S9-CD-M14 |
| C23 | S9-IR-M16, S9-IR (deploy), S9-CD-M14 (migrations), S9-St-M2 |
| C24 | S5-ZO-M5, S9-CD N7 (WebGL) |
| C25 | S5-ZO Nit 7, S7-D-M8, S7-St-M14, S8-M6 |
| C26 | S7-D-N6, S7-St-M9, S8-M9, S9-CD-N6 |
| C27 | S7-St-M6, S7-St-M7, S7-S Nit 10 |
| C28 | S5-ZO Nit 5, S6-#8, S6-#14, S6-#16, S7-S-M1–M3, S7-S Nits 1–8, S7-St-M1, S7-St-M2, S7-St-M4, S7-St Nits 6/13–16/20 |
| C29 | S6-#10, S7-D-N4, S7-S Nit 9, S7-St-M5, S9-St N11 |
| C30 | S7-D-N5, S8 Nit 7 |
| C31 | S8 Nit 8, S9-IR-M18 (part), S9-St-M15 |
| C32 | S7-St-M10, S7-St-M15, S7-St Nits 1–5/7–12/17/21, S9-St-M1, S9-St-M6, S9-St-M7 |
| C33 | S6-#12, S9-IR Nits, S9-CD N1/N2/N5/N7, S9-St N1–N47 (remainder) |
| C34 | S5-ZO Nit 6, S8 Nit 8 |
