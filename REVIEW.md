# Overnight review log

- **Branch:** `overnight/build-steps` (from `main` at `a422e9a`). Nothing pushed, nothing merged.
- **Plan:** continue the build order in
  [docs/designs/match-attendance-tracker.md](docs/designs/match-attendance-tracker.md),
  one step per commit, each verified with lint, typecheck, unit/db tests and build
  (plus end-to-end tests where the step has them).
- **Out of scope tonight:** step 11 (deploy) needs your accounts; anything needing
  real secrets is tested with mocks or throwaway values only.

Checklist:

1. Step 2b: catalog draft pipeline (Wikidata + football-data.org) and draft CSVs
2. Step 3: time zones, provider status/score mapping, stats with the golden test, `catalog.json`
3. Step 4: sign-in (Better Auth, GitHub, approved list, test-only sign-in)
4. Step 5: manual logging end to end
5. Step 6: lookup, team linking, pending refresh, mock provider
6. Step 7: public profile and map
7. Step 8: demo mode
8. Step 9: offline (Serwist, outbox)
9. Step 10: export/import, README, decision records

---

## Task 1: Step 2b, catalog draft pipeline: DONE (curation by hand still open)

Commit `6b8b303`.

**Files:** `scripts/wikidata-snapshot.ts`, `scripts/draft-seed.ts`, `scripts/catalog/{leagues,wikidata}.ts`,
`data/seed/*.csv`, `data/seed/CURATION.md`, `tests/unit/wikidata.test.ts`,
`tests/unit/catalog-validate.test.ts`, `package.json` (2 scripts), `.gitignore`, design doc build-order row.

- Two-stage pipeline:
  - `pnpm wikidata:snapshot` gathers teams, venues and places. Wikidata responses
    are cached in the git-ignored `data/wikidata/`. Provider responses are cached in
    the git-ignored `.local-fixtures/`.
  - `pnpm seed:draft` writes the CSVs plus a curation checklist.
- **Draft catalog:** 14 leagues, 298 teams, 338 grounds, 892 ground names and
  351 home-ground ranges. All 176 football-data.org teams are linked to a provider ID;
  I checked each pairing.
- **A bug found and fixed while checking the data:** the name matcher gave FC Barcelona
  Espanyol's provider ID. Matching now assigns the best pairs first, across the whole league.

**Results:**
- `lint`, `typecheck` and `build` pass.
- 82 of 82 tests pass, including a new test that `data/seed` passes the seed checks.
- The real catalog seeds into a clean local database in about 1 s.
- Spurs on 2018-03-01 resolve to Wembley Stadium.

**Assumptions and questions:**
- **Curation needed:** `data/seed/CURATION.md` lists 232 items to check by hand.
- **The 5 manual leagues are approximate** (Argentina 25, MLS 31, Liga MX 32,
  Belgium 18, Turkey 16 clubs). Wikidata's current-season items list no teams, so these
  came from "league" statements with no end date. That catches clubs relegated years
  ago; Liga MX's 32 includes old clubs. **Check them against the real tables.**
- **Hand edit:** Wikidata has no record of Spurs at Wembley, so I added the new Wembley
  (Q128468, opened 2007, a separate ground from the old Wembley, Q43279) and the
  2017-05-15 to 2019-04-03 range. Re-running `seed:draft` would overwrite this; it's
  noted at the top of `CURATION.md`.
- **The snapshot was fetched without a contact address in the User-Agent**, to avoid
  sending your details. That's why Wikidata limited the rate. When you re-run it, you
  can set `WIKIDATA_USER_AGENT` with your own contact.
- **Provider data in the repo:** `teams.csv` and `team-aliases.csv` contain
  football-data.org team IDs, names and three-letter codes, which the design needs.
  No raw provider responses are committed.
- **One wrong item to fix:** "Real Madrid (wd-Q2469894)" in the Liga MX list is a
  defunct Mexican club, not the Spanish one. Delete it during curation.

## Task 2: Step 3, time zones, provider mapping, stats and `catalog.json`: DONE

Commit: see `git log` ("Step 3: …").

