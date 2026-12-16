# Hoplog: Web Match-Attendance Tracker

*   **Author:** Chester Sheu
*   **Status:** Proposed. Revision 2, after the EGM review. Step 0 (the
    provider checks) passed on 2026-12-10. Ready to build.
*   **Date:** 2026-12-10
*   **Brief:** [concepts_brief.md](../review/concepts_brief.md)
*   **Review record:**
    *   [consolidated_review_report.md](../review/consolidated_review_report.md)
    *   [review_resolution_report.md](../review/review_resolution_report.md)

--------------------------------------------------------------------------------

## Overview

**Hoplog** (decided 2026-12-10) is a website where a football fan logs the matches they attended in person. From
those logs it builds a list and map of the grounds (stadiums) the fan has
visited, basic stats (matches, grounds, goals in matches attended), and a
profile page the fan can choose to share as a link.

Version 1 has one real user, the author. Sign-in uses GitHub, and only
approved GitHub accounts can sign in. Visitors can try the logging flow in a
demo mode that keeps everything in their own browser. The site must run on
free plans ($0 a month), and it is built to be shown to employers hiring for
full-stack roles.

When the user logs a match in a covered league, the site looks it up from
football-data.org's free tier at that moment and copies the details into the
user's own record. There is no scheduled sync. Every other match is entered by
hand, using teams and grounds picked from a curated catalog.

## The Problem

**For the author as a fan.** People who visit many grounds ("groundhoppers")
keep their history in spreadsheets, notebooks or mobile apps. Existing
trackers, such as Futbology, are mobile-only. A non-exhaustive search on
2026-12-06 found no web-based tracker. A website suits two jobs a phone does
poorly:

1.  **Filling in years of past matches**, which is easier with a keyboard and
    a large screen.
2.  **Sharing your record.** A web link opens for anyone without installing
    an app.

The phone is still where a match gets logged on the day, often with poor
signal at the stadium. So the site has to work on a phone, and logging has to
work with no connection.

**For the author as a job seeker.** A portfolio project for full-stack roles
needs backend and frontend work on a problem with edge cases from real
matches. This problem has them:

*   grounds that are renamed, rebuilt or replaced;
*   clubs that play somewhere else for a season;
*   matches that are abandoned, postponed or awarded;
*   kickoffs that fall on a different date in UTC;
*   a data source that has limits, delays scores and covers only some
    leagues.

The main risk for a full-stack portfolio is building many features to a
shallow depth. This design goes deep in one place on each side:

*   **Backend:** the match and ground records, the lookup and how it handles
    failures, and duplicate prevention. These are covered by an edge-case
    test set.
*   **Frontend:** the phone logging flow, which also works offline, and the
    ground map.

**Proposed solution in brief.**

*   The user's own log is the source of truth.
*   The outside API only fills in fields when a match is logged, and later
    fills in the final score of a match logged before it finished.
*   Public pages are built ahead of time, so they load even when the database
    is asleep.
*   Anything the API doesn't cover is entered by hand from curated team and
    ground lists.

## Goals

### Release criteria (goals 1–4 must pass before version 1 ships)

1.  **Fast logging.**
    *   The setup: the logging screen is open, today's date is selected, and
        a covered match is in the list.
    *   Logging that match with the suggested ground takes **at most 3 taps
        or clicks**: tap the match, then tap "Log." A tap means one click or
        tap action, with no typing.
    *   If the lookup fails, the screen switches to the manual form and
        keeps the chosen date.
2.  **Correct stats on edge cases.**
    *   An automated test runs over a fixture set of **at least 30
        attendances**. It checks the expected match, ground and goal
        counts, which are worked out by hand.
    *   The set includes at least one of each:
        *   pending, played, abandoned, postponed, cancelled and awarded;
        *   extra time;
        *   a penalty shootout;
        *   an unknown score;
        *   an approximate date;
        *   a renamed ground;
        *   a temporary home ground;
        *   a shared ground;
        *   a hidden match.
3.  **Correct grounds over time.**
    *   A Tottenham home match on 2018-03-01 is suggested at (new) Wembley,
        not at Tottenham's current stadium.
    *   Changing a team's current home ground changes no logged match.
4.  **Try it without an account.** A signed-out visitor logs two matches in
    demo mode. The browser sends **no** requests to `/api/*`.

### Scope (in version 1 but not release-blocking)

5.  **Automatic lookup** for the 9 free-tier leagues on football-data.org:
    *   Premier League and Championship (England);
    *   La Liga (Spain);
    *   Bundesliga (Germany);
    *   Serie A (Italy);
    *   Ligue 1 (France);
    *   Eredivisie (Netherlands);
    *   Primeira Liga (Portugal);
    *   Série A (Brazil).
6.  **Manual entry** for everything else:
    *   Argentina, MLS, Liga MX, Belgium and Turkey;
    *   seasons the free tier doesn't serve;
    *   grounds not yet in the catalog.

    Teams and grounds are picked from lists, not typed freely.
7.  **Final scores fill in by themselves.** A match logged before it
    finished is shown as pending. Its result is fetched the next time the
    user opens the app, at least 3 hours after kickoff.
8.  **A ground list and a map** of every ground visited. Nearby grounds are
    grouped on the map.
9.  **A shareable public profile.**
    *   It is off until the user turns it on.
    *   Each match can be hidden.
    *   Notes are never shown.
    *   It is built ahead of time, so it loads without the database.
10. **No dependency on the data provider after logging.** Each match stores
    its own copy of the details.
11. **A multi-user data model.** Every user-owned row has a user ID.
    Opening sign-up later is listed under Future Improvements.
12. **CI and a repeatable build.**
    *   Tests run on every push, without any API keys or repository
        secrets.
    *   The README explains the data flow and links the decision records.

### Added after version 1 was built (2026-12-11)