**Files:** `src/lib/{timezone,football-data,stats,types,catalog-json}.ts`,
`scripts/build-catalog.ts`, `scripts/catalog/catalog-json.ts`,
`tests/golden/edge-cases.json`, 4 new unit test files, `package.json` (`build` now runs
`catalog:build` first), CI (coverage limits), and the design doc's build-order row.

- **Provider mapping:** every row of the status table and the score table has a test.
  - It includes the real Liverpool v PSG shootout response from Step 0.
  - Inconsistent scores (parts larger than the total) become "score unknown", not
    negative numbers.
- **Golden set:** 32 attendances covering every case listed in release criterion 2.
  - Expected totals were worked out by hand first: private 28 matches, 16 grounds,
    64 goals, 3 pending, 3 unknown; public 24, 14, 55, 2, 3.
  - The code matched both on the first run.
- **`catalog.json`:** built from `data/seed` before every `next build`. It's 149 KB
  raw and 35 KB gzipped; the build fails above 300 KB gzipped.

**Results:**
- `lint`, `typecheck` and `build` pass, and the end-to-end smoke test passes (2 of 2).
- 143 of 143 unit and database tests pass.
- Line coverage is 100% on `src/lib` and `src/server`, so `stats.ts` meets its 100% limit.

**Assumptions:**
- `SUSPENDED` maps to `pending`, as the design says.
- A missing `score.duration` is treated as `REGULAR`.
- The `catalog.json` "current" home ground and ground name are the ones in force
  on the build date (UTC).

## Task 3: Step 4, sign-in: DONE

Commit: `e8ab7f3` ("Step 4: sign-in …").

**Files:** `src/server/{auth,auth-policy,require-user}.ts`, `src/lib/auth-client.ts`,
`src/app/api/auth/[...all]/route.ts`, `src/app/signin/{page,sign-in-panel}.tsx`,
`scripts/seed.ts` (`--test`), `playwright.config.ts`, CI (seeds the test user),
`package.json` (`db:seed:test`), `tests/unit/auth-policy.test.ts`,
`tests/e2e/{credentials.ts,sign-in.spec.ts}`.

- **GitHub sign-in through Better Auth.**
  - The GitHub numeric id is stored on the user.
  - Two database hooks refuse anyone whose id isn't in `ALLOWED_GITHUB_IDS`: one when
    the user is created, one when each session is created. So removing an id from the
    list also locks out an existing account at its next sign-in.
  - A refused sign-in lands on `/signin?error=…`, which explains that the site is
    closed and links to `/demo`.
- **Test-only password sign-in.**
  - It's switched on only when `E2E_TEST_AUTH=1` and `VERCEL` is unset.
    `next.config.ts` already fails the build if both are set.
  - Sign-up is disabled, so the only password account is the one `pnpm db:seed:test`
    creates.
- **Guards:** `requireUserForPage` (redirects to `/signin`) and `requireUserForApi`
  (returns 401) are ready for step 5.

**Results:**
- `lint`, `typecheck` and `build` pass.
- 150 of 150 unit and database tests pass.
- End-to-end: 10 of 10 pass, covering the sign-in tests on desktop and mobile.

**A bug I hit, worth knowing about:** `.env.local` contains `E2E_TEST_PASSWORD=`
(empty). Node's `--env-file` loads that as an empty string, so a `??` fallback kept `""`.
The seed hashed the empty password, and sign-in failed. Both places now use `||`.

**Questions:**
- You need to put your GitHub numeric id in `ALLOWED_GITHUB_IDS` (locally and on Vercel).
  Get it from `https://api.github.com/users/sheuc`, in the `id` field.
- `BETTER_AUTH_SECRET`, `GITHUB_CLIENT_ID` and `GITHUB_CLIENT_SECRET` in `.env.local`
  are still blank. I didn't test a real GitHub sign-in; only the test user was tested.
- `/log` doesn't exist yet (task 4), so a successful sign-in currently lands on a 404.

## Task 4: Step 5, manual logging end to end: DONE

Commit: `09ec6c3` ("Step 5: manual logging end to end").

**Files:**
- Server: `src/server/{attendances,actions,http,profile-cache}.ts`, plus additions to
  `src/server/catalog.ts`.
- API routes: `src/app/api/{attendances,attendances/[id],attendances/[id]/update-names,teams,teams/link,teams/[id]/home-ground,grounds,me/entities}`.
- Pages: `src/app/log/*` and `src/app/(app)/{matches,matches/[id],settings}`, plus
  `not-found.tsx`, `manifest.ts` and `icon.svg`.
- Components: `src/components/{AppNav,logging/*,matches/*,settings/*,stats/*}`.
- Stores: `src/stores/{attendance-store,catalog-index,server-store}.ts`.
- Library: `src/lib/{catalog-search,format,handle}.ts`.
- Tests: 4 database test files, 3 unit test files and 1 e2e spec.

- **Saving a match** runs in one transaction. It checks "already logged" and "same two
  teams a day either side", then copies the team names and the ground's official name
  on the match date. The second check can be overridden with "Save anyway".
- **Logging screen:** team and ground search runs in the browser over `catalog.json`
  plus your own teams and grounds.
  - Picking the home team suggests its home ground on that date, from the dated
    history.
  - You can add a new team or ground inline. Grounds take coordinates for now; the
    pin-drop needs the map from step 7.
- **Other pages:**
  - `/matches` has stats and year/competition filters.
  - `/matches/[id]` can edit, hide/show, update names from the catalog, and delete
    (with a confirmation step).
  - `/settings` sets the display name and handle, and makes the profile public or
    private.
  - Hiding, deleting and privacy changes clear the profile cache straight away
    (`updateTag`). Other edits rebuild it in the background (`revalidateTag`).

**Results:**
- `lint`, `typecheck` and `build` are clean.
- 232 of 232 unit and database tests pass, with 94.6% line coverage on `src/lib` and
  `src/server`.
- End-to-end: 16 of 16 pass, three runs in a row.

**Fixed along the way (worth knowing):**
- Better Auth rate-limits sign-in under `next start` (3 tries per 10 s per IP).
  - The parallel e2e sign-ins hit that limit, and the page showed "Wrong email or
    password".
  - Rate limiting is now off only while test sign-in is on (never on Vercel).
  - The sign-in page now says "Too many attempts" on a 429.
- `getSessionUser` created Better Auth before reading the request. During the build
  that logged a default-secret error. It now awaits `headers()` first.
- With Cache Components, Next keeps the previous page in the DOM, hidden. The e2e tests
  therefore look fields up by visible label.
- `db:seed:test` now empties the test user's log and their own teams and grounds, so
  e2e runs start clean.

**Assumptions and questions:**
- Handles: I also refuse a leading or trailing hyphen and `--` (the design only says
  letters, digits and hyphens, 3–30 characters).
- The near-duplicate check counts the same two teams **either way round** within ±1
  day, including the reverse fixture on the same day.
- **On edit:** copied names are refreshed only for what changed. A new team copies its
  name; a new ground or date copies the ground name for that date. Unchanged names keep
  their stored copy, and "Update names" refreshes everything.
- `AttendanceStore` gained `update`, `updateNames`, `catalogEntry` and `competitions`,
  which the edit page and the form needed. `lookup` and `refreshPending` are added in
  step 6.
- `apple-icon.png` and PNG manifest icons are not done; there is only `icon.svg`. I'd
  add proper PNGs with the offline work (step 9) or at deploy.
- `/log` checks sign-in in the browser. Offline handling of that check is step 9.

## Task 5: Step 6, lookup, team linking, pending refresh and the mock provider: DONE

Commit: `14bdd96` ("Step 6: lookup, team linking and pending refresh").

**Files:**
- Server: `src/server/football-data/{client,lookup}.ts`.
- API routes: `src/app/api/{lookup,attendances/refresh-pending,attendances/[id]/refresh}`.
- Components: `src/components/logging/{DateBar,CandidateList,ConfirmMatch,LogScreen}.tsx`
  and `src/components/matches/PendingRefresher.tsx`.
- Stores: `lookup`, `refreshPending` and `refreshFromSource` added.
- Mock provider: `scripts/mock-football-data.ts` and `scripts/mock/football-data-mock.ts`.
- Fixtures: `tests/fixtures/football-data/*`.
- E2E setup: `tests/setup/e2e-global.ts`.
- Tests: 2 e2e specs, plus a database and a unit test file.