13. **Insights, badges and league ground checklists** on a signed-in
    `/stats` page, with a year in review at `/stats/<year>`. Badges, league
    progress and teams seen also show on the public profile and in demo
    mode. See [Insights, badges and checklists](#insights-badges-and-checklists)
    and [0007](../decisions/0007-solo-features.md).
14. **Ratings** (1–5) on each match, and an opt-in **check-in** that marks a
    match logged within 1.5 km of the ground.
15. **A grounds page** with a private **wishlist** of grounds to visit.
16. **Ground lists, journey lines, a home-fan visitor map, a matchday heat
    map with streaks, a shareable card, spreadsheet import and the home
    club's next fixtures.** See
    [Lists, journeys, matchdays and fixtures](#lists-journeys-matchdays-and-fixtures)
    and [0008](../decisions/0008-map-site-features.md).

## Non-Goals

*   **Open sign-up.** Version 1 has one sign-in provider (GitHub) and an
    approved list.
*   **Cups, European competitions and international matches.** The data
    model allows them, but the lookup and catalog don't cover them yet.
*   **Friends, a feed, leaderboards.** (Badges were added on 2026-12-11; see
    [0007](../decisions/0007-solo-features.md).)
*   **Push notifications, a native app.** (A browser-location check-in was
    added on 2026-12-11.)
*   **Players seen, goalscorers and lineups.** The free provider tier doesn't
    have them.
*   **Match photos.** Storage would break the $0 budget.
*   **Live scores, and any match data shown outside the logging flow.**
*   **Scheduled jobs of any kind.**
*   **A second fixtures API.**
*   **A page for browsing fixtures or results.** The public sees only a
    user's own attended matches.
*   **Club crests and stadium photos.**
*   **Vercel preview deployments.** Only `main` deploys.
*   **Any paid service.** A custom domain is undecided (see Open Questions).

## Open Questions

These don't block building. Each has a defined default.

*   **Custom domain.** Is about $10 a year an allowed exception to the $0
    budget?
    *   **Default:** use the free `*.vercel.app` subdomain.

--------------------------------------------------------------------------------

## Critical User Journeys (CUJs)

### CUJ 1: Log a match at the stadium

*   **Given**: the author is signed in on their phone, with the site
    installed to the home screen, at a Premier League match.
*   **When**:
    1.  They open the site. The logging screen shows today's matches.
    2.  They tap the match.
    3.  They check the suggested ground and tap "Log."
*   **Then**:
    *   The match is saved as **pending**, with no score, because it hasn't
        finished.
    *   It counts as a match and a ground, but no goals yet.
    *   The next time they open the site, at least 3 hours after kickoff, the
        site fetches the result. The match becomes **played**, with the final
        score.
    *   If the profile is public, its page is rebuilt in the background.

### CUJ 2: Log a match with no signal

*   **Given**: the author has opened the site at least once before, so the
    logging screen and the catalog are cached on the phone. The phone now
    has no connection.
*   **When**: they open the site, and the lookup fails because they are
    offline.
*   **Then**:
    1.  The screen says "No connection, enter the match by hand" and shows
        the manual form with today's date.
    2.  They pick both teams and the ground from the cached catalog, and
        enter a score if they know it.
    3.  The match is kept on the phone with a "1 waiting to send" badge.
    4.  The next time the site is open with a connection, the match is sent
        and the badge clears.

### CUJ 3: Fill in an old match by hand

*   **Given**: the author is on a laptop. The match is Boca Juniors vs River
    Plate on 2015-05-03, which isn't in a looked-up league.
*   **When**: they choose "Add manually," then:
    1.  type "boca" and pick Boca Juniors;
    2.  type "river" and pick River Plate;
    3.  accept the suggested ground (La Bombonera);
    4.  enter the score.
*   **Then**: the match is saved with source `manual`. If a ground isn't in
    the catalog, they create it by dropping a pin on the map. Creating a
    ground needs a connection.

### CUJ 4: A visitor views the public profile

*   **Given**: the author's profile is public, and one match is hidden.
*   **When**: a signed-out visitor opens `/u/<handle>`.
*   **Then**:
    *   The page is served from the CDN with no database call.
    *   It shows stats, the ground list and the map.
    *   The hidden match is neither shown nor counted.
    *   Notes are never shown.

### CUJ 5: A visitor tries demo mode

*   **Given**: a signed-out visitor on the home page.
*   **When**: they click "Try it." Demo mode opens on a sample date. They log
    one sample match and one match by hand.
*   **Then**:
    *   Stats and the map update.
    *   Everything is stored in the visitor's browser.
    *   No request reaches `/api/*`.

### CUJ 6: The author hides a match

*   **Given**: the profile is public.
*   **When**: the author hides a match on its edit page.
*   **Then**: the next request for `/u/<handle>` doesn't show it. The page
    cache is cleared immediately, rather than serving the old version while
    the new one builds.

--------------------------------------------------------------------------------

## Technical Plan (Architecture)

### Stack

*   **Next.js 16** (App Router, with Cache Components on), **React 19** and
    **TypeScript**, hosted on Vercel's Hobby plan. Only `main` deploys.
*   **Postgres on Neon's free plan.**
    *   The app connects with the standard `pg` driver, through Drizzle's
        `node-postgres` adapter.
    *   Production uses Neon's pooled connection string. CI and local runs
        use a Postgres 17 container.
    *   One driver everywhere, so there is no Neon-specific code path.
*   **Drizzle ORM** for queries and migrations.
*   **Better Auth** (stable 1.x) for GitHub sign-in, with its Drizzle
    adapter.
*   **MapLibre GL JS** with OpenFreeMap tiles, and a no-tiles fallback style.
*   **Serwist** for the service worker. Its Next.js plugin needs the webpack
    build, so production builds run `next build --webpack`. Development
    keeps Turbopack, with the service worker turned off.
*   **Tailwind CSS 4**, **zod 4**, **idb** (a small IndexedDB wrapper) and
    **@photostructure/tz-lookup** (works out a time zone from coordinates,
    offline).
*   **Vitest** for unit and database tests, and **Playwright** for
    end-to-end tests.

### Rendering rules

Pages are rendered in exactly three ways:

1.  **Public, built ahead of time:** `/`, `/demo`, `/sources` and
    `/u/[handle]`.
    *   They are served from Vercel's CDN.
    *   `/u/[handle]` is refreshed through cache tags (see
        [Public profile](#public-profile)).
2.  **The static logging page:** `/log`.
    *   It is built ahead of time, and it is the same for every user. It
        holds no user data.
    *   In the browser it loads the user's data from `/api/*`, which checks
        sign-in.
    *   The service worker caches it for offline use.
3.  **Signed-in pages rendered on each request:** `/matches`,
    `/matches/[id]` and `/settings`.
    *   They read the session on the server, inside a `<Suspense>`
        boundary, as Cache Components requires.
    *   Changes from these pages go through Server Actions.

### Components and data flow

```text
 BROWSER (phone or laptop)
 +----------------------------------------------------------------------+
 |  /log (static shell)          /demo (static)       /matches etc.     |
 |      |                           |                 (per request,     |
 |      v                           v                  Server Actions)  |
 |  AttendanceStore interface                                           |
 |    ServerStore --> /api/*        BrowserStore --> IndexedDB only     |
 |      | offline? --> outbox (IndexedDB) --> sent when back online     |
 |  Catalog search: /catalog.json + user's own entities (IndexedDB)     |
 |  Service worker (Serwist): precaches /log, assets, catalog.json      |
 +------|---------------------------------------------------------------+
        | HTTPS
 +------v------------------------ VERCEL --------------------------------+
 |  CDN: /, /demo, /sources, /u/[handle], /catalog.json, /log           |
 |  Route handlers /api/*: lookup, attendances, refresh-pending,        |
 |    refresh, update-names, teams, grounds, teams/link, me/entities,   |
 |    export, import, auth (Better Auth)                                |
 |  Server Actions: hide, delete, profile settings (clear cache now)    |
 |  src/server: lookup service, attendances service, profile loader     |
 |  src/lib (shared, pure): stats, normalizeName, time zones,           |
 |    provider status and score mapping                                 |
 +------|-----------------------------|----------------------------------+
        | HTTPS (X-Auth-Token)        | SQL (pg)
        v                             v
  football-data.org v4          NEON POSTGRES
  (free tier)                   user, session, account, verification,
                                competitions, teams, grounds,
                                ground_names, team_home_grounds,
                                attendances

 Build time (Vercel): db:migrate -> db:seed -> next build --webpack
 Developer machine only: wikidata:snapshot -> draft CSVs -> curated by hand
```

### Data model

All IDs are `text`.

*   **Catalog IDs** are stable across re-seeds:
    *   `wd-<QID>` for entries with a Wikidata item, for example
        `wd-Q18741`;
    *   `cu-<slug>` for curated entries without one.
*   **User-created rows** and **attendances** get a UUID from
    `crypto.randomUUID()`.
*   **Date ranges** are two `date` columns, read as the half-open range
    `[valid_from, valid_to)`. A null `valid_from` means "since it opened (or
    unknown)." A null `valid_to` means "still current."

#### `user`, `session`, `account`, `verification` (Better Auth)

*   **Generated by:** Better Auth's schema generator.
*   **Extra fields on `user`:**

| Column | Type | Null | Notes |
| --- | --- | --- | --- |
| `github_id` | text | yes, unique | Set from the GitHub profile at sign-up. Checked against the approved list. |
| `handle` | text | yes, unique | Chosen by the user. Lower-case letters, digits and hyphens, 3–30 characters, not in `RESERVED_HANDLES`. **Must be set before the profile can be public.** |
| `profile_public` | boolean | no, default false | |
| `last_exported_at` | timestamptz | yes | Drives the "last export N days ago" reminder. |

#### `competitions`

| Column | Type | Null | Notes |
| --- | --- | --- | --- |
| `id` | text | PK | For example `eng-1`, `bra-1`. |
| `name` | text | no | |
| `country_code` | text | no | ISO 3166-1 alpha-2, or ISO 3166-2 for UK nations (`GB-ENG`). |
| `type` | enum `league, cup, continental, international, friendly` | no | Version 1 only seeds `league`. |
| `tier` | smallint | yes | |
| `time_zone` | text | no | IANA zone used to work out a match's local date during lookup. Brazil uses `America/Sao_Paulo`. |
| `football_data_code` | text | yes, unique | `PL`, `ELC`, `PD`, `BL1`, `SA`, `FL1`, `DED`, `PPL`, `BSA`. |

#### `teams`

| Column | Type | Null | Notes |
| --- | --- | --- | --- |
| `id` | text | PK | |
| `name` | text | no | |
| `short_name` | text | yes | |
| `country_code` | text | no | |
| `kind` | enum `club, national` | no | |
| `wikidata_qid` | text | yes, unique | |
| `football_data_team_id` | integer | yes, unique | The only place a provider team ID is stored. |
| `created_by_user_id` | text, FK `user`, on delete cascade | yes | Null for catalog teams. |
| `created_at` | timestamptz | no | |

#### `grounds`

| Column | Type | Null | Notes |
| --- | --- | --- | --- |
| `id` | text | PK | |
| `latitude`, `longitude` | double precision | no | |
| `city` | text | yes | |
| `country_code` | text | no | |
| `time_zone` | text | no | Worked out from the coordinates when created. |
| `opened_on`, `closed_on` | date | yes | |
| `wikidata_qid` | text | yes, unique | |
| `created_by_user_id` | text, FK `user`, cascade | yes | |

**The ground rule:** a ground is a physical stadium.

*   A rename, such as a new sponsor's name, keeps the same ground.
*   A new stadium, or a full rebuild on the same site (old and new Wembley),
    is a new ground.
*   A temporary home is its own ground.

#### `ground_names`

| Column | Type | Null | Notes |
| --- | --- | --- | --- |
| `id` | text | PK | |
| `ground_id` | text, FK `grounds`, cascade | no | |
| `name` | text | no | |
| `normalized_name` | text | no | `normalizeName(name)`, indexed. |
| `valid_from`, `valid_to` | date | yes | |
| `is_alias` | boolean | no, default false | A nickname, such as "La Bombonera." |

*   **Constraint:** `EXCLUDE USING gist (ground_id WITH =, daterange(valid_from, valid_to, '[)') WITH &&) WHERE (NOT is_alias)`.
    *   A ground can't have two official names at the same time.
    *   Aliases can overlap.

#### `team_home_grounds`

| Column | Type | Null | Notes |
| --- | --- | --- | --- |
| `id` | text | PK | |
| `team_id` | text, FK `teams`, cascade | no | |
| `ground_id` | text, FK `grounds`, restrict | no | |
| `valid_from`, `valid_to` | date | yes | |

*   **Constraint:** `EXCLUDE USING gist (team_id WITH =, daterange(valid_from, valid_to, '[)') WITH &&)`.
    *   A team can't have two home grounds at once.
    *   Clubs that share a ground are fine, because the rule is per team.
*   **Use:** this table only **suggests** a ground. A logged match always
    stores its own.

#### `attendances`

| Column | Type | Null | Notes |
| --- | --- | --- | --- |
| `id` | text | PK | |
| `user_id` | text, FK `user`, cascade | no | |
| `home_team_id`, `away_team_id` | text, FK `teams`, restrict | no | |
| `ground_id` | text, FK `grounds`, restrict | no | |
| `home_team_name`, `away_team_name`, `ground_name` | text | no | Names as they were when logged. Pages show these. |
| `competition_id` | text, FK `competitions` | yes | |
| `stage_label` | text | yes | For example "Play-off final." |
| `local_date` | date | no | For an approximate date, the first day of the month or year. |
| `date_precision` | enum `day, month, year` | no, default `day` | |
| `kickoff_utc` | timestamptz | yes | |
| `status` | enum `pending, played, abandoned, postponed, cancelled, awarded` | no | `awarded` means **never played**. A match that was played and then awarded stays `played`, with the score from the pitch. |
| `home_rt`, `away_rt` | smallint | yes | Score after 90 minutes. For `abandoned`, the score when it stopped. |
| `home_et`, `away_et` | smallint | yes | Goals scored **in** extra time only. |
| `home_pen`, `away_pen` | smallint | yes | Shootout kicks scored. Never counted as goals. |
| `source` | enum `lookup, manual` | no | |
| `source_match_id` | integer | yes | The football-data.org match ID. |
| `ground_source` | enum `home_ground_history, user` | no | `user` whenever the user picked or changed the ground. |
| `hidden` | boolean | no, default false | |
| `notes` | text | yes | Never shown publicly. |
| `rating` | smallint | yes | The user's 1–5 rating. Shown publicly. |
| `checked_in` | boolean | no, default false | The browser reported a position within 1.5 km of the ground when the match was logged. Self-attested. Only with `date_precision = 'day'`. |
| `created_at`, `updated_at` | timestamptz | no | |

**Constraints on `attendances`:**

*   **Unique:** (`user_id`, `local_date`, `home_team_id`, `away_team_id`)
    `WHERE date_precision = 'day'`.
*   **Checks:**
    *   the home team is not the away team;
    *   every score is 0 or more;
    *   each score pair is either fully set or fully null;
    *   scores may only be set when `status` is `played` or `abandoned`;
    *   extra-time and shootout pairs need the regular-time pair;
    *   `rating` is null or 1 to 5;
    *   `checked_in` needs an exact date.

#### `competition_teams`, `wishlist_grounds` and the user's home

*   **`competition_teams`** (`competition_id`, `team_id`, `season`), primary
    key on the pair: each catalog league's current clubs, from
    `data/seed/competition-teams.csv`. Each seed replaces a league's list
    wholesale. Only the ground checklists read it.
*   **`wishlist_grounds`** (`user_id`, `ground_id`, `created_at`), primary
    key on the pair, cascading from both: grounds the user wants to visit.
    Private.
*   **`user.home_latitude`, `user.home_longitude`:** private, both or
    neither, rounded to 2 decimal places (about 1 km). Only the signed-in
    stats page reads them, for distance travelled.
*   **`user.home_team_id`, `user.home_city`:** private, each optional, set
    by the user in settings and never worked out from the log. The team is
    a catalog team or one of the user's own (set to null if it is deleted);
    the city is 1 to 60 characters. Only the overview page shows them.

#### `collections` and `collection_grounds`

*   **`collections`** (`id`, `user_id`, `name`, `deadline`, `created_at`),
    cascading from the user: the user's own ground lists. The name is 1 to
    60 characters and unique per user, ignoring case. `deadline` is an
    optional `date`. At most 50 per user, checked by the server. Private.
*   **`collection_grounds`** (`collection_id`, `ground_id`, `created_at`),
    primary key on the pair, cascading from both. At most 300 grounds per
    list. A ground is one the user can see: a catalog ground or their own.
*   Progress (how many visited, when the list was completed, whether the
    deadline was met) is worked out when shown, from the first counted
    visit to each ground.

**Where Drizzle stops:** unique, check and foreign-key rules are declared in
`src/db/schema.ts`. The `btree_gist` extension and the two exclusion
constraints live in one hand-written migration, created with
`drizzle-kit generate --custom`.

**Transactions:** these each run in one transaction:

*   creating an attendance, together with its near-duplicate check;
*   linking a provider team;
*   seeding;
*   an import.

Every other write is a single statement.

### Provider integration (football-data.org v4)

#### Lookup request

*   `GET /v4/matches?dateFrom=<D−1>&dateTo=<D+2>&competitions=PL,ELC,PD,BL1,SA,FL1,DED,PPL,BSA`,
    with the header `X-Auth-Token`. `D` is the local date the user chose.
    Step 0 confirmed that one request returns all 9 leagues.
*   **`dateTo` is exclusive on this endpoint.** The docs say it's
    inclusive, but Step 0 showed otherwise:
    *   `dateFrom=X&dateTo=X` returns nothing;
    *   a range of the 28th to the 30th returns the 28th and 29th only.

    So `dateTo` is D+2 to cover the UTC days D−1, D and D+1. (The
    `/v4/competitions/{code}/matches` endpoint does treat `dateTo` as
    inclusive. The app doesn't use it.)
*   **Range limit:** the API refuses ranges over 10 days with a 400. The
    lookup uses 3.
*   **Seasons served:** the current and previous two European seasons
    (2024-25 onward as of 2026-12), and the current and previous Brazilian
    season (2025 onward). Older dates return 403, which the lookup reports
    as `not_available`. The window moves forward each season, so the app
    doesn't hard-code it.

#### Lookup steps

1.  **Filter by date.** Keep matches whose `utcDate`, converted to the
    competition's `time_zone`, falls on `D`.
2.  **Map the status and score** using the tables below.
3.  **Map the teams** through `teams.football_data_team_id`. A team with no
    match is returned as **unlinked**, with the provider's name.
4.  **Suggest a ground** from the home team's `team_home_grounds` row
    containing `D`, or make no suggestion. The provider's `venue` field is
    always empty on the free tier (Step 0), so it isn't read.
5.  **Return** the candidates grouped by competition. Nothing is stored.

#### Failure types

The browser always gets a usable answer:

| Failure | Cause | What the user sees |
| --- | --- | --- |
| `timeout` | No response within 5 s | "Lookup timed out, enter the match by hand" |
| `rate_limited` | HTTP 429 | "Too many lookups, try again in a minute or enter by hand" |
| `not_available` | HTTP 403 (for example, a season outside the free tier) | "Automatic lookup isn't available for this date, enter by hand" |
| `http_error` | Any other non-2xx response | "Lookup failed, enter by hand" |
| `bad_shape` | The response fails the zod schema, or has an unknown status | "Lookup failed, enter by hand" |
| `offline` | The browser has no connection; detected in the browser | "No connection, enter by hand" |

**An empty list is not a failure.** It shows "No covered matches on this
date" and a link to manual entry.

#### Status mapping

| Provider status | Site status |
| --- | --- |
| `SCHEDULED`, `TIMED`, `IN_PLAY`, `PAUSED`, `EXTRA_TIME`, `PENALTY_SHOOTOUT`, `SUSPENDED` | `pending` |
| `FINISHED` | `played` |
| `POSTPONED` | `postponed` |
| `CANCELLED` | `cancelled` |
| `AWARDED` | `awarded` |
| Anything else | The whole lookup fails as `bad_shape` |

`SUSPENDED` stays `pending`, because suspended matches can resume. If a match
never resumes, the user sets it to `abandoned` by hand.

#### Score mapping

This follows the [provider's documentation on
scores](https://docs.football-data.org/general/v4/overtime.html).
`score.fullTime` **includes** extra-time goals and shootout kicks.

| `score.duration` | Regular time | Extra time | Shootout |
| --- | --- | --- | --- |
| `REGULAR` | `regularTime` if present, else `fullTime` | null | null |
| `EXTRA_TIME` | `regularTime` if present, else `fullTime − extraTime` | `extraTime` | null |
| `PENALTY_SHOOTOUT` | `regularTime` if present, else `fullTime − extraTime − penalties` | `extraTime` | `penalties` |

Scores are only copied when the site status is `played`.

#### Refreshing pending matches

*   **When it runs:** when the logging screen or the match list opens while
    online, the browser calls `POST /api/attendances/refresh-pending`.
*   **What it fetches:** the server selects the user's `pending` attendances
    where `source = lookup` and `kickoff_utc` is more than 3 hours ago. It
    fetches them in one request with `GET /v4/matches?ids=<id,id,…>`.
*   **What it changes:** only status and scores. It never changes the
    ground, the copied names or `hidden`.
*   **What it never touches:** rows that aren't `pending`. A match the user
    has already edited is never refreshed automatically.
*   **Why 3 hours:** the free tier's scores are delayed. A match still
    pending stays pending until a later visit.
*   **Manual refresh:** "Refresh from source" on a match's edit page calls
    `GET /v4/matches/{id}`. It also applies the mapping above, except that it
    never changes `played` to `awarded`.

### Manual entry and the catalog

*   **What's in the catalog:** the 14 leagues' current teams, their grounds
    (with dated names and aliases), each team's dated home grounds, and the
    competitions.
*   **Where it comes from:**
    1.  A Wikidata snapshot drafts the CSV files once.
    2.  The author curates those files by hand.
    3.  The seed script loads only the curated CSVs.
*   **Expected size:** about 320 teams and 330 grounds, about 360
    home-ground ranges (about 40 of them for clubs that moved), and about 50
    alias rows.
*   **What happens to a bad seed:** a curated row that breaks an exclusion
    rule fails the seed with the row named. There is no separate
    conflict-report step.
*   **`/catalog.json`:** generated from the same CSVs at build time, and
    cached by the service worker. It holds:
    *   teams, each with ID, names, normalized aliases, current
        `homeGroundId` and `footballDataTeamId`;
    *   grounds, each with ID, current name, normalized aliases, city,
        country, coordinates and time zone;
    *   competitions.

    It has no date history, because offline logging happens on match day,
    when the current ground is the right suggestion.
*   **Search:** search runs in the browser only, over `catalog.json` plus the
    user's own teams and grounds from `GET /api/me/entities`, which are cached
    in IndexedDB.
    *   Prefix matches come first, then substring matches, up to 20 results.
    *   Matching uses `normalizeName`, which lower-cases, removes accents,
        maps letters such as ı, ø, ß, æ and ł to plain Latin, and turns
        punctuation into spaces.
*   **Ground suggestion in manual entry:**
    *   **Online:** `GET /api/teams/{id}/home-ground?date=` uses the dated
        history.
    *   **Offline:** uses the team's current `homeGroundId` from the catalog.
*   **Creating teams and grounds:** this needs a connection. A ground is
    created by dropping a pin on the map. The server works out its time zone
    from the coordinates.
*   **An unlinked provider team:**
    1.  On the candidate, tap "Link team."
    2.  Pick the catalog team.
    3.  The browser calls `POST /api/teams/link`, and the candidate can then
        be logged.

    This is a one-off per team, so it is outside the 3-tap goal.
*   **The Championship:** confirmed in the free tier by Step 0, so it
    has automatic lookup like the other eight.

### Stats

*   `computeStats(rows, { view: 'private' | 'public' })` in `src/lib/stats.ts`
    is pure. The server, the profile page and demo mode all use it.
*   Stats are worked out when they're shown, never stored in the database.
*   The public view leaves out hidden rows.

| Status | Counts as a match and a ground | Goals |
| --- | --- | --- |
| `played` | Yes | Regular time plus extra time. Own goals are part of the score. Shootout kicks are never goals. If the score is unknown, 0 goals, and the match counts toward "score unknown." |
| `abandoned` | Yes | The score when the match stopped. |
| `pending` | Yes | None yet. Counts toward "results pending." |
| `postponed`, `cancelled`, `awarded` | No | None |

**Outputs:**

*   matches;
*   distinct grounds;
*   goals;
*   the number of matches with a pending result;
*   the number of matches with an unknown score.

### Insights, badges and checklists

All pure functions in `src/lib`, worked out when shown and never stored, so
the stats page, the public profile and demo mode agree. They take the same
rows as the stats; the public view has already dropped hidden ones.

*   **Counting rules.** A match counts as for the stats (played, abandoned,
    pending). A result needs a `played` match with a known score; it is the
    score after extra time, and a shootout is a draw. Abandoned matches add
    their goals but no result.
*   **Insights** (`insights.ts`): countries, teams seen with won, drawn,
    lost and goals, competitions, years with new grounds, home wins, draws
    and away wins, 0–0s, average goals, biggest win (by margin, then
    goals), most goals, best and average rating, check-ins, most visited
    ground. With a home location, round-trip distance and the furthest
    ground; the public view never gets a home location.
*   **Badges** (`badges.ts`): ladders for matches (1–500), grounds (5–200),
    countries (2–20) and goals (50–1000), and one-offs: 7+ goals, a 0–0,
    extra time, a shootout, an abandoned match, two matches on one exact
    date, 10 visits to one ground, 3 countries in a calendar year, a
    check-in, and a complete league checklist. Each is dated by the match
    that earned it, walking the log oldest first. Pages show earned badges,
    the next step of each ladder, and the unearned one-offs.
*   **League checklists** (`checklists.ts`): each catalog league's current
    clubs' home grounds on today's date, one line per ground (shared grounds
    once), ticked off by any counted match there, whoever played. The server
    builds the lists from `competition_teams`; demo mode from
    `catalog.json`, which carries each league's `teamIds` and `season`.
*   **Year in review** (`year-review.ts`): one calendar year, with grounds
    new that year, the busiest month, first and last match, and badges
    first earned that year.
*   **On this day:** exact-date matches on today's day and month in earlier
    years, on `/matches` and `/stats`.

### Lists, journeys, matchdays and fixtures

Added on 2026-12-11; see [0008](../decisions/0008-map-site-features.md).
All of it is private and signed-in only, except where noted.

*   **Ground lists** (`/grounds`, "Your lists"): make a list, add grounds,
    set an optional deadline. Each card shows "N of M", a progress bar and
    the deadline's status: days left, met, late (completed after it) or
    missed.
*   **Journey lines** (`/grounds` map): with a home location set,
    great-circle lines (`greatCircle` in `src/lib/geo.ts`) from home to each
    visited ground, weighted by visits. Not on the public profile, since
    they would show where home is.
*   **The map explorer** (`/grounds`, added 2026-12-15): the grounds map
    with controls around it, all worked out in the browser by
    `src/lib/map-explorer.ts` from the counted matches the page sends.
    *   **Journey facts:** grounds, matches, countries, new grounds (when a
        year or the timeline narrows the period) and, with a home location,
        the farthest ground and the distance travelled there and back.
    *   **Filters:** a year and a country (as stored, so England and Wales
        are separate).
    *   **Timeline:** "Grounds up to <year>" as a slider, and a Play button
        that steps through the years once, about one a second.
    *   **Show:** lines from home, and visited countries shaded.
    *   **On the map:** the farthest ground in rose, outside any cluster;
        popups with the place, first and last visit and distance from home;
        and a map key (open on wide screens, closed on phones).
*   **Home-fan visitor map** (`/grounds`, "Visitors"): with a home club set,
    the counted matches where it was the home team, grouped by the visiting
    club. A table gives each visitor's matches and the home club's
    won/drawn/lost against them. Lines run from each visitor's home ground
    on the match date (from `team_home_grounds`) to the ground used.
*   **Matchday calendar and streaks** (`/stats`, `/stats/<year>`): a
    server-drawn SVG grid of the year's matchdays, shaded by matches that
    day, and the longest and current runs of consecutive weeks (Monday to
    Sunday) with a match. Only matches with a known day count. The current
    run counts if it includes this week or last week.
*   **Shareable card** (`/stats`, `/stats/<year>`): the totals drawn on a
    canvas, 1080 × 1080 or 1080 × 1920. "Save picture" downloads a PNG;
    "Share…" appears where the browser can share files. Nothing is
    uploaded.
*   **Spreadsheet import** (`/import`, linked from settings and the match
    list): the browser reads pasted rows (tab, comma or semicolon separated,
    with or without a header), up to 500 at a time. Dates may be ISO,
    day-first, month-first or with month names; when the order is unclear
    the user picks it. Team names are matched to the catalog in the browser,
    and the user confirms any it is unsure of. The server places each row at
    the home team's ground on that date and logs it as a manual match. Rows
    already logged, near-duplicates and rows with no known ground are
    reported and left out. "Undo import" deletes the rows just created.
*   **Next fixtures** (overview): with a home club linked to a provider
    team, the club's next 5 scheduled matches in the coming 60 days, from
    `GET /v4/teams/{id}/matches?dateFrom=&dateTo=`. Team names come from the
    catalog; times are shown in the competition's time zone. The result is
    cached per club and day (`cacheLife('hours')`, or `'minutes'` after a
    failure). If the club isn't linked or the provider fails, the overview
    says so and the rest of the page is unaffected.

### Check-in

*   Off until the user ticks "Check in with my location" on the confirm
    screen or the manual form; the choice is remembered on the device, so
    the 3-tap path is unchanged.
*   Offered only when the match date is today, give or take a day.
*   On "Log", the browser asks for its position (15 s timeout) and compares
    it with the ground's catalog coordinates, which work offline. Within
    1.5 km, plus the reported accuracy up to 1 km, the match is saved with
    `checkedIn: true`. Otherwise the user sees how far away they are and can
    untick it.
*   Only the yes/no is sent. The position is never sent or stored.

### Public profile

*   **The cached loader.** `loadPublicProfile(handle)` in
    `src/server/profile.ts` is a `'use cache'` function with
    `cacheLife('max')`.
    *   It tags itself `handle:<handle>`.
    *   Once it has resolved the user, it also tags itself
        `profile:<userId>`.
    *   It returns null unless the user exists, `profile_public` is true and
        `handle` is set.
*   **Built at deploy.** `generateStaticParams` returns
    `[{ handle: AUTHOR_HANDLE }]`, so the author's page exists from the
    deploy onward. The Vercel build can reach the database (see
    [Deployment](#deployment)).
*   **Ordinary changes** (create, edit or refresh) happen in route handlers.
    They call `revalidateTag('profile:<userId>', 'max')`, and the old page is
    served while the new one builds.
*   **Changes that reduce what's public** happen in Server Actions and call
    `updateTag`, which clears the cache immediately. These are:
    *   hiding a match;
    *   deleting a match;
    *   making the profile private;
    *   changing the handle, which clears both `handle:<old>` and
        `handle:<new>`.
*   **What the page shows:**
    *   display name and handle;
    *   stats;
    *   the ground list: copied name, city, country, number of visits and
        first visit;
    *   the match list: date, copied team names, score, competition,
        ground, rating and check-in;
    *   the map;
    *   highlights (countries, teams seen, goals a match), earned badges,
        progress on the leagues with at least one visit, and teams seen.

    It never shows notes, email, kickoff time or hidden matches.
*   **Not found:** a private profile and an unknown handle return the same
    "not found" page.
*   **Attribution:** the page shows "Football data provided by the
    Football-Data.org API."

### Offline behaviour

*   **What's cached in advance:** Serwist caches `/log`, the build's
    `/_next/static` files and `/catalog.json`.
*   **How each kind of request is handled:**
    *   page navigations: network first, falling back to the cached copy;
    *   `/catalog.json`: the cached copy is served while a fresh one is
        fetched;
    *   `/api/*` and map tiles: always from the network, never cached.
*   **The sign-in check on `/log`:** it calls Better Auth's get-session
    endpoint.
    *   **Online and signed out:** go to `/signin`.
    *   **Offline:** trust the last known signed-in flag kept in IndexedDB.
*   **The outbox:** an IndexedDB store of `AttendanceInput` entries. It is
    sent with `confirmNearDuplicate: true` when the page loads, when the
    browser comes back online, and every 60 s while the page is open.

| Server answer | Outbox action | Message |
| --- | --- | --- |
| 201 | Remove | "Saved" |
| 409 `already_logged` | Remove | "Already logged, not added again" |
| 401 | Keep | "Sign in to send N waiting matches" |
| 400 | Keep, marked "needs fixing" | The user edits or discards it |
| Network error | Keep | Badge stays |

*   **Other rules:**
    *   Call `navigator.storage.persist()` the first time the user signs in.
    *   The badge on the logging screen always shows how many entries are
        waiting.

### Demo mode

*   **`/demo`** renders the same logging and profile components with
    `BrowserStore`.
*   **Lookups:** `BrowserStore.lookup(date)` reads `src/demo/candidates.json`.
    That file is produced by `pnpm demo:build`, which runs the real server
    lookup steps over the hand-written test fixtures against a seeded local
    database. It is committed to the repo, and CI rebuilds it and fails if it
    differs.
*   **Dates:** the date bar opens on the first of three sample dates, with
    one button for each.
*   **Search:** uses `catalog.json`.
*   **Stats:** use `computeStats`.
*   **Uniqueness:** `BrowserStore` applies the same
    (date, home, away) uniqueness check against IndexedDB.
*   **Reset:** "Reset demo" clears the demo's storage.

### Sign-in and security

*   **Sign-in:** Better Auth with the GitHub provider, which asks for the
    `user:email` scope.
    *   `mapProfileToUser` copies the GitHub numeric `id` to `user.github_id`.
    *   The database hook that runs before a user is created returns
        `false` unless `github_id` is in `ALLOWED_GITHUB_IDS`. No one else can
        get a user row, so no one else can sign in.
    *   A refused sign-in sends the user to `/signin?error=not_approved`,
        which says the site isn't open for sign-ups and links to the demo.
*   **Data access:** every route handler and Server Action calls
    `requireUser()`, which reads the session from Better Auth.
    *   API routes return 401 JSON `{ code: 'unauthenticated' }`.
    *   Pages redirect to `/signin`.
    *   Every query is filtered by the session's user ID. No user ID sent by
        the browser is trusted.
*   **Test-only sign-in:** Better Auth's email-and-password method is
    turned on **only** when `E2E_TEST_AUTH === '1'` **and** `VERCEL` is
    unset.
    *   `next.config.ts` makes the build fail if `VERCEL` and
        `E2E_TEST_AUTH=1` are both set.
    *   CI sets `E2E_TEST_AUTH=1` only on the `next start` step.
    *   The test user is created by `db:seed:test`, never through sign-up.
*   **Secrets:** the football-data.org key and the GitHub secret live only in
    server environment variables. Server modules import `server-only`.
*   **Content Security Policy,** set as a fixed header in `next.config.ts`.
    It doesn't use nonces, because nonces would force every page to render
    on each request:

```text
default-src 'self';
script-src 'self' 'unsafe-inline';
style-src 'self' 'unsafe-inline';
img-src 'self' data: blob:;
worker-src 'self' blob:;
connect-src 'self' https://tiles.openfreemap.org;
font-src 'self';
object-src 'none';
base-uri 'self';
frame-ancestors 'none';
form-action 'self' https://github.com
```

### Export and import

*   **Export (`GET /api/export`)** downloads a JSON file:
    `{ format: "match-tracker-export", version: 1, exportedAt, user, teams, grounds, attendances }`.
    *   `teams` and `grounds` are only the user's own, each with an
        `exportId`.
    *   An attendance refers to a team or ground as either
        `{ catalogId }` or `{ exportId }`. It includes the copied names,
        scores, status, dates, source, `sourceMatchId`, `hidden`, `notes`,
        `rating` and `checkedIn`.
    *   `wishlist` lists the wishlist's grounds as ground references.
    *   `collections` lists each ground list as `{ name, deadline, grounds }`,
        with `grounds` as ground references.
    *   `rating`, `checkedIn`, `wishlist` and `collections` were added on
        2026-12-11 and are optional, so older files still import; the
        version stays 1.
    *   Exporting sets `last_exported_at`. The home location, home club and
        home city aren't exported.
*   **Import (`POST /api/import`),** with a body of up to 4 MB (Vercel's limit
    is 4.5 MB), runs as one transaction:
    *   A `catalogId` is resolved by ID. If that ID is missing, it falls back
        to the normalized name plus country. If still unresolved, a
        user-owned copy is created.
    *   User entities are not duplicated:
        *   a team counts as the same if it has the same normalized name and
            country;
        *   a ground counts as the same if it has the same normalized name
            and is within 100 m.
    *   Attendances that hit the unique rule are skipped.
    *   A ground list merges into the user's list with the same name
        (ignoring case), or is created if there is room. Grounds that can't
        be resolved are left out of it.
    *   The response is `{ created, skipped, failed: [{ index, reason }] }`.
    *   Any database error rolls back the whole import.
*   **Reminder:** settings shows "Last export N days ago" and turns amber
    after 30 days.

### API contracts

Every route except `/api/auth/*` needs a session.

| Route | Request | Success | Errors |
| --- | --- | --- | --- |
| `GET /api/lookup?date=YYYY-MM-DD` | — | 200 `{ candidates: Candidate[] }` or 200 `{ failure: { type, message } }` | 400 `invalid` |
| `GET /api/attendances?year=&competitionId=` | — | 200 `{ attendances: Attendance[] }` | — |
| `POST /api/attendances` | `AttendanceInput` | 201 `{ attendance }` | 409 `{ code: 'already_logged', existingId }`, 409 `{ code: 'near_duplicate', existing: Attendance[] }` (only when `confirmNearDuplicate` isn't set; checks the same two teams one day either side), 400 `{ code: 'invalid', issues }` |
| `PATCH /api/attendances/{id}` | Part of `AttendanceInput`, without `hidden` | 200 `{ attendance }` | 404, 409, 400 |
| `POST /api/attendances/refresh-pending` | — | 200 `{ updated, stillPending }` or 200 `{ failure }` | — |
| `POST /api/attendances/{id}/refresh` | — | 200 `{ attendance }` or 200 `{ failure }` | 404, 400 (not from lookup) |
| `POST /api/attendances/{id}/update-names` | — | 200 `{ attendance }` | 404 |
| `GET /api/teams/{id}/home-ground?date=` | — | 200 `{ groundId \| null }` | 404 |
| `POST /api/teams` | `{ name, countryCode, kind }` | 201 `{ team }` | 400 |
| `POST /api/grounds` | `{ name, latitude, longitude, city?, countryCode }` | 201 `{ ground }` | 400 |
| `POST /api/teams/link` | `{ footballDataTeamId, teamId }` | 200 `{ team }` | 409 (already linked to another team), 400 |
| `GET /api/me/entities` | — | 200 `{ teams, grounds }` (the user's own) | — |
| `GET /api/export` | — | 200 JSON file | — |
| `POST /api/import` | Export file, ≤ 4 MB | 200 `{ created, skipped, failed }` | 400, 413 |

**Server Actions:**

*   `setHidden(id, hidden)`
*   `deleteAttendance(id)`
*   `setProfilePublic(value)`, which is refused if `handle` is null
*   `setHandle(handle)`
*   `setDisplayName(name)`
*   `createCollection(name, deadline)`, `updateCollection(id, name, deadline)`,
    `deleteCollection(id)`, `addToCollection(id, groundId)`,
    `removeFromCollection(id, groundId)`
*   `importSheet(rows)`, which returns each row's outcome, and
    `undoSheetImport(ids)`

**Shared types** (`src/lib/types.ts`, with zod schemas):

*   **`AttendanceInput`:**

    ```text
    {
      localDate, datePrecision, kickoffUtc?,
      homeTeamId, awayTeamId, groundId, groundSource,
      competitionId?, stageLabel?, status,
      score?: { rt?: [h, a], et?: [h, a], pen?: [h, a] },
      source, sourceMatchId?, notes?, confirmNearDuplicate?
    }
    ```

*   **`Candidate`:**

    ```text
    {
      providerMatchId, kickoffUtc, localDate, competitionId, status,
      score?,
      home: { teamId | null, providerName, footballDataTeamId },
      away: { ... },
      suggestedGround: { groundId, groundName, groundSource } | null
    }
    ```

*   **Validation:**
    *   `localDate` is at most one day after the server's UTC date;
    *   scores are allowed only when the status is `played` or
        `abandoned`;
    *   `played` may have no score at all, meaning it's unknown.

### AttendanceStore interface (`src/stores/attendance-store.ts`)

```text
lookup(date: string): Promise<{ candidates } | { failure }>
list(filter?: { year?: number; competitionId?: string }): Promise<Attendance[]>
create(input: AttendanceInput): Promise<
  | { ok: Attendance }
  | { alreadyLogged: string }
  | { nearDuplicate: Attendance[] }
  | { queued: true }
  | { invalid: Issue[] }>
refreshPending(): Promise<void>
searchCatalog(query: string, kind: 'team' | 'ground'): Promise<CatalogHit[]>
suggestHomeGround(teamId: string, date: string): Promise<string | null>
createTeam(input): Promise<Team>
createGround(input): Promise<Ground>
linkProviderTeam(footballDataTeamId: number, teamId: string): Promise<void>
remove(id: string): Promise<void>
```

*   **`ServerStore`** calls the API routes. `remove` calls the
    `deleteAttendance` Server Action.
*   **`BrowserStore`** uses IndexedDB only.
*   Components never call `fetch` directly.

### Map

*   **The component:** one MapLibre component, `GroundMap`. The grounds are
    a GeoJSON source with clustering on.
*   **The two styles:**

| Style | Used when |
| --- | --- |
| OpenFreeMap "liberty" | By default (`NEXT_PUBLIC_MAP_MODE=tiles`) |
| A local fallback style: a plain background plus the Natural Earth 1:110m land outline from `/maps/land-110m.geojson`, with no tiles | `NEXT_PUBLIC_MAP_MODE=outline`; or MapLibre reports a style or tile error before its first `load`; or no `load` within 8 s. The component switches style and adds the grounds source again. |

*   **No WebGL:** if MapLibre can't start (no WebGL), the component shows
    "Map unavailable on this device." The ground list stays.
*   **Loading:** the component is loaded with `next/dynamic` (`ssr: false`)
    when it scrolls into view. `maplibre-gl/dist/maplibre-gl.css` is
    imported with it.
*   **Attribution:** MapLibre's attribution control shows the OpenFreeMap and
    OpenStreetMap credits from the style.
*   **The worker:** MapLibre looks for its worker file next to its own
    script, which bundling moves. `GroundMap` calls `setWorkerUrl` with
    `new URL('maplibre-gl/dist/maplibre-gl-worker.mjs', import.meta.url)`,
    so the bundler copies the file and passes its address. Without it the
    worker fails to load and nothing is drawn.
*   **Lines:** `GroundMap` can also draw lines (`lines`, with an optional
    `origin` dot) under the grounds, thicker for a higher weight. It shows
    its own checkbox to hide them unless the page controls them with
    `showLines`. The view fits the grounds and both ends of every line.
*   **Made once, then updated:** the MapLibre map is created once per
    style. Every source and layer is added empty on each style load, and
    data changes (a filter, a timeline step) only call `setData`, so the
    view doesn't jump. A change of `fitKey` fits the view to the data again.
*   **Visited countries:** `countries` (ISO 3166-1 alpha-2 codes) shades
    those countries, under the base map's labels. The shapes are
    `/maps/countries-110m.geojson`, Natural Earth's 1:110m countries cut
    down to a code and an outline by `pnpm maps:countries`, and fetched the
    first time a country is shaded. The shapes are whole countries, so
    England, Scotland and Wales all shade the United Kingdom.

### Observability

There are no scheduled jobs, and the author is the only user. So every failure
shows up at the next use:

*   lookup failures are shown when they happen, and logged to Vercel's
    runtime logs, which Hobby keeps for 1 hour;
*   the outbox badge shows entries that haven't been sent;
*   the "results pending" count shows results not yet fetched;
*   settings shows the export reminder.

There is no event log and no status page.

### Deployment

*   **The Vercel project:**
    *   Only `main` deploys (`vercel.json` turns off deployments from other
        branches).
    *   The build command is
        `pnpm db:migrate && pnpm db:seed && pnpm build`, so **the build needs
        the production database.**
    *   Migrations are forward-only, and each one must work with the code
        that was deployed before it.
*   **Production environment variables:**
    *   `DATABASE_URL` (pooled)
    *   `DATABASE_URL_UNPOOLED`
    *   `BETTER_AUTH_SECRET`
    *   `BETTER_AUTH_URL`
    *   `GITHUB_CLIENT_ID`
    *   `GITHUB_CLIENT_SECRET`
    *   `ALLOWED_GITHUB_IDS`
    *   `FOOTBALL_DATA_API_KEY`
    *   `AUTHOR_HANDLE` (the handle whose profile is built at deploy)
*   **Before merging a pull request that adds a migration:** the pull-request
    template asks the author to download an export first.

--------------------------------------------------------------------------------

## Risks & Mitigations

| Risk | Likelihood / impact | Mitigation | Status |
| --- | --- | --- | --- |
| Free-plan limits: Neon allows 100 compute hours a month and 1 GB per project; Vercel Hobby | Low / High | One user; public pages served from the CDN; the build is the main source of compute. Check Neon usage once a month. | Accepted |
| football-data.org changes or withdraws its free tier | Low / Medium | Attendances keep their own copies. Manual entry always works. The provider code sits in one folder (`src/server/football-data`). | Mitigated |
| Free-tier scores are delayed | High / Low | The `pending` status, filled in on a later visit at least 3 hours after kickoff | Mitigated |
| Data lost beyond Neon's short restore window | Low / High | Export as the backup, a reminder after 30 days, and an export before every migration | Mitigated (relies on the author) |
| The public profile is a dated record of where the author was | Medium / Medium | Private by default; each match can be hidden; notes never public; the handle is chosen, not taken from the email | Accepted. Exact dates are shown. |
| The test sign-in reaches production | Low / High | Turned on only with `E2E_TEST_AUTH=1` and no `VERCEL`; the build fails if both are set | Mitigated |
| Vercel Hobby is for non-commercial use only | n/a while the site earns nothing | Move to another host if it ever makes money | Accepted |
| No way to delete an account in version 1 | Low | The author is the only user; this is needed before sign-up opens | Accepted |
| Depending on a hosted service with no exit plan | Low / Medium | **Exit plan:**<br>• Vercel → any Node host (`next start`);<br>• Neon → any Postgres (plain SQL, `pg` driver);<br>• football-data.org → manual entry;<br>• OpenFreeMap → the outline style;<br>• GitHub sign-in → another Better Auth provider. | Documented |
| Recorded provider responses republished in a public repo | — | The repo has none: test and demo fixtures are written by hand in the provider's format | Avoided |

--------------------------------------------------------------------------------

## Alternatives Considered

### A: A native mobile app

*   **Pros:** GPS, offline storage and push notifications come built in.
*   **Cons:** It competes directly with existing mobile apps. Sharing a
    record needs an install.
*   **Reason for rejection:** rejected by author. The goal is a web tracker.
    The in-stadium gap is narrowed by home-screen install and offline
    logging.

### B: Matching existing apps' full feature set

*   **Pros:** it removes reasons to stay with an existing app.
*   **Cons:** a feed, badges, leaderboards, GPS and more than a thousand
    leagues are too much for one developer at $0.
*   **Reason for rejection:** rejected by author as too large for version 1.

### C: A nightly sync of every covered league

*   **Pros:** logging never waits on the API.
*   **Cons:** most synced data would never be read. Free schedulers can
    stop without notice. It needs monitoring, and keeping a full copy of
    provider data adds licence exposure.
*   **Reason for rejection:** rejected by author. Looking matches up when
    they're logged fits a log that is mostly filled in after the fact.

### D: API-Football for Argentina, MLS, Liga MX, Belgium and Turkey

*   **Pros:** automatic lookup for five more leagues.
*   **Cons:** its free plan may not serve the current season. A second
    source doubles the work of matching teams.
*   **Reason for rejection:** rejected by author. These five leagues are
    manual entry only.

### E: Paid data APIs

*   **Pros:** wider coverage and clear licences.
*   **Cons:** a monthly cost from day one.
*   **Reason for rejection:** rejected by author because of the $0 budget.

### F: Open sign-up in version 1

*   **Pros:** real users would be a stronger portfolio signal.
*   **Cons:** account management, spam, privacy duties and moderation, none
    of which serve the author's own use.
*   **Reason for rejection:** rejected by author. The data model is
    multi-user, and visitors use demo mode.

### G: Cloudflare Pages, Workers and D1

*   **Pros:** nothing sleeps, and no monthly compute allowance.
*   **Cons:** Workers aren't Node. SQLite can't enforce the home-ground
    overlap rule.
*   **Reason for rejection:** rejected by author. In the author's reading of
    target job ads, Next.js with Postgres appears more often. Postgres also
    enforces the overlap rule itself.

### H: A static frontend with Supabase

*   **Pros:** the least backend code to write.
*   **Cons:** free projects pause after about 7 days idle, until un-paused
    by hand. Less backend work to show employers.
*   **Reason for rejection:** rejected by author. The pause would break
    logging after a quiet spell.

### I: Shared match records instead of self-contained attendances

*   **Pros:** a correction would reach every user's copy.
*   **Cons:** merge logic, ID mapping, and conflicts with the user's own
    edits.
*   **Reason for rejection:** rejected by author. Each attendance stores its
    own copy, and the catalog links stay for counting and the map.

### J: Keeping the log in git and building a static site from it

*   **Pros:** no database and nothing to pause.
*   **Cons:** logging from a phone would need a token and a custom write
    path. No API or accounts to show employers.
*   **Reason for rejection:** not adopted. The design keeps its main
    strength by building public pages ahead of time.

### K: Auth.js (NextAuth) v5

*   **Pros:** the best-known Next.js auth library.
*   **Cons:** v5 is still a beta (5.0.0-beta.x). Since September 2025 it
    has been maintained by the Better Auth team, who point new projects to
    Better Auth.
*   **Reason for rejection:** rejected during the review revision. Better
    Auth has a stable 1.x, a Drizzle adapter, GitHub sign-in, and a
    pre-create hook that can enforce the approved list.

### L: Neon's serverless driver

*   **Pros:** slightly faster first queries from serverless functions.
*   **Cons:** it can't connect to an ordinary Postgres, so CI, tests and
    local runs would need a second driver or a proxy.
*   **Reason for rejection:** rejected during the review revision. `pg`
    against Neon's pooled endpoint works everywhere.

### M: A lookup cache table

*   **Pros:** fewer API requests.
*   **Cons:** one user doesn't come near the 10-requests-a-minute limit. The
    cache would block refreshes from fetching corrections, adds freshness
    rules, and stores provider data.
*   **Reason for rejection:** rejected during the review. Every lookup goes
    to the provider.

### N: Committing recorded provider responses as test fixtures

*   **Pros:** realistic fixtures.
*   **Cons:** publishing provider data in a public repo may count as
    republishing it.
*   **Reason for rejection:** rejected during the review. Fixtures are
    written by hand in the provider's format. `scripts/record-fixture.ts`
    saves real responses to a git-ignored folder, only to check the format.

--------------------------------------------------------------------------------

## Non-Functional Requirements

*   **Security and privacy:** see [Sign-in and security](#sign-in-and-security)
    and [Public profile](#public-profile).
    *   The only outside requests from the browser are map tiles and the
        GitHub sign-in redirect.
    *   No analytics.
*   **Performance:**
    *   Public pages come from the CDN, with no function call.
    *   Signed-in API responses aim for a p95 under 1.5 s while the database
        is awake. The first request after Neon has gone to sleep is about
        1 s slower (unverified figure).
    *   A lookup has a 5 s time limit.
    *   `catalog.json` must stay under 300 KB gzipped, and the build fails
        above that.
*   **Rollout and rollback:**
    *   Every push to `main` deploys.
    *   Rollback is Vercel's "promote previous deployment."
    *   Migrations are forward-only and must work with the previous
        deployment's code.

--------------------------------------------------------------------------------

## Appendix

### Verified facts (checked 2026-12-10)

| Fact | Source |
| --- | --- |
| The free tier covers 12 competitions, including PL, ELC, PD, BL1, SA, FL1, DED, PPL and BSA. Scores and schedules are delayed, and the limit is 10 calls a minute. | [football-data.org coverage](https://www.football-data.org/coverage), [pricing](https://www.football-data.org/pricing) |
| Match statuses: SCHEDULED, TIMED, IN_PLAY, PAUSED, EXTRA_TIME, PENALTY_SHOOTOUT, FINISHED, SUSPENDED, POSTPONED, CANCELLED and AWARDED. Filters include `ids`, `dateFrom`, `dateTo` and `competitions`. A single-match endpoint exists. (The docs call `dateTo` inclusive and describe `venue`; Step 0 found otherwise, see below.) | [match resource](https://docs.football-data.org/general/v4/match.html), [lookup tables](https://docs.football-data.org/general/v4/lookup_tables.html) |
| `fullTime` includes extra time and shootout kicks. `regularTime`, `extraTime` and `penalties` are given separately. | [dealing with scores](https://docs.football-data.org/general/v4/overtime.html) |
| Required attribution: "Football data provided by the Football-Data.org API." | [terms](https://api.football-data.org/register) (dated 2018) |
| Neon supports `btree_gist`. | [Neon btree_gist](https://neon.com/docs/extensions/btree_gist) |
| Neon's free plan: 100 compute hours a month per project, 1 GB storage per project, 10 branches. | [Neon free-plan FAQ](https://neon.com/faqs/free-plan-limits-and-quotas) |
| Vercel: request bodies up to 4.5 MB; Hobby keeps 1 hour of runtime logs; Hobby functions can run for up to 300 s. | [function limits](https://vercel.com/docs/functions/limitations), [Hobby plan](https://vercel.com/docs/plans/hobby) |
| Next.js 16: `'use cache'` with `cacheTag` needs `cacheComponents`. `revalidateTag(tag, 'max')` serves the old page while rebuilding. `updateTag` clears immediately and is only available in Server Actions. | [revalidateTag](https://nextjs.org/docs/app/api-reference/functions/revalidateTag), [cacheTag](https://nextjs.org/docs/app/api-reference/functions/cacheTag) |
| Auth.js v5 is still a beta, maintained by the Better Auth team since September 2025. | [Auth.js is now part of Better Auth](https://github.com/nextauthjs/next-auth/discussions/13252) |
| Better Auth: a Drizzle adapter for Postgres; a GitHub provider that needs `user:email`; a database hook that can stop a user being created. | [GitHub](https://www.better-auth.com/docs/authentication/github), [database hooks](https://www.better-auth.com/docs/concepts/database), [Drizzle](https://www.better-auth.com/docs/adapters/drizzle) |
| OpenFreeMap: no keys, no limits, commercial use allowed. | [openfreemap.org](https://openfreemap.org) |
| **Step 0 (live API, 2026-12-10):**<br>• one `/v4/matches` request with 9 codes returned 72 matches from all 9 leagues;<br>• `venue` is missing from list responses and `null` on single matches;<br>• shootout matches carry `regularTime`, `extraTime` and `penalties`, and `fullTime` is their sum (Liverpool v PSG, 2025-03-11: fullTime 1–5 = 0–1 + 0–0 + 1–4);<br>• regular-time matches carry only `fullTime` and `halfTime`;<br>• `?ids=` works;<br>• `dateTo` is exclusive on `/v4/matches`;<br>• ranges over 10 days return 400;<br>• Premier League 2024-25 onward is served and 2023-24 returns 403; Brazil 2025 is served and 2024 returns 403. | [0006-provider-findings.md](../decisions/0006-provider-findings.md) |
| Next.js 16 builds with Turbopack by default, and webpack is still available with `--webpack`. Serwist's Next.js plugin is a webpack plugin. | [Next.js 16 upgrade guide](https://nextjs.org/docs/app/guides/upgrading/version-16), [Serwist and Turbopack](https://serwist.pages.dev/docs/next/turbo) |

### Future Improvements

*   CSV import from spreadsheets, and a season checklist for filling in
    history.
*   Cups, European competitions and internationals in the lookup and
    catalog.
*   A merge tool for duplicate teams and grounds.
*   A "goals I actually saw" correction per match.
*   A delay before new matches appear publicly, or an option to show only
    the month.
*   Open sign-up. This needs account deletion, a second sign-in provider,
    a policy for linking accounts, per-user rate limits on the shared API
    key, and moderation of user-created entities.
*   A free source for the five manual-only leagues.
*   Serwist's Turbopack integration, once it is confirmed to support Next.js
    16.

--------------------------------------------------------------------------------

## Detailed Implementation Plan

### Conventions

*   **Tooling and paths:**
    *   pnpm, and strict TypeScript.
    *   Paths are relative to the repo root, and `@/*` maps to `src/*`.
*   **Versions:**
    *   Pinned majors: Next 16, React 19, Tailwind 4, MapLibre GL 6,
        Better Auth 1, zod 4, ESLint 9 and TypeScript 6.0. TypeScript 7
        exists, but `eslint-config-next` supports only versions below 6.1
        (checked at step 1, 2026-12-10).
    *   Every other dependency uses its latest release on the day the repo
        is created.
    *   The lockfile pins exact versions.
*   **Production** means `process.env.VERCEL` is set. `NODE_ENV` is never
    used for that check, because `next start` in CI also sets it to
    `production`.
*   **Server-only modules** live in `src/server/**` and `src/db/**`, and
    each starts with `import 'server-only'`. Vitest maps `server-only` to an
    empty module.
*   **The ESLint rule** forbids `src/components/**`, `src/stores/**`,
    `src/demo/**` and `src/lib/**` from importing `src/server/**` or
    `src/db/**`.
*   **Function-level rules,** such as normalisation and handle format, are
    pinned down by tests. The plan doesn't spell them out.

### Build order

Each step is done when `pnpm lint`, `pnpm typecheck` and `pnpm test` pass in
CI, including that step's tests.

| Step | Delivers | Files (by number below) |
| --- | --- | --- |
| 0 | **Provider checks. Done 2026-12-10.** Results are in decision record 0006 and already applied to this design: one request covers all 9 leagues; `venue` is always empty; shootout scores have separate fields; `?ids=` works; 2024-25 onward is served; the range limit is 10 days; `dateTo` is exclusive on `/v4/matches`. | 50 |
| 1 | Skeleton and CI | 1–12, 15, 16 |
| 2 | Schema, migrations, `normalizeName`, the seed loader and its checks, the date-history queries (`homeGroundOn`, `groundNameOn`), local Postgres (`compose.yaml`), and the ground-history, constraint and seed tests. **Done 2026-12-11.** | 17–21, 53 (catalog flag only), 55, 57, 58 |
| 2b | Real catalog: Wikidata snapshot and draft scripts, then the curated CSVs. **Drafts done 2026-12-11; curation by hand still open (`data/seed/CURATION.md`).** | 44–49 |
| 3 | Pure logic: time zones, provider mapping and stats, with the golden test; `catalog.json` build. **Done 2026-12-11.** | 22–24, 52 |
| 4 | Sign-in with the approved list, and the test sign-in. **Done 2026-12-11.** | 25–27, 41 |
| 5 | Manual logging end to end: catalog file, search, create a team or ground, save, list, edit, Server Actions. **Done 2026-12-11; pin-drop ground creation waits for the map (step 7).** | 28–32, 34–36, 38–40 |
| 6 | Lookup, linking teams and refreshing pending matches. **Done 2026-12-11.** | 33, 37, 54, 56, 59, 60 |
| 7 | Public profile and map. **Done 2026-12-11; ordinary changes now expire the profile at once (see REVIEW.md, task 6).** | 42, 43 |
| 8 | Demo mode. **Done 2026-12-11; the demo’s manual form suggests the current home ground, since `catalog.json` has no dated history.** | 51, 61 |
| 9 | Offline: Serwist and the outbox. **Done 2026-12-11; `catalog.json` is precached per build rather than stale-while-revalidate, and refused outbox entries can be discarded but not edited (see REVIEW.md, task 8).** | 62 |
| 10 | Export and import; README and decision records. **Done 2026-12-11; catalog references in the export carry name and country (and coordinates for grounds) so the fallback can work (see REVIEW.md, task 9).** | 13, 14, 57 |
| 11 | Deploy: create the Vercel project and set environment variables; first production deploy with `AUTHOR_HANDLE` set; run the manual checks | 12 |

### Target Files to Create

All files are new; the repository is empty.

#### Repository and tooling

1.  **`package.json`** (step 1)
    *   **Dependencies:** `next`, `react`, `react-dom`, `better-auth`,
        `@better-auth/drizzle-adapter`, `drizzle-orm`, `pg`, `zod`,
        `maplibre-gl`, `idb`, `@photostructure/tz-lookup`, `server-only`.
    *   **Dev dependencies:** `drizzle-kit`, `@serwist/next`, `serwist`,
        `tailwindcss`, `@tailwindcss/postcss`, `typescript`, `@types/node`,
        `@types/react`, `@types/react-dom`, `@types/pg`, `vitest`,
        `@vitest/coverage-v8`, `@playwright/test`,
        `eslint`, `eslint-config-next`, `tsx`,
        `csv-parse`.
    *   **Scripts:**

| Script | Runs |
| --- | --- |
| `dev` | `next dev` |
| `build` | `pnpm catalog:build && next build --webpack` |
| `start` | `next start` |
| `lint` | ESLint |
| `typecheck` | `tsc --noEmit` |
| `test` | Vitest |
| `test:e2e` | Playwright |
| `db:migrate` | `drizzle-kit migrate` |
| `db:generate` | `drizzle-kit generate` |
| `db:seed` | `tsx scripts/seed.ts` |
| `db:seed:test` | `tsx scripts/seed.ts --test` |
| `wikidata:snapshot`, `seed:draft` | The Wikidata snapshot and draft scripts |
| `catalog:build` | Builds `public/catalog.json` |
| `demo:build` | Builds `src/demo/candidates.json` |
| `fixtures:record` | Saves real responses to a git-ignored folder |

2.  **`pnpm-lock.yaml`** (step 1): generated.
3.  **`tsconfig.json`** (step 1): strict, `noUncheckedIndexedAccess`, and
    the `@/*` alias.
4.  **`next.config.ts`** (step 1)
    *   Sets `cacheComponents: true` and `partialPrefetching: true`. Next
        16.5 asks new projects to turn on both.
    *   **From step 9:** wraps the config with Serwist (worker source
        `src/app/sw.ts`; turned off in development).
    *   Sets the CSP header from the Technical Plan on every route, and
        `Cache-Control: no-cache` on `/sw.js`.
    *   Throws during build if `VERCEL` and `E2E_TEST_AUTH=1` are both set.
5.  **`postcss.config.mjs`** and **`src/app/globals.css`** (step 1):
    `@tailwindcss/postcss`, and `@import "tailwindcss"`.
6.  **`eslint.config.mjs`** (step 1): `eslint-config-next`'s
    `core-web-vitals` and `typescript` configs, plus the import-boundary
    rule from Conventions.
7.  **`vitest.config.ts`** (step 1)
    *   Aliases `@` to `src/` directly, and `server-only` to an empty
        file. The `vite-tsconfig-paths` plugin was dropped because its
        dependency `tsconfck` declares TypeScript 5 only.
    *   Two projects:
        *   `unit`: `tests/unit/**`;
        *   `db`: `tests/db/**`, with `fileParallelism: false` and
            `globalSetup: tests/setup/db-global.ts`.
    *   Coverage: 80% of lines across `src/lib/**` and `src/server/**`, and
        100% for `src/lib/stats.ts`.
8.  **`playwright.config.ts`** (step 1)
    *   **Projects:** `desktop` (Chromium) and `mobile`
        (`devices['iPhone 14']`, WebKit), with `serviceWorkers: 'block'`.
        A third project, `offline` (Chromium, `serviceWorkers: 'allow'`),
        runs only `offline-queue.spec.ts`.
    *   **`webServer`** starts two processes:
        *   `pnpm start` with `E2E_TEST_AUTH=1` and
            `FOOTBALL_DATA_BASE_URL=http://localhost:4010`;
        *   `tsx scripts/mock-football-data.ts`, on port 4010.
    *   **`globalSetup`:** `tests/setup/e2e-global.ts`.
9.  **`drizzle.config.ts`** (step 1): schema `src/db/schema.ts`, output
    `drizzle/`, using `DATABASE_URL_UNPOOLED`.
10. **`.env.example`** (step 1): every variable from
    [Deployment](#deployment), plus `TEST_DATABASE_URL`,
    `FOOTBALL_DATA_BASE_URL` (default `https://api.football-data.org`),
    `E2E_TEST_AUTH`, `E2E_TEST_PASSWORD` and `AUTHOR_HANDLE`. Each has a
    one-line description.
11. **`.gitignore`** (step 1): `.env*` except `.env.example`, `.next/`,
    `node_modules/`, `public/catalog.json`, `public/sw.js`,
    `playwright-report/`, `test-results/`, `coverage/`, `.local-fixtures/`
    and `*-export-*.json`.
12. **`vercel.json`** and **`.github/pull_request_template.md`** (steps 1
    and 11)
    *   `vercel.json` sets the build command. Until step 2 it is
        `pnpm build`; from step 2 it is
        `pnpm db:migrate && pnpm db:seed && pnpm build`.
    *   An `ignoreCommand` skips every branch except `main`.
    *   The pull-request template has a checkbox: "If this PR adds a
        migration, I downloaded an export from production."
13. **`README.md`** (step 10): what the site is; a demo link; the data-flow
    diagram; how to run it locally (Postgres container, `db:migrate`,
    `db:seed`, the mock server, and `E2E_TEST_AUTH=1` for sign-in); how to
    test; the decision records; and data sources with attribution.
14. **`LICENSE`** and **`docs/decisions/0001-stack.md` … `0005-rendering-rules.md`**
    (step 10)
    *   `LICENSE`: MIT for the code. `data/seed/` is CC0: it is derived from
        Wikidata (CC0) and curated by the author.
    *   Decision records 0001–0005 cover the stack,
        self-contained attendances, the ground model, lookup at logging
        time, and the three rendering rules.
15. **`.github/workflows/ci.yml`** (step 1)
    *   **Service:** `postgres:17`.
    *   **Steps:**
        1.  install;
        2.  lint and typecheck;
        3.  `db:migrate`;
        4.  `db:seed:test`;
        5.  `test` (Vitest makes its own databases from a template, so
            the seeded database is untouched);
        6.  `demo:build`, failing if `git diff` shows changes;
        7.  `build`;
        8.  `test:e2e`.
    *   **Environment:**
        *   `DATABASE_URL` and `DATABASE_URL_UNPOOLED` point at the service;
        *   `TEST_DATABASE_URL` points at the same server;
        *   a throwaway `BETTER_AUTH_SECRET`, plus
            `BETTER_AUTH_URL=http://localhost:3000`;
        *   `AUTHOR_HANDLE=e2e-user`, so the profile page has one handle to
            build;
        *   `E2E_TEST_AUTH=1` and `E2E_TEST_PASSWORD` on the e2e step only.
    *   No repository secrets are needed.
16. **`src/config/app.ts`** (step 1)
    *   `APP_NAME = "Hoplog"`.
    *   `AUTHOR_HANDLE`, read from the environment.
    *   `RESERVED_HANDLES`: `admin`, `api`, `demo`, `log`, `matches`,
        `settings`, `signin`, `sources`, `u`, `about`, `help`.
    *   `MAP_MODE`, read from `NEXT_PUBLIC_MAP_MODE`, because the map
        runs in the browser.
    *   `LOOKUP_TIMEOUT_MS = 5000`.
    *   `PENDING_REFRESH_AFTER_HOURS = 3`.
    *   `EXPORT_REMINDER_DAYS = 30`.
    *   `IMPORT_MAX_BYTES = 4 * 1024 * 1024`.

#### Database

17. **`src/db/schema.ts`** (step 2): every table, column, enum, index,
    unique rule and check rule from the [Data model](#data-model). The
    Better Auth tables come from its schema generator, with the extra user
    fields added.
18. **`src/db/client.ts`** (step 2): one `pg.Pool` from `DATABASE_URL`, and
    `drizzle(pool, { schema })` from `drizzle-orm/node-postgres`.
19. **`drizzle/0000_init.sql`**, **`drizzle/meta/*`** (step 2): generated.
20. **`drizzle/0001_constraints.sql`** (step 2): created with
    `drizzle-kit generate --custom`. It contains
    `CREATE EXTENSION IF NOT EXISTS btree_gist` and the two `EXCLUDE`
    constraints, written exactly as in the Data model.

#### Shared pure logic (`src/lib`)

21. **`src/lib/normalize.ts`** (step 3): `normalizeName`.
22. **`src/lib/timezone.ts`** (step 3)
    *   `localDateOf(utcIso, zone)` uses `Intl.DateTimeFormat('en-CA', { timeZone })`.
    *   `dateWindow(localDate)` returns `{ dateFrom: D−1, dateTo: D+2 }`,
        because `dateTo` is exclusive on `/v4/matches`.
23. **`src/lib/football-data.ts`** (step 3): the zod schema for the fields
    used; `mapStatus`; `mapScore` (the tables in the Technical Plan); and
    `toCandidateBase`, which does everything except team and ground
    resolution.
24. **`src/lib/stats.ts`** and **`src/lib/types.ts`** (step 3):
    `computeStats`, `StatsRow`, and the shared types and zod schemas from
    [API contracts](#api-contracts).

#### Server (`src/server`)

25. **`src/server/auth.ts`** (step 4)
    *   Better Auth with the Drizzle adapter (`provider: "pg"`).
    *   The GitHub provider, with `mapProfileToUser` copying `github_id`.
    *   The extra user fields.
    *   A hook before user creation that checks the approved list.
    *   Email and password, only when the conditions under Sign-in and
        security are met.
26. **`src/server/require-user.ts`** (step 4): `requireUserForApi()` returns
    the user or throws an error that route handlers turn into a 401.
    `requireUserForPage()` redirects to `/signin`.
27. **`src/app/api/auth/[...all]/route.ts`** (step 4): Better Auth's Next.js
    handler.
28. **`src/server/attendances.ts`** (step 5)
    *   create, with the near-duplicate check; the copied names are taken
        from the catalog, and the ground name valid on the date;
    *   update, list, delete and set hidden;
    *   `updateNamesFromCatalog`;
    *   profile cache refresh, using `revalidateTag` or `updateTag` as the
        Technical Plan says.
29. **`src/server/catalog.ts`** (step 5): `createTeam`, `createGround` (time
    zone from coordinates), `linkProviderTeam`, `homeGroundOn(teamId, date)`
    and `myEntities(userId)`.
30. **`src/server/export-import.ts`** (step 10, used by step 5 tests): the
    export and import rules.
31. **`src/server/profile.ts`** (step 7): `loadPublicProfile`, the cached
    loader.
32. **`src/server/actions.ts`** (step 5): the five Server Actions.
33. **`src/server/football-data/client.ts`** and
    **`src/server/football-data/lookup.ts`** (step 6)
    *   `fetchMatches`, `fetchByIds` and `fetchOne`, with the 5 s time limit and
        the failure types.
    *   `lookupDate`, which runs the lookup steps.
    *   `refreshPending` and `refreshOne`.

#### Routes and pages

34. **`src/app/api/attendances/route.ts`**, **`[id]/route.ts`**,
    **`[id]/refresh/route.ts`**, **`[id]/update-names/route.ts`** and
    **`refresh-pending/route.ts`** (steps 5–6): as in the API contracts.
35. **`src/app/api/teams/route.ts`**, **`teams/link/route.ts`**,
    **`teams/[id]/home-ground/route.ts`**, **`grounds/route.ts`** and
    **`me/entities/route.ts`** (step 5): as in the API contracts.
36. **`src/app/api/export/route.ts`** and **`src/app/api/import/route.ts`**
    (step 10): as in the API contracts.
37. **`src/app/api/lookup/route.ts`** (step 6): as in the API contracts.
38. **`src/app/layout.tsx`**, **`not-found.tsx`**, **`manifest.ts`**,
    **`icon.png`** and **`apple-icon.png`** (step 5): the root layout, a
    single "not found" page, the web-app manifest and the icons.
39. **`src/app/log/page.tsx`** (step 5): the static shell, which renders
    `LogScreen` with `ServerStore`.
40. **`src/app/(app)/matches/page.tsx`**, **`matches/[id]/page.tsx`** and
    **`settings/page.tsx`** (step 5): rendered on each request.
    *   The match list filters by year and competition, and shows stats and
        the map.
    *   The edit page has hide, delete, refresh from source and update
        names.
    *   Settings has the handle, display name, public toggle, export and
        import, and the export reminder.
41. **`src/app/signin/page.tsx`** (step 4): the GitHub button and the "not
    approved" message.
42. **`src/app/u/[handle]/page.tsx`**, **`src/app/page.tsx`** and
    **`src/app/sources/page.tsx`** (step 7)
    *   The profile page, with `generateStaticParams` and Open Graph tags.
    *   The home page: "Try it" and a link to the author's profile.
    *   The attribution page for football-data.org, Wikidata, OpenFreeMap
        and OpenStreetMap, and Natural Earth.
43. **`src/components/map/GroundMap.tsx`**, **`public/maps/fallback-style.json`**
    and **`public/maps/land-110m.geojson`** (step 7): the map component and
    the fallback style.

#### Seed and data pipeline (developer machine and build)

44. **`scripts/wikidata-snapshot.ts`** (step 2)
    *   Runs SPARQL queries (with a descriptive User-Agent, 2 s apart) for
        each competition's teams, and the teams' home venues.
    *   **Properties:**
        *   P118 (league);
        *   P115 (home venue), with qualifiers P580 and P582 (start and end);
        *   P625 (coordinates);
        *   P1619 (opening date);
        *   P131 (located in).
    *   Writes `data/wikidata/*.json`.
45. **`scripts/draft-seed.ts`** (step 2): turns the snapshot into draft
    CSVs, with time zones from coordinates. The author then curates them
    by hand.
46. **`data/seed/competitions.csv`** (step 2): columns
    `id,name,country_code,type,tier,time_zone,football_data_code,wikidata_qid`.
47. **`data/seed/teams.csv`** and **`data/seed/team-aliases.csv`** (step 2)
    *   `teams.csv`: `id,name,short_name,country_code,kind,wikidata_qid,football_data_team_id`.
    *   `team-aliases.csv`: `team_id,alias`.
48. **`data/seed/grounds.csv`** and **`data/seed/ground-names.csv`** (step 2)
    *   `grounds.csv`: `id,latitude,longitude,city,country_code,time_zone,opened_on,closed_on,wikidata_qid`.
    *   `ground-names.csv`: `ground_id,name,valid_from,valid_to,is_alias`.
49. **`data/seed/team-home-grounds.csv`** (step 2)
    *   Columns: `team_id,ground_id,valid_from,valid_to`.
    *   Clubs that moved are researched by hand: Tottenham, Arsenal,
        Everton, Barcelona (Montjuïc 2023–25) and others.
50. **`docs/decisions/0006-provider-findings.md`** (step 0): already written.
    Part 1 holds the facts checked from documentation. Part 2 is the Step 0
    checklist, which is filled in with the results.
51. **`scripts/build-demo.ts`** (step 8): creates a temporary database,
    migrates it, and seeds it from `data/seed/`. It then runs the real lookup
    steps over `tests/fixtures/football-data/demo/*.json`, writes
    `src/demo/candidates.json`, and drops the database. The demo candidates
    therefore use the same catalog IDs as `catalog.json`.
52. **`scripts/build-catalog.ts`** (step 3): builds `public/catalog.json`
    from the curated CSVs, and fails if it's over 300 KB gzipped.
53. **`scripts/seed.ts`** (step 3)
    *   Upserts catalog rows by `id`.
    *   For each catalog parent, replaces its child rows (names, aliases,
        home grounds).
    *   Never touches rows with `created_by_user_id`.
    *   Sets `football_data_team_id` only from a non-empty CSV value.
    *   `--test` runs the normal seed from `data/seed/`, then creates the
        test user (handle `e2e-user`, profile private, password
        `E2E_TEST_PASSWORD`). End-to-end tests use the real catalog, so
        the IDs in `catalog.json` match the database.
    *   `--catalog <dir>` seeds from another folder. The database tests use
        it to load the small catalog in `tests/fixtures/seed/`.
54. **`scripts/mock-football-data.ts`** (step 6)
    *   Serves `GET /v4/matches` (by `dateFrom` and `dateTo`, with `dateTo`
        exclusive like the real API; or by `ids`), refuses ranges over 10
        days with a 400, and
        `/v4/matches/{id}` from `tests/fixtures/football-data/`.
    *   **Failure dates:**

| Date | Response |
| --- | --- |
| `2099-01-01` | 6 s delay |
| `2099-01-02` | 429 |
| `2099-01-03` | Malformed JSON |
| `2099-01-04` | Empty list |
| `2099-01-05` | 403 |

#### Tests and fixtures

55. **`tests/setup/db-global.ts`** and **`tests/helpers/db.ts`** (step 2)
    *   Migrate a `template_test` database once, and seed it with
        `--catalog tests/fixtures/seed`.
    *   Each test file gets
        `CREATE DATABASE t_<random> TEMPLATE template_test`, which is
        dropped afterwards.
56. **`tests/fixtures/football-data/*.json`** and **`demo/*.json`** (steps 6
    and 8)
    *   Written by hand in the provider's format, including a full weekend
        on a sample date.
    *   Team IDs in the files used by the mock server and the demo must exist
        in `data/seed/teams.csv`. One fixture uses a team ID that isn't
        there, for the unlinked case.
    *   They cover: an extra-time match; a shootout match; a Brazil evening
        kickoff that lands on the next UTC day; an unlinked team; each
        status.
57. **`tests/fixtures/seed/*.csv`** (step 2): a small test catalog.
    *   Tottenham, with White Hart Lane, Wembley (2017-05-15 to 2019-04-03)
        and the new stadium.
    *   Boca Juniors with La Bombonera, and River Plate.
    *   Two clubs sharing San Siro.
    *   A renamed ground.
58. **`tests/db/ground-history.test.ts`** and **`tests/db/constraints.test.ts`**
    (step 2)
    *   Release criterion 3.
    *   Overlapping home grounds and overlapping official names are
        refused; aliases may overlap.
    *   Each check rule is tested.
59. **`tests/db/attendances.test.ts`**, **`tests/db/lookup.test.ts`** and
    **`tests/db/export-import.test.ts`** (steps 5, 6 and 10)
    *   Attendances: duplicates and near-duplicates; approximate dates don't
        collide; one user can't reach another's data; update names; refresh
        leaves names and ground alone; refresh-pending only touches pending
        rows.
    *   Lookup: each failure type; local-date filtering (a kickoff at
        `2024-03-10T00:30Z` under `BSA` is on `2024-03-09`); the home-ground suggestion
        from history, or none; a 3-day window with exclusive `dateTo`
        catches a Brazil kickoff on the next UTC day.
    *   Export and import: export, reset the whole database and re-seed,
        import, and the stats are equal; importing again creates nothing.
60. **`tests/unit/*.test.ts`** (steps 3 and 6)
    *   Golden stats: `tests/golden/edge-cases.json`, which is release
        criterion 2.
    *   Normalisation, time zones, provider status and score mapping (every
        row in both tables), validation rules, handle rules, and the outbox
        state machine.
    *   Sign-in: a refused account (a GitHub ID not on the list) is blocked
        by the hook.
61. **`tests/e2e/log-three-taps.spec.ts`**, **`lookup-fallback.spec.ts`**,
    **`demo-mode.spec.ts`**, **`public-profile.spec.ts`** and
    **`offline-queue.spec.ts`** (steps 6–9)
    *   **Three taps:** the clock is fixed with Playwright's
        `page.clock.setFixedTime` to the sample date. The test counts the
        taps to save a match. Release criterion 1.
    *   **Lookup fallback:** each failure date shows the manual form with
        the date kept.
    *   **Demo mode:** no `/api/*` requests. Release criterion 4.
    *   **Public profile:**
        *   private gives "not found";
        *   public shows stats;
        *   a hidden match is gone on the next load;
        *   notes are never present;
        *   with OpenFreeMap blocked, the fallback map style loads.
    *   **Offline queue** (the offline project): wait for the service worker,
        reload, go offline, log a match by hand, go back online, and the
        match is saved once.

#### Client

62. **Client components and the service worker** (steps 5–9)
    *   `src/components/logging/*`: `LogScreen`, `DateBar`, `MatchList`,
        `ConfirmMatch`, `ManualEntryForm`, `TeamPicker`, `GroundPicker` and
        `OutboxBadge`.
    *   `src/components/stats/*` and `src/components/profile/ProfileView.tsx`.
    *   `src/stores/attendance-store.ts`, `server-store.ts`,
        `browser-store.ts`, `outbox.ts` and `offline-catalog.ts`.
    *   `src/app/sw.ts` (the Serwist worker: precaching plus the caching
        rules from Offline behaviour).
63. **`scripts/record-fixture.ts`** (step 0): saves real responses to
    `.local-fixtures/` (git-ignored), only to check the format by hand.

### Verification Plan

*   **Build:** `pnpm typecheck` and `pnpm build`. The build includes the
    catalog size check and the guard that stops the test sign-in in
    production.
*   **Unit and database tests:** `pnpm test` runs Vitest's `unit` and `db`
    projects against Postgres 17.
*   **Lint:** `pnpm lint`, including the import-boundary rule.
*   **Coverage:** 80% of lines across `src/lib/**` and `src/server/**`, and
    100% of `src/lib/stats.ts`.
*   **End to end:** `pnpm test:e2e` against `next start`, using the mock
    provider, on desktop Chromium and mobile WebKit, with the offline project
    on Chromium.
*   **Manual checks before calling version 1 done:**
    1.  On an iPhone home-screen install at a real match: the match appears
        in the lookup list, and the suggested ground is the stadium you're
        in.
    2.  With mobile data off, log a match by hand. Within 60 s of
        reconnecting, the match appears once in the list.
    3.  After more than a week without use, open the public profile in a
        signed-out browser. The response header `x-vercel-cache` is `HIT` or
        `STALE`.
    4.  Download an export and store it somewhere other than Neon.
    5.  At least 3 hours after a match logged as pending, open the match
        list. The match shows the final score.

--------------------------------------------------------------------------------

*Drafted with EGM. Revised after the EGM review.*