- **Lookup** follows the design's steps:
  - one request for D−1 to D+2 (`dateTo` exclusive);
  - keep matches on the local date in the competition's time zone;
  - map teams through the catalog, or teams the user linked;
  - suggest the home ground on the date.

  An unknown provider status fails the whole lookup as `bad_shape`. Every failure
  type is tested with a fake `fetch`.
- **Logging screen** (CUJ 1): it opens on today's matches. Tap a match, check the
  ground, then "Log". The e2e test counts **3 taps** (release criterion 1).
  - A team the catalog doesn't know shows "Link" on the confirm step. The link is
    remembered for later lookups.
  - Failures show the design's message and the manual form, with the date kept.
  - An empty day says "No covered matches on this date."
- **Pending results:** opening `/log` or `/matches` fetches results for pending
  looked-up matches more than 3 hours after kickoff. It changes status and score
  only. "Refresh from source" on the edit page never turns played into awarded.

**Results:**
- `lint`, `typecheck` and `build` are clean.
- 257 of 257 unit and database tests pass, with 95.6% line coverage.
- End-to-end: 31 pass and 1 is skipped by design (linking runs on desktop only), four
  runs in a row.

**Fixed along the way:**
- `/log` stayed on "Loading…" forever if the session check couldn't reach the
  server. Now only a definite "no session" sends you to sign in. Otherwise the
  screen opens, and the API still refuses anyone signed out.
- One flaky run came from desktop and mobile sharing the test user: one project can
  fetch the other's result first. The test now reloads until the result shows.

**Assumptions and questions:**
- **The fixtures are invented** (made-up results for real team IDs around
  2025-03-15). `tests/fixtures/football-data/README.md` says so. Step 8's demo should
  use its own clearly sample data.
- The mock picks a failure by the lookup date D, which is `dateFrom + 1`.
- **Linking a provider team changes the shared catalog row** (`teams.football_data_team_id`),
  as the design implies. It refuses to overwrite an existing link.
  - The seed never clears a link (it only sets IDs from non-empty CSV values). Tidying
    links means a CSV edit or SQL.
  - Linking to a team you created is the safe route for one-off clubs.
- The Playwright global setup runs `pnpm db:seed:test` before each run, so local runs
  start from an empty test log.

## Task 6: Step 7, public profile and map: DONE

Commit: `fb144dd` ("Step 7: public profile and map").

**Files:**
- Profile: `src/server/profile.ts`, `src/lib/profile.ts`, `src/app/u/[handle]/page.tsx`.
- Pages: `src/app/sources/page.tsx` and `src/app/page.tsx` (home).
- Components: `src/components/{map/GroundMap,map/GroundMapLazy,profile/ProfileView}.tsx`.
- Map files: `public/maps/{fallback-style.json,land-110m.geojson}`.
- Changed: `src/server/profile-cache.ts` and `SettingsForm.tsx`.
- Tests: 2 test files and 1 e2e spec.

- **`/u/[handle]`** shows the display name, stats, the map, the ground list (copied
  name, city, country, visits, first visit) and the match list.
  - It never shows notes, email, kickoff times or hidden matches; the tests check
    this.
  - A private profile and an unknown handle show the same "Not found" page.
- **Map:** MapLibre with clustered grounds, loaded only when scrolled into view. It
  falls back to the local Natural Earth outline when OpenFreeMap fails, after 8 s, or
  with `NEXT_PUBLIC_MAP_MODE=outline`. The e2e test blocks OpenFreeMap and checks the
  fallback.
- **Home page:** "Try it" (`/demo`, step 8) and a link to `AUTHOR_HANDLE`'s profile.
  `/sources` credits football-data.org, Wikidata, OpenFreeMap/OSM and Natural Earth.

**Results:**
- `lint`, `typecheck` and `build` are clean.
- 267 of 267 unit and database tests pass, with 95.8% line coverage.
- End-to-end: 33 pass and 3 are skipped by design, four runs in a row.

**Two real cache bugs the e2e tests found, and how I changed the design (please
review):**
1. **`revalidateTag(tag, 'max')` undoes an earlier `updateTag`.** I checked Next 16.5's
   source: it writes `expired = now + 1 year`, which overwrites `updateTag`'s
   `expired = now`.
   - So "hide a match", followed by any edit before the next profile visit, would
     serve the old page, hidden match included, once more.
   - **Change:** ordinary edits now call `revalidateTag(tag, { expire: 0 })`. The next
     profile visit renders fresh instead of getting a stale page while it rebuilds.
     That's one render after each change, cheap for a one-person site.
   - The design said "old page served while the new one builds"; I chose correctness
     over that.
2. **Prefetching the profile from settings** could cache a public page after you made
   the profile private. A prefetch render that started before "Make private" finished
   after it and was stored as fresh.
   - **Change:** that link no longer prefetches.
   - The same race is still possible in principle if a visitor loads your profile at
     the very moment you go private. Fully closing it needs Next to timestamp cache
     entries at render start. Worth knowing; I don't think it's worth more now.

**Other notes and questions:**
- **The status code for a hidden profile is 200, not 404.** With Cache Components, the
  static shell is sent before the page knows the profile is missing. Next adds
  `<meta name="robots" content="noindex">`, which the test checks. Getting a real 404
  would mean giving up the cached shell for `/u/*`.
- **`generateStaticParams` must return at least one value under Cache Components**
  (it's a build error otherwise). Without `AUTHOR_HANDLE` it builds `/u/_`, which can
  never be a handle.
- **The local cache outlives a database reset.** `next start` keeps rendered pages on
  disk, while the test setup resets the database directly, so the profile test first
  switches public→private through the app. This doesn't affect CI (fresh build).
- `land-110m.geojson` is Natural Earth's 1:110m land outline (public domain), with
  properties removed and coordinates rounded to 3 decimals (96 KB). It's only loaded by
  the fallback.
- The profile test runs on desktop only: it switches the shared test user's
  profile.

---

## Task 7: Step 8, demo mode: DONE

Commit: `b65c272` ("Step 8: demo mode").

**Files:**
- Demo: `src/app/demo/page.tsx`, `src/demo/demo-client.tsx`, `src/demo/candidates.json` (generated).
- Store: `src/stores/browser-store.ts` (new), `src/stores/catalog-index.ts` (adds `ground()`).
- Shared rules: `src/lib/duplicates.ts`.
- Build: `scripts/build-demo.ts`, `package.json` (`demo:build`), CI step in `.github/workflows/ci.yml`.
- Fixtures: `tests/fixtures/football-data/demo/{2025-03-15,2025-03-16,2025-03-29}.json` (invented, 14 matches).
- Changed components: `LogScreen.tsx` (`matchHref`, `onSaved` props), `ProfileView.tsx` (`headingLevel` prop).
- Tests: `tests/unit/duplicates.test.ts`, `tests/e2e/demo-mode.spec.ts`.

- **`/demo`** is a static page: the real logging screen and profile view over
  `BrowserStore`, which keeps attendances, the visitor's own teams and grounds, and
  team links in IndexedDB. A banner says the data is made up; "Reset demo" clears it.
- **Sample lookups:** `pnpm demo:build` makes a temporary database, seeds it, runs the
  real `lookupDate` over the demo fixtures through the mock provider in-process, writes
  `candidates.json` and drops the database. Two rebuilds gave the same SHA-1. CI now
  rebuilds it and fails on a diff.
- **Same rules as the server:** validation uses `attendanceInputSchema`, and the
  exact-duplicate and near-duplicate checks moved into `src/lib/duplicates.ts`.

**Results:**
- `lint`, `typecheck` and `build` are clean; `/demo` builds as static (○).
- 271 of 271 unit and database tests pass, with 95.4% line coverage.
- End-to-end: 35 pass and 3 are skipped by design, two full runs. The demo test checks
  that **no request path starts with `/api/`**, that stats update after logging one
  sample match and one manual match, that a reload keeps them, and that reset clears them.

**Assumptions and questions:**
- **The server's duplicate checks are still SQL.** `src/lib/duplicates.ts` restates
  the same rules for the browser; its unit tests pin them, but nothing forces the two
  to stay in step. I didn't refactor the server to share it (out of scope tonight).
- **`BrowserStore` has no unit tests.** `src/stores` is outside the coverage scope, and
  testing IndexedDB in Node would need a new dev dependency (`fake-indexeddb`), which
  I didn't add. The e2e test covers its main paths on Chromium and WebKit.
- **The demo's manual form suggests the team's *current* home ground**, since
  `catalog.json` has no dated history. The sample candidates themselves use dated
  history, because they come from the real lookup.
- **No match pages in the demo:** after saving, the "View it" link is left out rather
  than pointing at `/matches/…`, which needs sign-in. Demo matches can't be edited or
  deleted one at a time; only "Reset demo".
- **One cast:** the JSON import widens score pairs to `number[]`, so `demo-client.tsx`
  casts the file through `unknown` to `DemoCandidates` (commented). CI's rebuild check
  is what guarantees its shape.

---

## Task 8: Step 9, offline (Serwist and the outbox): DONE, with two gaps noted below

Commit: `1012a5e` ("Step 9: offline logging with Serwist and the outbox").

**Files:**
- Worker: `src/app/sw.ts` (new); `next.config.ts` (Serwist wrapper, `no-cache` on `/sw.js`).
- Outbox: `src/lib/outbox.ts` (pure rules), `src/stores/outbox.ts` (IndexedDB), `src/stores/local-db.ts`.
- Changed: `src/stores/server-store.ts`, `src/app/log/log-client.tsx`; new `src/components/logging/OutboxBadge.tsx`.
- Dependencies: `@serwist/next` and `serwist` 9.6.0 as dev dependencies. Both are already listed in
  the design's `package.json` plan; the lockfile diff only adds lines.
- Tests: `tests/unit/outbox.test.ts`, `tests/e2e/offline-queue.spec.ts` (the `offline` project).

- **Service worker** (production build only):
  - Precaches `/log`, the `_next/static` files (52 of them) and `/catalog.json`.
  - Pages are network first, falling back to the last copy after 5 s.
  - `/api/*` and other sites (map tiles) always go to the network.
  - `next.config.ts` wraps the config only in the build phase, so `next dev` (Turbopack) and
    `next start` never see Serwist's webpack hook.
- **Outbox:** a match saved with no connection is checked locally (the same zod schema),
  stored, and sent with `confirmNearDuplicate: true`. Sending happens on page load, on the
  `online` event, and every 60 s, one entry at a time (a Web Lock covers other tabs). The
  answers follow the design's table:
  - 201 or 409 `already_logged` → removed;
  - 401 → kept, "Sign in to send N waiting matches";
  - 400 → marked "needs fixing" with the server's reasons;
  - network error or 5xx → kept.
- **Offline logging screen:**
  - `/log` trusts the last sign-in answer stored in IndexedDB. Only an explicit "signed
    out" closes it.
  - Search uses the cached catalog plus the user's own teams and grounds, saved on each
    online load.
  - The ground suggestion uses the catalog's current home ground.
  - `navigator.storage.persist()` is requested the first time a device sees you signed in.

**Results:**
- `lint`, `typecheck` and `build` are clean.
- 278 of 278 unit and database tests pass, with 95.6% line coverage.
- End-to-end: 36 pass and 3 are skipped by design, three full runs in a row. The offline test:
  1. waits for the worker, then goes offline and reloads `/log`;
  2. logs Everton v Fulham by hand and sees "1 waiting to send";
  3. goes back online and sees "Saved 1 waiting match.";
  4. checks that `/matches` shows the match exactly once.

**Assumptions and questions:**
- **Gap 1: refused outbox entries can only be discarded, not edited.** The design says
  "the user edits or discards it". A refusal should be rare, because the entry is checked
  locally before it's queued. The server would only refuse an unknown team or ground ID, or
  a date in the future by server time. Editing would need the manual form to open
  pre-filled from an outbox entry; I left that out to keep this step contained.
- **Gap 2: `catalog.json` is precached with a content hash** rather than served
  stale-while-revalidate as the design says. It only changes with a deploy, and a deploy
  ships a new worker, so precaching gives the same freshness with no extra request. Say if
  you want the design's rule instead.
- **`/log` itself is served from the precache** (cache first), not network first. It's static
  and the same for every user, and it's replaced when a new build's worker installs, so its
  JavaScript always matches its HTML.
- **Signed-in pages are kept in the `pages` cache** for the offline fallback, as the design
  says. On a shared device, a signed-out person who goes offline could still see the last
  cached `/matches`. That's fine for a one-person site, but worth knowing.
- **No PNG icons yet.** The manifest uses `icon.svg`. iOS home-screen installs want a 180×180
  `apple-touch-icon.png`, which needs an image tool or a designer; I left it for you.
- **No Serwist update prompt:** the worker uses `skipWaiting` and `clientsClaim`, so a new
  build takes over at once. Pages already open keep running their old JavaScript until they
  reload.

---

## Task 9: Step 10, export/import, README and decision records: DONE

Commit: `e67124d` ("Step 10: export and import, README and decision records").

**Files:**
- Server: `src/server/export-import.ts` (new); `src/server/attendances.ts` (exports `scoreColumns`).
- Routes: `src/app/api/export/route.ts`, `src/app/api/import/route.ts`.
- Shared: `src/lib/export-format.ts` (file schema, reminder text).
- Settings: `src/components/settings/BackupSection.tsx`, `src/stores/backup.ts`,
  `src/app/(app)/settings/page.tsx`.
- Docs: `README.md` (rewritten), `docs/decisions/0001`–`0005`.
- Tests: `tests/db/export-import.test.ts` (9), `tests/unit/export-format.test.ts` (4),
  `tests/e2e/export-import.spec.ts`.

- **Export** (`GET /api/export`) downloads `hoplog-export-YYYY-MM-DD.json`: the whole
  log with notes and hidden flags, the user's own teams and grounds, and catalog
  references. Exporting records `last_exported_at`.
- **Import** (`POST /api/import`, 4 MB limit, 413 above it) runs in one transaction and
  returns `{ created, skipped, failed: [{ index, reason }] }`.
  - A catalog ID that's gone falls back to name plus country (the short name counts),
    then to a user-owned copy.
  - Own teams are matched on normalized name plus country, and own grounds on normalized
    name within 100 m, so nothing is duplicated.
  - Matches already in the log are skipped, including approximate dates, which have no
    unique index.
  - A bad row fails on its own, without creating teams or grounds. A database error rolls
    back everything.
- **Settings** has a "Backup" section: "Last export N days ago", amber after 30 days (and
  before the first export), "Download export", and import with per-row failures listed.

**Results:**
- `lint`, `typecheck` and `build` are clean.
- 291 of 291 unit and database tests pass, with 95.6% line coverage (`export-import.ts`
  95%).
- The design's round-trip test passes: export, then import into a freshly seeded
  database. The log and the stats (public and private) come out equal, and importing
  again creates nothing.
- End-to-end: 37 pass and 4 are skipped by design, three full runs in a row.

**Assumptions and questions:**
- **Catalog references carry more than `{ catalogId }`:** team references add name,
  country and kind, and ground references add name, city, country and coordinates. The
  design's fallback ("by name plus country, else a user-owned copy") can't work without
  them.
- **Unknown competition → that row fails**, rather than importing it without a
  competition. Dropping data silently felt worse. Easy to flip if you prefer.
- **Imported matches keep their original `createdAt`**, so ordering and "first visit"
  ties behave as before. They get new IDs: reusing IDs would clash if the same file were
  imported into another account in the same database.
- **The e2e test re-imports only a match it logged itself.** Importing the whole file
  could bring back a match another spec had just deleted, since all specs share one test
  user. On the first try I picked Everton v Fulham for it, which the offline spec also
  uses; its "saved exactly once" count caught that, and I switched to Crystal Palace v
  Wolves.
- **README:** the live URL isn't in it yet, because the site isn't deployed. It points to
  `/demo` instead.

---

## Morning Summary

**Overall: all 9 checklist tasks are DONE; nothing is BLOCKED.** Branch
`overnight/build-steps`, 18 commits on top of `main` (`a422e9a`). One code commit and
one `REVIEW.md` commit per task. **Nothing pushed, nothing merged.**

| # | Task | Status | Code commit |
| --- | --- | --- | --- |
| 1 | Step 2b: catalog draft pipeline | DONE (curation by hand still open) | `6b8b303` |
| 2 | Step 3: pure logic, `catalog.json` | DONE | `030c964` |
| 3 | Step 4: sign-in | DONE | `e8ab7f3` |
| 4 | Step 5: manual logging | DONE | `09ec6c3` |
| 5 | Step 6: lookup, linking, pending refresh, mock provider | DONE | `14bdd96` |
| 6 | Step 7: public profile and map | DONE | `fb144dd` |
| 7 | Step 8: demo mode | DONE | `b65c272` |
| 8 | Step 9: offline (Serwist, outbox) | DONE, two small gaps | `1012a5e` |
| 9 | Step 10: export/import, README, decision records | DONE | `e67124d` |

**Final state of the branch:**
- `lint`, `typecheck` and `build` are clean.
- 291 unit and database tests pass, with 95.6% line coverage (the minimum is 80%).
- 37 end-to-end tests pass and 4 are skipped by design, over three runs in a row.
- The end-to-end projects are desktop Chromium, mobile WebKit, and the offline project
  with the service worker.
- A secrets scan ran before every commit and was clean each time.

**Worth reviewing first (design changes I made):**
1. **Profile cache expiry** (task 6): ordinary edits use `revalidateTag(tag, { expire: 0 })`.
   The design's `'max'` overwrites an earlier `updateTag` and served a hidden match again.
2. **A hidden or unknown profile returns 200 with `noindex`, not 404** (task 6). This is
   a consequence of the Cache Components static shell.
3. **`catalog.json` and `/log` are precached per build** (task 8), rather than
   stale-while-revalidate and network first.
4. **The export's catalog references carry names and coordinates** (task 9), so the
   import fallback can work.

**Not done, or done differently from the design:**
- **Pin-drop ground creation.** Step 5 deferred it to "when the map exists", and step 7
  didn't pick it up. New grounds are still created by typing latitude and longitude.
  This is the biggest functional gap against the design (CUJ 3).
- **Refused outbox entries can only be discarded, not edited** (task 8).
- **Duplicate rules live in two places:** SQL on the server and `src/lib/duplicates.ts`
  in the demo (task 7). Unit tests pin both, but nothing ties them together.
- **No PNG icons** (`apple-icon.png`, manifest PNGs); there is only `icon.svg`.

**Needs you (can't be done unattended):**
- **Curate the catalog:** `data/seed/CURATION.md` lists the items to check by hand.
- **Fill in `.env.local`:** `BETTER_AUTH_SECRET`, `GITHUB_CLIENT_ID`/`SECRET`, your
  numeric GitHub ID in `ALLOWED_GITHUB_IDS`, and the football-data.org key. A real
  GitHub sign-in hasn't been tested; only the test user has.
- **Step 11 (deploy)** is out of scope: the Vercel project, environment variables,
  `AUTHOR_HANDLE`, and the manual checks in the design's Verification Plan.
- **Review and merge** `overnight/build-steps` into `main` when you're happy with it.

---

## Follow-up (2026-12-11, after the overnight session): GitHub sign-in fix

The first real GitHub sign-in failed with `unable_to_create_user`. Better Auth 1.7 also
drops provider-profile fields marked `input: false`, so `githubId` from
`mapProfileToUser` never reached the approved-list check, and every GitHub account was
refused.

- `src/server/auth.ts`: `githubId` is no longer `input: false`, and a new
  `user.update.before` hook refuses any update that carries `githubId`. The ID is set
  once, from GitHub, at account creation.
- `tests/db/auth-hooks.test.ts`: one test runs Better Auth's real profile parsing; it
  fails with the old setting and passes with the fix. Another checks that a later change
  to the ID is refused.
- Lint and typecheck are clean; all 293 unit and database tests pass. Real GitHub sign-in
  was confirmed locally.
