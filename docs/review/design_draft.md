# Web Match-Attendance Tracker (working name: Groundhopper v2)

*   **Author:** Chester Sheu
*   **Status:** Draft
*   **Date:** 2026-12-10

--------------------------------------------------------------------------------

## Overview

A website where a football fan logs the matches they attended in person. From
those logs it builds a list and map of the grounds (stadiums) the fan has
visited, basic stats (matches, grounds, goals in matches attended), and a
profile page the fan can choose to share as a link.

Version 1 has one real user, the author. Sign-in is through Google or GitHub
and is limited to an approved list. Visitors can try the logging flow in a demo
mode that keeps everything in their own browser and saves nothing to the
server. The site costs $0 a month to run, and it is built to be shown to
employers hiring for full-stack roles.

When the user logs a match in a covered league, the site looks it up from
football-data.org's free tier at that moment and copies the details into the
user's own record. There is no nightly sync and no second fixtures API. For
every other match, the user enters it by hand, choosing teams and grounds from
lists seeded from a saved copy of Wikidata data.

## The Problem

**For the author as a fan.** People who visit many grounds ("groundhoppers")
keep their history in spreadsheets, notebooks or mobile apps. The established
apps in this space, such as Futbology, are mobile-only. A search on 2026-12-06
found no web version. That matters for two jobs a phone does poorly:

1.  **Filling in years of past matches.** Typing in dozens of old matches is
    much faster with a keyboard and a large screen.
2.  **Sharing your record.** A link to a web page opens for anyone without
    installing an app, and search engines can index it.

The phone is still where a match gets logged on the day, often with poor
signal at the stadium. So the site has to work on a phone too, and logging must
not break when the connection drops.

**For the author as a job seeker.** A portfolio project for full-stack roles
needs to show real backend and frontend work on a problem with real edge cases,
not a to-do app. This problem has those edge cases:

*   grounds that get renamed, rebuilt or replaced, and clubs that play
    somewhere else for a season;
*   matches that are abandoned, postponed or awarded;
*   kickoff times that fall on a different date in UTC;
*   an external data source that can fail, has limits, and covers only some
    leagues.

The risk is the opposite one: doing everything to a shallow level. This design
therefore goes deep in one place on each side:

*   **Backend:** the match and ground records, the lookup with its fallback to
    manual entry, and duplicate prevention, all backed by tests built from
    real tricky cases.
*   **Frontend:** the phone logging flow and the ground map.

**Proposed solution in one paragraph.**

*   The site is centred on the user's own log, and that log is the source of
    truth.
*   An outside API only fills in fields at the moment of logging. After that
    the site never needs the API again for that match.
*   Public pages are built from the log and served so they still load when
    free backend services are asleep.
*   Anything not covered by the API is entered by hand from curated team and
    ground lists.

## Goals

These are the success criteria. The first four are the agreed definition of
"version 1 is done."

1.  **Fast logging.** Logging a match found by lookup takes 3 taps or fewer
    after the logging screen is open. If the lookup fails, the form falls back
    to manual entry and keeps everything the user already typed.
2.  **Correct stats on hard cases.** An automated test of about 30 tricky
    matches gives the right counts for matches, grounds and goals. The cases
    include abandoned, postponed, awarded, extra time, shootout, own goal,
    renamed ground and relocated home.
3.  **Correct grounds over time.** A 2018 Tottenham home match shows Wembley,
    not Tottenham's current stadium. Changing a team's current ground changes
    no past match.
4.  **Try it without an account.** A visitor can try the full logging flow in
    demo mode without signing in. Nothing they enter reaches the server.
5.  **Automatic lookup** of fixtures and results for the top divisions of
    England, Spain, Germany, Italy, France, the Netherlands, Portugal and
    Brazil, plus the English Championship if football-data.org's free tier
    includes it.
6.  **Manual entry for anything else,** including Argentina, MLS, Liga MX,
    Belgium, Turkey, older seasons outside the free tier, and grounds not yet
    in the system. Teams and grounds are chosen from lists, not typed freely.
7.  **Grounds list and map** of every ground the user has attended a match at,
    with nearby grounds grouped together in busy cities.
8.  **A shareable public profile.** It stays private until the user turns it
    on. Each match can be hidden, and the page loads for a logged-out visitor
    even when the database is asleep.
9.  **No lock-in.** If football-data.org disappeared, every logged match and
    stat would stay correct, because each logged match stores its own copy of
    the details.
10. **$0 a month** for hosting, database, data and maps.
11. **Ready for more users later.** Every stored row belongs to a user ID, so
    opening sign-up later does not need a redesign. Cups, European
    competitions, internationals and friendlies can be added without changing
    the shape of a match record.
12. **Portfolio quality.** Automated tests run on every push. The repo builds
    and its tests run without any API keys, by using saved API responses. A
    README explains the data flow and the key decisions.

## Non-Goals

*   **Open sign-up.** Only approved accounts can sign in in version 1.
*   **Domestic cups, European competitions and international matches.** The
    data model allows them; the lookup and lists don't cover them yet.
*   **Friends, activity feed, badges and leaderboards.**
*   **GPS check-in, push notifications and a native mobile app.**
*   **Live scores** or any data shown before a match is logged.
*   **Any scheduled or nightly data sync.**
*   **A second fixtures API** (such as API-Football).
*   **A public page for browsing fixtures or results.** The public only sees
    each user's own attended matches. This limits exposure under the data
    providers' terms.
*   **Club crests and stadium photos.** These raise trademark and licensing
    issues.
*   **Matching the feature set of existing apps** such as Futbology.
*   **Any paid service.** A custom domain is undecided (see Open Questions).

## Open Questions

*   **football-data.org free tier: past seasons.** How many past seasons can
    the free tier return? This decides how far back automatic lookup works.
    Anything older becomes manual entry.
*   **football-data.org free tier: one request per day.** Can one request
    return all of a given date's matches across the free competitions? The
    logging flow assumes the user picks a date first and the site fetches that
    date once. If not, the flow needs a competition choice first, or one
    request per competition.
*   **football-data.org free tier: venues.** Does each match include a venue?
    If yes, the venue name is a hint for choosing the ground. If no, the
    ground is suggested only from the home team's dated ground history.
*   **football-data.org free tier: competitions and limits.** Which
    competitions are included (the Championship in particular)? What is the
    request limit (believed to be about 10 a minute)?
*   **Terms of use.** What do football-data.org, OpenFreeMap and the chosen
    host allow on public display, attribution, keeping copies of data, and
    commercial use?
*   **Public name.** Not yet chosen. "Groundhopper" can't be used publicly; it
    was Futbology's former name. The name is needed before the repo, sign-in
    app setup or any shared link.
*   **Custom domain.** Is about $10 a year an allowed exception to the $0
    budget? This can wait until launch.
*   **Free-plan limits for the chosen stack.** Confirm Neon's free monthly
    compute allowance and storage cap, that Neon's free plan supports the
    `btree_gist` extension, and Vercel Hobby's limits on function run time and
    page regeneration. The figures in this document are from memory.
*   **Backups.** Neon's free plan keeps a short restore window. The JSON export
    in this design is the long-term backup, but only if the author downloads it
    regularly. Is that acceptable, or is an automated off-site copy needed?

## Critical User Journeys (CUJs)

### CUJ 1: Log a match on the day, at the stadium

*   **Given**: the author is signed in on their phone, the site is installed to
    the home screen, and the match is in a league football-data.org covers.
*   **When**: they open the site, which defaults to today's date. They tap the
    match from the list, check the suggested ground, and tap "Log."
*   **Then**: the match is saved with its date, teams, competition, status and
    the ground they confirmed. It takes 2 taps after opening, or 3 if they pick
    a different date. Stats and the map update. If the profile is public, the
    public page is rebuilt in the background.

### CUJ 2: Log a match when the lookup fails or there's no signal

*   **Given**: the author is signed in, but football-data.org is down, the
    request limit is hit, or the phone has no connection.
*   **When**: they open the logging screen and the lookup fails.
*   **Then**: the screen shows the reason in plain words and switches to the
    manual form, keeping the date already chosen. Teams and grounds are picked
    from the cached catalog. If the phone is offline, the entry is kept on the
    phone, marked "waiting to send," and sent the next time the site is open
    with a connection. Nothing typed is lost.

### CUJ 3: Fill in an old match by hand

*   **Given**: the author is on a laptop. The match is from a league or season
    the free tier doesn't cover, for example Boca Juniors vs River Plate in
    2015.
*   **When**: they choose "Add manually," type part of each team name
    (accents optional), pick both teams from the suggestions, accept or change
    the suggested ground, and enter the score.
*   **Then**: the match is saved with source "manual." The ground suggestion
    came from the home team's ground on that date, not its current one. If the
    ground isn't in the catalog, they create it by dropping a pin on the map.

### CUJ 4: A visitor views the public profile

*   **Given**: the author has made their profile public and hidden one match.
*   **When**: a logged-out visitor, such as a recruiter, opens
    `/u/<handle>` from a link.
*   **Then**: the page loads without waiting on the database, even if it is
    asleep. It shows the stats, the ground list and the map. The hidden match
    does not appear and is not counted.

### CUJ 5: A visitor tries demo mode

*   **Given**: a logged-out visitor on the home page.
*   **When**: they click "Try it" and log two matches, one from the sample
    lookup data and one by hand.
*   **Then**: the logging flow, stats and map behave as they do for the real
    user. Everything is stored only in the visitor's browser. No request
    reaches football-data.org or the database.

## Technical Plan (Architecture)

### Stack (chosen by the author: option B)

*   **Next.js (App Router), TypeScript, React**, hosted on Vercel's free Hobby
    plan.
*   **Neon Postgres**, free plan.
*   Library choices made while drafting. These are routine choices; change any
    of them if you prefer:
    *   **Drizzle** for database access and migrations. It writes close to
        plain SQL and allows raw SQL migrations, which the overlap rule below
        needs.
    *   **Auth.js** for Google and GitHub sign-in.
    *   **MapLibre GL JS** with **OpenFreeMap** tiles for the map. MapLibre
        groups nearby points by itself, so no extra plugin is needed.
    *   **Fallback map (decided by the author when the draft was checked
        against the brief):** a public-domain Natural Earth world outline,
        drawn as a static image with one dot per ground. It is used in two
        cases:
        *   a setting in `src/config/app.ts` is switched to `outline`, for
            example if OpenFreeMap's terms rule out this use;
        *   OpenFreeMap's tiles fail to load in the visitor's browser within
            8 seconds.

        The ground list always works, whichever map is shown.
    *   **Tailwind CSS** for styling.
    *   **Vitest** for unit and database tests, **Playwright** for end-to-end
        tests.

### The two rendering rules

Next.js can render a page in several ways, and mixing them by accident is the
main risk of this stack. The design allows exactly two:

1.  **Public pages are built ahead of time.** This covers the home page, the
    demo, `/u/<handle>` and the data-sources page. A profile page is built
    once and rebuilt only when the owner logs, edits or hides a match, or
    changes privacy settings. While it rebuilds, visitors get the previous
    version. A visitor never waits on the database.
2.  **Everything behind sign-in is rendered on each request.** This covers
    logging, the match list, editing and settings. Each request needs the
    database, and a sleeping Neon database adds up to about a second to the
    first one.

### Components and data flow

```text
                          PHONE / LAPTOP BROWSER
   +-------------------------------------------------------------------+
   |  Logging UI (React)  ---- uses ---->  AttendanceStore interface   |
   |        |                                 |                 |      |
   |        |                       ServerStore            BrowserStore |
   |        |                     (signed-in user)     (demo mode, uses|
   |        |                                           IndexedDB; never|
   |        |                                           calls server)   |
   |  Service worker: caches app shell + catalog.json;                 |
   |  holds "waiting to send" entries when offline                     |
   +--------|-------------------------------|--------------------------+
            | HTTPS                         | HTTPS (static files)
            v                               v
   +---------------------------- VERCEL ------------------------------+
   |  Route handlers (signed-in only)       Pre-built pages (CDN)     |
   |   - GET  /api/lookup?date=...           - /, /demo, /sources     |
   |   - POST/PATCH/DELETE /api/attendances  - /u/<handle>            |
   |   - GET  /api/catalog/search              (rebuilt on change)    |
   |   - POST /api/grounds, /api/teams       Static /catalog.json     |
   |   - GET  /api/export, POST /api/import                           |
   |        |                     |                                   |
   |   Lookup service        Stats module (pure functions;            |
   |   (normalise, map IDs,   the same code runs in the demo)         |
   |    suggest ground)                                               |
   +--------|---------------------|-----------------------------------+
            | HTTPS + API key     | SQL (Neon serverless driver)
            v                     v
   football-data.org        NEON POSTGRES
   (free tier)              users, accounts, teams, grounds,
                            ground_names, team_home_grounds,
                            competitions, external_ids,
                            attendances, lookup_cache

   Offline, on the author's machine (not deployed):
   Wikidata query script --> data/seed/*.json (committed snapshot)
                         --> seed script --> Neon
```

### Data model

All tables use the site's own IDs. Provider IDs live only in `external_ids`.

*   **users**: internal ID, handle (unique; used in the public URL), display
    name, `profile_public` (default false).
*   **accounts**: Auth.js's table linking a Google or GitHub account to a user.
    It is the only place the sign-in provider's ID is stored, so changing
    provider never touches match data.
*   **competitions**: name, country, type (`league`, `cup`, `continental`,
    `international`, `friendly`), tier (nullable). Only leagues are filled in
    for version 1; the other types exist so cups can be added later without a
    migration.
*   **teams**: name, short name, country, kind (`club` or `national`),
    Wikidata QID (nullable), `created_by_user_id` (null for catalog teams,
    set for teams a user created), and `merged_into_id` (so a duplicate can
    later point at the team it was merged into). Search uses a separate
    **team_aliases** table of lower-cased, accent-stripped alternative names
    ("Man Utd", "Atletico Madrid").
*   **grounds**: a physical stadium. Latitude and longitude, city, country,
    IANA time zone (for example `America/Argentina/Buenos_Aires`), opened and
    closed dates (nullable), Wikidata QID (nullable), `created_by_user_id`.
    Per the ground rule, a new stadium or a full rebuild on the same site is a
    new row. A temporary home is its own row.
*   **ground_names**: dated names for a ground (`name`, `valid_from`,
    `valid_to`). A sponsor rename adds a row here instead of creating a new
    ground.
*   **team_home_grounds**: `team_id`, `ground_id`, and a date range. A
    database rule (a Postgres exclusion constraint, using the `btree_gist`
    extension) refuses two overlapping ranges for the same team. Ground-share
    clubs are allowed, because the rule is per team, not per ground. This
    table is only used to **suggest** a ground. A logged match always stores
    its own ground.
*   **external_ids**: `entity_type` (team, competition, ground or match),
    `entity_id`, `source` (for example `football-data`, `wikidata`) and
    `external_id`. Each source's ID is unique per entity type.
*   **attendances**: one row per match a user attended. Per the brief's
    decision, it stores its own copy of the match details:
    *   `user_id`, `home_team_id`, `away_team_id`, `ground_id`,
        `competition_id` (nullable), `stage_label` (nullable, for example
        "Play-off final").
    *   `local_date`, `kickoff_utc` (nullable), and `date_precision` (`day`,
        `month` or `year`, for old matches with only an approximate date).
    *   `status`: `played`, `abandoned`, `postponed`, `cancelled` or
        `awarded`.
    *   The score in parts: regular time, extra time and shootout, each for
        home and away, all nullable. For an abandoned match, regular time holds
        the score at the moment of abandonment.
    *   `source` (`lookup` or `manual`) and `source_match_id` (the
        football-data.org match ID, used by the "refresh from source" button).
    *   `ground_source` (`provider_venue`, `home_ground_history` or `user`).
    *   **Copied names:** `home_team_name`, `away_team_name` and `ground_name`
        hold the names as they were when the match was logged. For the
        ground, that is its name valid on the match date. Pages show these
        copied names.
        *   The links to `teams` and `grounds` are still used for counting
            distinct grounds, for map coordinates and for search.
        *   A later fix in the catalog, such as a corrected spelling or a
            merged duplicate team, doesn't change matches already logged. The
            user applies it on purpose with "Update names from catalog" on the
            match's edit page.
        *   This was decided by the author when the draft was checked against
            the brief.
    *   `hidden` (default false), `notes`, and timestamps.
    *   A unique rule on (`user_id`, `local_date`, `home_team_id`,
        `away_team_id`) stops the same match being logged twice, whether it
        came from lookup or manual entry. When saving, the app also warns if
        the same two teams are already logged on the day before or after,
        which catches time-zone mismatches.
*   **lookup_cache**: the raw football-data.org response for each date
    requested, with the time it was fetched. It saves quota, and it doubles as
    a source of recorded responses for tests. Keeping it may depend on the
    provider's terms (see Open Questions).

### How a lookup works

1.  The user picks a local date; the default is today.
2.  The server asks football-data.org for matches from the day before to the
    day after that date in UTC. One request with a date range is assumed,
    which is an open question. It keeps only matches whose kickoff, converted
    to the local time zone of the venue, falls on the chosen date. This stops
    an evening kickoff in Buenos Aires or Los Angeles appearing under the
    wrong day.
3.  The cache rules:
    *   a date more than 3 days in the past is fetched once and then always
        served from `lookup_cache`;
    *   today and the previous 3 days are refetched if the saved copy is more
        than 1 hour old.
4.  Each provider team ID is mapped to an internal team through
    `external_ids`. An unmapped team, for example newly promoted, is shown
    under the provider's name and marked "not linked." The user can link it
    to a catalog team or create one, and the link is saved for next time.
5.  For each match, a ground is suggested in this order:
    1.  the provider's venue name matched against `ground_names`, if the
        provider sends a venue;
    2.  otherwise the home team's ground from `team_home_grounds` on that
        date;
    3.  otherwise no suggestion, and the user picks the ground.
6.  The user taps a match, confirms or changes the ground, and taps "Log."
    The server copies the details into a new `attendances` row. After that the
    match never depends on the provider.
7.  **Failures:**
    *   an error code, a timeout over 5 seconds, a "too many requests"
        response, or a response that doesn't have the expected shape all
        count as failures;
    *   the user sees a plain-language message and the manual form, with the
        date kept;
    *   an empty but valid list ("no matches in covered leagues on this date")
        is not a failure. It leads to manual entry with the date filled in.

### Manual entry and the catalog

*   **The catalog** is the full set of teams, grounds and competitions for the
    14 leagues: the nine looked-up leagues, including the Championship, and the
    five manual-only ones. It comes from a dated Wikidata snapshot committed to the repo
    under `data/seed/`. A separate, hand-edited overrides file holds
    corrections and survives a new snapshot.
*   **The links to provider IDs** come from a hand-checked CSV mapping
    football-data.org team IDs to catalog teams, about 180 rows for the current
    teams in the nine looked-up leagues. It grows by a few rows a season as
    teams are promoted.
*   **Seeding:** a seed script loads the catalog and links into Neon. The same
    data is published as a static `catalog.json`, so the phone can search
    teams and grounds offline.
*   **Search** ignores case and accents, and matches aliases.
*   **Adding missing teams and grounds:**
    *   A team not in the catalog can be created in place. It belongs to its
        creator.
    *   A ground not in the catalog is created by dropping a pin on the map.
        The time zone is worked out from the coordinates by a bundled
        time-zone lookup library, with no outside calls.

### Stats

*   Stats are calculated whenever they are shown, never stored. A correction or
    a hidden match changes them straight away.
*   The rules come from the brief:

    | Status | Counts as a match and a ground? | Goals counted |
    | --- | --- | --- |
    | Played | Yes | Regular time plus extra time, own goals included, shootout kicks excluded |
    | Abandoned | Yes | Goals up to the abandonment |
    | Postponed, cancelled, or awarded without being played | No | None |

*   The stats module is pure TypeScript functions over a list of attendances.
    The server, the pre-built profile pages and demo mode all run the same
    code, and the tricky-match test suite tests it directly.

### Demo mode

*   The logging screens are written against one `AttendanceStore` interface.
*   Signed-in users get `ServerStore`, which calls the API. Demo visitors get
    `BrowserStore`, which keeps everything in the browser's IndexedDB storage.
*   In the demo, lookups read a small set of recorded football-data.org
    responses bundled with the site for a few sample dates. No API key is
    exposed and no quota is used.
*   A "Reset demo" button clears the browser storage.

### Offline behaviour

*   A service worker caches the app shell and `catalog.json`, so the manual
    form and team and ground search work without signal.
*   A match logged offline is saved in IndexedDB as "waiting to send." It is
    sent when the site is next open with a connection. Background sync is not
    relied on, because iPhone Safari doesn't support it.
*   If the server rejects a queued entry as a duplicate, the user is told and
    nothing is lost.

### Public profile

*   `/u/<handle>` is built ahead of time.
*   **When it is rebuilt:** when the owner changes any attendance or their
    privacy settings, the server marks that page out of date. Vercel rebuilds
    it in the background and keeps serving the previous version meanwhile.
*   **What it shows:** only when `profile_public` is true, and only non-hidden
    matches. A private profile returns "not found," so nobody can tell whether
    a handle exists.
*   The map runs in the visitor's browser from point data embedded in the page.

### Sign-in and security

*   Auth.js handles Google and GitHub sign-in.
*   **The approved list:** a sign-in check compares the account's verified
    email against an `ALLOWED_EMAILS` environment variable and refuses
    everyone else.
*   Every database query behind sign-in is filtered by the signed-in user's ID
    on the server.
*   The football-data.org API key lives only in a server environment variable
    and is never sent to the browser.

### Export and import

*   `GET /api/export` downloads all of the user's matches, plus any teams and
    grounds they created, as one versioned JSON file.
*   `POST /api/import` accepts the same file. Import skips matches that already
    exist, using the same uniqueness rule as logging.
*   This is the long-term backup. It also lets a user take their data
    elsewhere and makes moving to a new host straightforward. The round trip
    (export, wipe, import, identical stats) is a test.

### Observability

*   There are no scheduled jobs, so nothing can fail unattended.
*   Lookup failures are written to the server log with the date requested, the
    status code and the response time. Vercel keeps these logs. They are also
    shown to the user at the moment of failure.
*   A signed-in `/status` page shows:
    *   the most recent lookup per date;
    *   the request-limit headers from the last response;
    *   how many provider teams are still unlinked.

## Alternatives Considered

### Alternative A: A native mobile app

*   **Pros**: Better at the in-stadium moment: GPS, offline storage, push
    notifications and a home-screen icon all come built in.
*   **Cons**: It competes head-on with existing mobile apps such as Futbology.
    It is harder to share, because viewers need to install it, and search
    engines can't index it. It is slower for typing in years of past matches.
*   **Reason for Rejection**: Rejected by author: the goal is a web version,
    because no web version of this kind of tracker was found. The weaker
    in-stadium experience is reduced by installing the site to the home screen
    and by the offline behaviour in the Technical Plan.

### Alternative B: Matching the full feature set of existing apps

*   **Pros**: Feature parity would give existing users fewer reasons not to
    switch.
*   **Cons**: It means a social feed, badges, leaderboards, GPS check-in, push
    notifications and fixtures for over a thousand leagues. That is far beyond
    what one developer can build and run for $0.
*   **Reason for Rejection**: Rejected by author: too large for a first
    version. Version 1 covers logging, grounds, stats and a public profile.

### Alternative C: A nightly sync of every covered league

*   **Pros**: Every fixture is already in the database when the user logs, so
    logging never waits on an outside API. It is also a visible data-pipeline
    piece for a portfolio.
*   **Cons**: One user logs a few dozen matches a year, so almost all synced
    data would never be read. It needs a free scheduled job, and these can be
    switched off without notice: GitHub disables scheduled workflows in public
    repos after about 60 days without commits. It also needs monitoring for
    silent failures and handling for season rollovers at different times of
    year. Keeping a full copy of provider data adds exposure under the
    provider's terms.
*   **Reason for Rejection**: Rejected by author: looking a match up when it
    is logged is simpler, needs no scheduled job, and fits a log filled in
    after the fact.

### Alternative D: API-Football for Argentina, MLS, Liga MX, Belgium and Turkey

*   **Pros**: Automatic lookup for five more leagues. It claims over 1,200
    leagues and allows 100 requests a day on its free plan.
*   **Cons**: Several reviewers recalled that its free plan only serves a
    fixed set of past seasons, possibly not the current one. A second source
    doubles the work of matching teams and matches across providers. It
    reports errors inside normal "200 OK" responses, which makes failures easy
    to miss.
*   **Reason for Rejection**: Rejected by author: those five leagues are
    manual entry only. Manual entry for them uses the Wikidata catalog, so it
    means picking from lists rather than typing names.

### Alternative E: Paid data APIs (for example Sportmonks, from €29 a month)

*   **Pros**: Wider and more reliable coverage, including venues and lower
    leagues, under clear commercial terms.
*   **Cons**: A monthly cost from the first day, which grows as leagues are
    added.
*   **Reason for Rejection**: Rejected by author: the budget is strictly $0 a
    month for now.

### Alternative F: Open sign-up in version 1

*   **Pros**: Anyone could use the site from launch, and real users would be a
    stronger portfolio signal.
*   **Cons**: It brings account management, spam handling, privacy duties
    under GDPR for UK and EU users, moderation of user-created teams and
    grounds, and more load on the free API and database limits. None of that
    serves the first success criterion, which is that the author uses it.
*   **Reason for Rejection**: Rejected by author: version 1 is for one user,
    with sign-in limited to an approved list. Every row still carries a user
    ID, so opening sign-up later doesn't need a redesign. Demo mode lets
    visitors try the logging flow without an account.

### Alternative G: Cloudflare Pages, Workers and D1 (SQLite)

*   **Pros**: Nothing pauses or sleeps on the free plan. There is no monthly
    compute allowance to run out. One provider covers hosting, API and
    database, and a backup is a single SQLite file. The plan's limits are
    friendlier if the site ever earns money.
*   **Cons**: Workers aren't full Node.js, so some libraries don't run. The
    free plan allows about 10 ms of CPU per request. Fewer employers recognise
    the stack. SQLite can't enforce "a team has no two overlapping home
    grounds" in the database; the app would have to check it.
*   **Reason for Rejection**: Rejected by author: Next.js with Postgres is the
    stack most often named in the full-stack roles the portfolio targets.
    Postgres can also enforce the ground-history rule itself. A Neon database
    that sleeps is acceptable, because public pages are built ahead of time
    and Neon wakes up by itself.

### Alternative H: A static frontend with Supabase (Postgres plus built-in sign-in)

*   **Pros**: The least backend code to write, because sign-in and basic data
    access come ready-made. It is still Postgres underneath.
*   **Cons**: A free project pauses after about 7 days without activity, and
    logging then stops until it is un-paused by hand. That is likely in the
    off-season. Less backend code also means less to show employers for a
    full-stack role. Access rules tend to end up as Supabase-specific
    database policies, which makes moving away harder.
*   **Reason for Rejection**: Rejected by author: the pause rule conflicts with
    the "it works" success criterion at exactly the moment it matters, the
    first match back after a quiet spell.

### Alternative I: Shared match records instead of self-contained attendances

*   **Pros**: Logged matches point at one shared match record. A score
    correction from the provider would update every user's copy at once, and
    a shared catalog would make a richer data story.
*   **Cons**: It needs merge logic for duplicate matches, a full mapping layer
    for provider match IDs, and rules for when a user's correction conflicts
    with the shared record. Losing the provider could also leave attendances
    pointing at matches nobody can refresh.
*   **Reason for Rejection**: Rejected by author: each attendance stores its
    own copy of the match details. With one user there is nothing to share.
    The copy keeps the history correct if football-data.org disappears. A
    manual "refresh from source" button covers later corrections.

### Alternative J: Keeping the log in git and building a static site from it

*   **Pros**: No database, no sign-in and nothing that can pause. It could be
    built in a weekend and costs nothing to run.
*   **Cons**: Logging from a phone at the stadium means committing to a repo,
    which needs a token and a custom write path. It has no accounts or API to
    show employers. It doesn't grow to more users.
*   **Reason for Rejection**: Rejected by author: it is too weak a signal for
    full-stack roles, and it doesn't fit logging from a phone. It was raised
    by a reviewer during brainstorming and not taken forward. The design keeps
    its main strength by building public pages ahead of time.

--------------------------------------------------------------------------------

## Non-Functional Requirements

*   **Security and privacy**
    *   Sign-in is limited to the `ALLOWED_EMAILS` list. Accounts are checked
        on the provider's verified email.
    *   Every signed-in API route calls one `requireUser()` helper and filters
        every query by that user's ID. No route trusts a user ID sent by the
        browser.
    *   The football-data.org key exists only in server environment variables.
    *   Profiles are private by default. A private profile and a handle that
        doesn't exist both return the same "not found" page.
    *   The test-only sign-in used by end-to-end tests is turned on only when
        `E2E_TEST_AUTH=1` and the app is not running in production. The build
        fails if both are true.
    *   No analytics or third-party scripts. The only outside requests from the
        browser are map tiles from OpenFreeMap.
*   **Performance**
    *   Public pages come from Vercel's CDN, with no database call per visit.
    *   Signed-in pages should respond within 1.5 seconds when the database is
        awake. The first request after Neon has gone to sleep may take about 1
        second longer.
    *   A lookup request has a 5-second time limit before falling back to
        manual entry.
    *   `catalog.json` should stay under 300 KB compressed, so it caches on a
        phone without trouble.
*   **Rollout and rollback**
    *   Every push to `main` deploys to Vercel production. Pull requests get
        preview deployments that use a separate Neon branch (a copy of the
        database), so production data is never used for previews.
    *   Database migrations only move forward. Each must keep working with the
        code version deployed before it, so rolling back the app in Vercel
        (one click to the previous deployment) never meets a schema it can't
        read.
    *   Download an export before running any migration on production. It is
        the restore point if Neon's short free-plan restore window has passed.

--------------------------------------------------------------------------------

### Additional Resources

*   [concepts_brief.md](./concepts_brief.md): brainstorm brief, decisions and
    reviewer findings (2026-12-07).
*   football-data.org API v4 documentation and free-tier terms (to be read;
    see Open Questions).
*   Wikidata Query Service (SPARQL) and its usage policy.
*   OpenFreeMap terms and MapLibre GL JS documentation.
*   Neon free-plan limits, Vercel Hobby plan limits and fair-use terms.
*   Auth.js and Drizzle ORM documentation.

### Future Improvements

*   **CSV import** from the author's existing spreadsheets, with a validation
    report before anything is saved.
*   **A season checklist**: pick a club and season, then tick the matches
    attended. A faster way to fill in history.
*   **Cups, European competitions and internationals** in lookup and the
    catalog. The data model already supports them.
*   **A merge tool** for duplicate teams and grounds. The data model already
    has `merged_into_id`.
*   **A "goals I actually saw" correction** per match, for fans who left
    early.
*   **A delay before new matches appear publicly**, and an option to show only
    the month.
*   **Open sign-up**, once moderation, privacy duties and free-plan limits are
    planned for.
*   **A free source for the five manual-only leagues**, such as TheSportsDB,
    if its coverage and terms check out.
*   **Automated off-site backups**, if downloading the export by hand turns out
    to be unreliable.

--------------------------------------------------------------------------------

## Detailed Implementation Plan

Conventions used throughout:

*   **Package manager:** pnpm.
*   **Language:** TypeScript in strict mode everywhere.
*   **Next.js:** the current stable major version at project start, pinned.
*   **Paths** are relative to the repository root.
*   **The public name** is not chosen yet. All code reads it from one constant,
    `APP_NAME` in `src/config/app.ts`, so choosing it later is a one-line
    change. Until it is chosen, no package name, OAuth app name or domain uses
    "Groundhopper."

### Build order

Each step ends with its tests passing.

1.  **Project skeleton and CI.** Repo setup, lint, type checks and empty test
    suites running in GitHub Actions.
2.  **Database schema, migrations and the seed pipeline.** Wikidata snapshot,
    hand-curated files, and the seed script. Ground-history database tests.
3.  **Pure logic.** Name normalisation, time zones, and stats with the
    30-match golden test.
4.  **Sign-in** with the approved list.
5.  **Manual logging end to end.** Catalog search, create team or ground, save
    a match, match list and editing.
6.  **Lookup.** football-data.org client, cache, local-date filtering, ground
    suggestion, team linking, and failure fallback.
7.  **Public profile and map.** Built ahead of time and rebuilt on change.
8.  **Demo mode.** Browser store and recorded sample data.
9.  **Offline.** Service worker, offline catalog, and the queue of entries
    waiting to send.
10. **Export and import, the `/status` page, the data-sources page, README
    and decision records.**

### Target Files to Create/Modify

All files are new; the repository is empty.

#### Repository root

##### 1. `package.json` (Create)

*   **Type / Scope**: Build configuration.
*   **Proposed Changes**: Dependencies:
    *   `next`, `react`, `react-dom`
    *   `next-auth` (Auth.js) and `@auth/drizzle-adapter`
    *   `drizzle-orm` and `drizzle-kit`
    *   `@neondatabase/serverless`
    *   `zod` for validating input and provider responses
    *   `maplibre-gl`
    *   `idb` for IndexedDB
    *   `@date-fns/tz` and `date-fns` for time zones
    *   `@photostructure/tz-lookup` (coordinates to time zone, offline)
    *   `tailwindcss`
    *   Dev dependencies: `vitest`, `@playwright/test`, `eslint`,
        `typescript`, `tsx` (runs scripts)

    Scripts:
    *   `dev`, `build` (runs `catalog:build` first), `start`
    *   `lint`, `typecheck`, `test` (Vitest), `test:e2e` (Playwright)
    *   `db:generate`, `db:migrate`, `db:seed`
    *   `wikidata:snapshot`, `catalog:build`, `fixtures:record`

##### 2. `pnpm-lock.yaml` (Create, generated)

*   **Type / Scope**: Lockfile.
*   **Proposed Changes**: Pins every dependency version so builds are
    repeatable.

##### 3. `tsconfig.json` (Create)

*   **Type / Scope**: TypeScript configuration.
*   **Proposed Changes**: Strict mode, `noUncheckedIndexedAccess`, and the path
    alias `@/*` → `src/*`.

##### 4. `next.config.ts` (Create)

*   **Type / Scope**: Next.js configuration.
*   **Proposed Changes**:
    *   Response headers for `/sw.js`: `Service-Worker-Allowed: /` and no
        caching, so updates to the service worker are picked up.
    *   A content security policy that only allows map tiles from OpenFreeMap.
    *   A build-time check that fails if `E2E_TEST_AUTH=1` is set in a
        production build.

##### 5. `postcss.config.mjs` and `src/app/globals.css` (Create)

*   **Type / Scope**: Styling.
*   **Proposed Changes**: Tailwind setup. `globals.css` holds the Tailwind
    import and the base styles for the map container.

##### 6. `eslint.config.mjs` (Create)

*   **Type / Scope**: Lint configuration.
*   **Proposed Changes**:
    *   Next.js and TypeScript rule sets.
    *   A rule forbidding imports from `src/server/**` in client components.
        This keeps the API key and database code out of the browser bundle.

##### 7. `vitest.config.ts` (Create)

*   **Type / Scope**: Test configuration.
*   **Proposed Changes**:
    *   Two projects: `unit` (no database) and `db`, which needs a
        `TEST_DATABASE_URL` pointing at a disposable Postgres.
    *   Coverage on `src/lib/**` and `src/server/**`, with an 80% line
        threshold.

##### 8. `playwright.config.ts` (Create)

*   **Type / Scope**: End-to-end test configuration.
*   **Proposed Changes**:
    *   Starts the app with `E2E_TEST_AUTH=1` and `FOOTBALL_DATA_BASE_URL`
        pointing at the local mock server (file 61).
    *   Runs two browser profiles: desktop Chromium, and mobile WebKit sized
        as an iPhone.

##### 9. `drizzle.config.ts` (Create)

*   **Type / Scope**: Migration configuration.
*   **Proposed Changes**: Points at `src/db/schema.ts`, writes migrations to
    `drizzle/`, and reads `DATABASE_URL_UNPOOLED`. Migrations need a direct,
    non-pooled connection.

##### 10. `.env.example` (Create)

*   **Type / Scope**: Configuration documentation.
*   **Proposed Changes**: Lists every environment variable with a one-line
    explanation and no values:
    *   `DATABASE_URL`, `DATABASE_URL_UNPOOLED`
    *   `AUTH_SECRET`
    *   `AUTH_GOOGLE_ID`, `AUTH_GOOGLE_SECRET`
    *   `AUTH_GITHUB_ID`, `AUTH_GITHUB_SECRET`
    *   `ALLOWED_EMAILS` (comma-separated)
    *   `FOOTBALL_DATA_API_KEY`
    *   `FOOTBALL_DATA_BASE_URL` (defaults to the real API; tests override it)
    *   `E2E_TEST_AUTH`

##### 11. `.gitignore` (Create)

*   **Type / Scope**: Repository hygiene.
*   **Proposed Changes**: Ignores `.env*` except `.env.example`, `.next/`,
    `node_modules/`, test reports, `public/catalog.json` (generated at build),
    and export files.

##### 12. `README.md` (Create)

*   **Type / Scope**: Documentation. This is what employers read.
*   **Proposed Changes**:
    *   What the site does and a link to the live demo.
    *   The data-flow diagram from this design.
    *   How to run it locally without any API keys (seed plus recorded
        fixtures).
    *   How to run the tests.
    *   Links to the decision records.
    *   A data sources and attribution section.

##### 13. `LICENSE` (Create)

*   **Type / Scope**: Legal.
*   **Proposed Changes**: The MIT licence for the code. It states that the
    files in `data/seed/` keep their source licences: Wikidata is CC0, and
    the curated files are the author's own.

##### 14. `docs/decisions/0001-stack.md`, `0002-self-contained-attendances.md`, `0003-ground-model.md`, `0004-lookup-at-logging.md`, `0005-two-rendering-rules.md` (Create)

*   **Type / Scope**: Architecture decision records.
*   **Proposed Changes**: One page each, covering the context, the decision,
    the alternatives and the consequences. The content comes from this
    design's Technical Plan and Alternatives sections. Employers read these to
    see the reasoning.

##### 15. `.github/workflows/ci.yml` (Create)

*   **Type / Scope**: Continuous integration.
*   **Proposed Changes**:
    *   Runs on every push and pull request.
    *   A Postgres 16 service container.
    *   Steps: install, `lint`, `typecheck`, `db:migrate` against the container,
        `test` (unit and db), `build`, then `test:e2e` against the built app
        with the mock football-data server.
    *   No secrets are needed. This is how the repo meets goal 12.

#### Database

##### 16. `src/db/schema.ts` (Create)

*   **Type / Scope**: Drizzle table definitions.
*   **Proposed Changes**: Defines the tables from the Technical Plan's data
    model.
    *   **Enums:** competition type, team kind, attendance status, date
        precision, source, and ground source.
    *   **Auth.js tables:** `users` (with `handle`, `display_name`,
        `profile_public` added), `accounts`, `sessions` and
        `verification_tokens`.
    *   **Catalog:** `competitions`, `teams`, `team_aliases`, `grounds`,
        `ground_names`, `team_home_grounds`, `external_ids`.
    *   **User data:** `attendances`.
    *   **Cache:** `lookup_cache` (`source`, `request_date`, `payload` as
        JSONB, `http_status`, `rate_limit_remaining`, `fetched_at`).
    *   **Indexes:** `attendances(user_id, local_date)`,
        `team_aliases(normalized_alias)`, and
        `external_ids(source, entity_type, external_id)`, which is unique.

##### 17. `src/db/client.ts` (Create)

*   **Type / Scope**: Database connection.
*   **Proposed Changes**: Creates one Drizzle instance on the Neon serverless
    driver using `DATABASE_URL` (pooled). Server-only: it imports
    `server-only` so a client import fails the build.

##### 18. `drizzle/0000_init.sql` (Create, generated)

*   **Type / Scope**: Migration.
*   **Proposed Changes**: Generated by `drizzle-kit` from the schema.

##### 19. `drizzle/0001_constraints.sql` (Create, hand-written)

*   **Type / Scope**: Migration.
*   **Proposed Changes**: Rules Drizzle can't express:
    *   Enable `btree_gist`.
    *   Add the exclusion constraint on `team_home_grounds`: the same
        `team_id` with overlapping `daterange` periods is refused.
    *   Add the same kind of constraint on `ground_names`, so one ground can't
        have two names over the same period.
    *   Unique (`user_id`, `local_date`, `home_team_id`, `away_team_id`) on
        `attendances`.
    *   Check constraints:
        *   home team is not the away team;
        *   scores are 0 or more;
        *   both sides of each score part are set together or both empty;
        *   `valid_to` is after `valid_from`.

        There is no rule tying shootouts to extra time, because some
        play-offs go straight to penalties after 90 minutes. MLS Cup Round
        One matches do, for example.

#### Configuration and shared logic

##### 20. `src/config/app.ts` (Create)

*   **Type / Scope**: App constants.
*   **Proposed Changes**:
    *   `APP_NAME` (a placeholder until the name is chosen).
    *   `MAP_MODE`: `tiles` (OpenFreeMap) or `outline` (fallback only).
        Defaults to `tiles`.
    *   `LOOKUP_COMPETITIONS`, mapping football-data.org competition codes
        `PL`, `ELC`, `PD`, `BL1`, `SA`, `FL1`, `DED`, `PPL` and `BSA` to
        catalog competitions. `ELC` is removed if the free tier doesn't cover
        it.
    *   Cache times: 3 days and 1 hour.
    *   The lookup time limit: 5 seconds.

##### 21. `src/lib/normalize.ts` (Create)

*   **Type / Scope**: Shared logic, used on both server and client.
*   **Proposed Changes**: `normalizeName(text)`:
    *   lower-cases the text;
    *   removes accents;
    *   converts the Turkish dotted and dotless "i" both to plain "i";
    *   turns punctuation into spaces and collapses repeated spaces.

    Used for alias storage, server search and offline search, so all three
    agree.

##### 22. `src/lib/timezone.ts` (Create)

*   **Type / Scope**: Shared logic.
*   **Proposed Changes**:
    *   `localDateOf(kickoffUtc, ianaZone)`
    *   `utcWindowForLocalDate(localDate)`: the previous day through the next
        day.
    *   `zoneForCoordinates(lat, lng)`: wraps `@photostructure/tz-lookup`.

##### 23. `src/lib/stats.ts` (Create)

*   **Type / Scope**: Shared pure logic.
*   **Proposed Changes**:
    *   `computeStats(attendances)` returns: match count, distinct grounds,
        goals, countries, and grounds per competition.
    *   It applies the counting table in the Technical Plan.
    *   Hidden attendances are excluded only when the caller asks for the
        public view.
    *   No database or network access, so the server, profile pages and demo
        mode all use it.

##### 24. `src/lib/attendance-types.ts` (Create)

*   **Type / Scope**: Shared types and validation.
*   **Proposed Changes**:
    *   Zod schemas and TypeScript types for a new or edited attendance, a
        lookup candidate, and the export file format, which has a `version`
        field starting at 1.
    *   Validation rules:
        *   the date can't be in the future unless the status is `postponed`;
        *   regular-time scores are required when the status is `played`;
        *   no scores are allowed for `postponed` or `cancelled`.

#### football-data.org integration

##### 25. `src/lib/football-data/client.ts` (Create)

*   **Type / Scope**: Server-only API client.
*   **Proposed Changes**:
    *   `fetchMatches(dateFrom, dateTo)` calls the `/v4/matches` endpoint with
        the `X-Auth-Token` header and a 5-second abort.
    *   It returns either the parsed response plus the rate-limit headers, or
        a typed failure: `timeout`, `rate_limited`, `http_error`, `bad_shape`.
    *   The base URL comes from `FOOTBALL_DATA_BASE_URL`.

##### 26. `src/lib/football-data/schema.ts` (Create)

*   **Type / Scope**: Response validation.
*   **Proposed Changes**:
    *   Zod schema for only the fields used: match ID, `utcDate`, `status`,
        competition code, home and away team IDs and names, the score in
        parts (full time, extra time, penalties), and venue if present.
    *   A response that fails the schema counts as `bad_shape`.

##### 27. `src/lib/football-data/normalize.ts` (Create)

*   **Type / Scope**: Mapping logic.
*   **Proposed Changes**:
    *   Converts a provider match into a lookup candidate.
    *   Provider statuses map to the site's statuses. For example, `FINISHED`
        becomes `played`, `POSTPONED` becomes `postponed`, `SUSPENDED` becomes
        `abandoned` and `AWARDED` becomes `awarded`. Statuses meaning
        "scheduled" or "in play" are kept, with the score left empty.
    *   The provider's full-time score includes extra time, so the
        regular-time score is worked out by subtracting extra-time goals when
        the response gives them separately. The exact score fields are
        confirmed during the free-tier checks.

##### 28. `src/server/lookup.ts` (Create)

*   **Type / Scope**: Lookup service.
*   **Proposed Changes**: `lookupDate(localDate)`:
    1.  Reads `lookup_cache` and applies the cache rules.
    2.  Fetches when needed and stores the raw response with its status and
        rate-limit headers.
    3.  Converts each match through `normalize.ts`.
    4.  Maps team IDs through `external_ids`; unmatched teams are marked "not
        linked."
    5.  Calls `suggestGround`.
    6.  Converts kickoff to local date using the suggested ground's time zone,
        or the competition country's main zone if there's no ground, and keeps
        only the chosen date.
    7.  Returns candidates grouped by competition.

    On any failure it returns the failure type and logs date, type, status and
    response time.

##### 29. `src/server/ground-suggest.ts` (Create)

*   **Type / Scope**: Domain logic.
*   **Proposed Changes**: `suggestGround(homeTeamId, localDate, providerVenueName?)`
    returns a ground and how it was found:
    1.  the provider venue matched against normalized `ground_names` valid on
        that date;
    2.  otherwise, `team_home_grounds` containing that date;
    3.  otherwise, none.

#### Server operations

##### 30. `src/server/require-user.ts` (Create)

*   **Type / Scope**: Auth helper.
*   **Proposed Changes**: Returns the signed-in user's ID or throws a 401
    error. Every signed-in route and page calls it first.

##### 31. `src/server/attendances.ts` (Create)

*   **Type / Scope**: Domain service.
*   **Proposed Changes**:
    *   **Create, update and delete** a user's attendance.
        *   On create, it checks for a match with the same two teams on the
            day before or after and returns a warning the user must confirm.
        *   A violation of the database's unique rule becomes a clear
            "already logged" error.
        *   On create, it copies the current team names and the ground's name
            valid on the match date into the copied-name columns.
    *   **`refreshFromSource(id)`** re-runs the lookup for that date and
        updates score and status from the provider. It never changes the
        ground or the copied names.
    *   **`updateNamesFromCatalog(id)`** overwrites the copied names with the
        catalog's current team names and the ground's name valid on the match
        date. It only runs when the user asks.
    *   After any change, it marks the owner's profile page out of date by
        revalidating the `profile:<userId>` tag.

##### 32. `src/server/catalog.ts` (Create)

*   **Type / Scope**: Domain service.
*   **Proposed Changes**:
    *   **`searchCatalog(query, kind)`**: matches the normalized prefix and
        substring against `team_aliases` or `ground_names`. Covers catalog
        entries plus the user's own creations, up to 20 results.
    *   **`createTeam`** and **`createGround`**: owned by the user. A ground's
        time zone comes from `zoneForCoordinates`.
    *   **`linkProviderTeam(providerId, teamId)`**: writes `external_ids`.

##### 33. `src/server/export-import.ts` (Create)

*   **Type / Scope**: Domain service.
*   **Proposed Changes**:
    *   **Export:** the user's attendances, including their copied names, plus
        any teams and grounds they created, in export format version 1.
        Catalog entities are referenced by Wikidata QID and name, so the file
        still makes sense against a new database.
    *   **Import:** validates the file, re-creates the user's own entities,
        resolves catalog references by QID, and skips duplicate matches.
        Returns counts of created, skipped and failed records.

##### 34. `src/server/profile.ts` (Create)

*   **Type / Scope**: Data loader.
*   **Proposed Changes**: `loadPublicProfile(handle)` returns null unless the
    profile is public. Otherwise it returns the user's non-hidden attendances,
    with their copied names and each ground's coordinates, plus the output of
    `computeStats`.

#### API routes (all signed-in only, except Auth.js)

##### 35. `src/auth.ts` and `src/app/api/auth/[...nextauth]/route.ts` (Create)

*   **Type / Scope**: Authentication.
*   **Proposed Changes**:
    *   Auth.js with the Google and GitHub providers and the Drizzle adapter.
    *   JWT sessions, so a page load doesn't need a database lookup for the
        session.
    *   A `signIn` callback allows only verified emails in `ALLOWED_EMAILS`.
    *   A test-only credentials provider is registered when `E2E_TEST_AUTH=1`
        and not in production.
    *   On first sign-in, a handle is generated from the email's local part;
        the user can change it in settings.

##### 36. `src/app/api/lookup/route.ts` (Create)

*   **Type / Scope**: API route.
*   **Proposed Changes**: `GET ?date=YYYY-MM-DD` calls `lookupDate`. It returns
    `200` with candidates or `200` with `{failure}`, so the client can always
    fall back to manual entry. It returns `400` for a bad date.

##### 37. `src/app/api/attendances/route.ts`, `src/app/api/attendances/[id]/route.ts`, `src/app/api/attendances/[id]/refresh/route.ts` (Create)

*   **Type / Scope**: API routes.
*   **Proposed Changes**:
    *   `POST` creates an attendance. It accepts an optional
        `confirmNearDuplicate` flag.
    *   `PATCH` edits one, and `DELETE` removes one.
    *   `POST .../refresh` runs refresh from source.
    *   `POST .../update-names` runs update names from catalog. It lives in
        `src/app/api/attendances/[id]/update-names/route.ts`.
    *   All input is validated with the zod schemas.

##### 38. `src/app/api/catalog/search/route.ts`, `src/app/api/teams/route.ts`, `src/app/api/grounds/route.ts`, `src/app/api/teams/link/route.ts` (Create)

*   **Type / Scope**: API routes.
*   **Proposed Changes**: Thin wrappers over `catalog.ts`.

##### 39. `src/app/api/settings/route.ts` (Create)

*   **Type / Scope**: API route.
*   **Proposed Changes**:
    *   `PATCH` updates handle, display name and `profile_public`.
    *   A handle must be 3–30 characters of lowercase letters, digits and
        hyphens, and must not be on a reserved list (`admin`, `demo`, `api`,
        and so on).
    *   Revalidates both the old and new profile pages.

##### 40. `src/app/api/export/route.ts` and `src/app/api/import/route.ts` (Create)

*   **Type / Scope**: API routes.
*   **Proposed Changes**: Export downloads a dated JSON file. Import accepts a
    file of up to 5 MB and returns the counts.

#### Pages

##### 41. `src/app/layout.tsx`, `src/app/not-found.tsx`, `src/app/manifest.ts` (Create)

*   **Type / Scope**: App shell.
*   **Proposed Changes**:
    *   Root layout with `APP_NAME` and the service-worker registration.
    *   One "not found" page used for missing and private profiles alike.
    *   The web-app manifest, so the site can be installed to the home
        screen.

##### 42. `src/app/page.tsx` (Create)

*   **Type / Scope**: Public page, built ahead of time.
*   **Proposed Changes**: The home page: what the site is, a "Try it" button
    to demo mode, a link to the author's public profile, and a sign-in link.

##### 43. `src/app/demo/page.tsx` (Create)

*   **Type / Scope**: Public page, built ahead of time.
*   **Proposed Changes**: Renders the logging screen and profile view with
    `BrowserStore` and demo lookup. A banner says "Demo — saved only in this
    browser," next to a "Reset demo" button.

##### 44. `src/app/sources/page.tsx` (Create)

*   **Type / Scope**: Public page, built ahead of time.
*   **Proposed Changes**: Data sources and attribution for football-data.org,
    Wikidata, OpenFreeMap, OpenStreetMap contributors and Natural Earth, in
    the wording each one's terms require.

##### 45. `src/app/u/[handle]/page.tsx` (Create)

*   **Type / Scope**: Public page, built ahead of time and rebuilt on change.
*   **Proposed Changes**:
    *   No pages are pre-built at deploy. Each profile is built on its first
        visit, then cached under the tag `profile:<userId>`.
    *   It uses `loadPublicProfile` and calls `notFound()` when that returns
        null.
    *   It renders `ProfileView` and sets share-preview (Open Graph) tags with
        the counts.

##### 46. `src/app/signin/page.tsx` (Create)

*   **Type / Scope**: Page.
*   **Proposed Changes**: Google and GitHub buttons. A refused sign-in shows
    "This site isn't open for sign-ups yet" and a link to the demo.

##### 47. `src/app/(app)/layout.tsx` (Create)

*   **Type / Scope**: Layout for signed-in pages, rendered on each request.
*   **Proposed Changes**: Calls `requireUser()` and redirects to `/signin` if
    the user is signed out. It also has the navigation: Log, Matches,
    Settings, Status.

##### 48. `src/app/(app)/log/page.tsx` (Create)

*   **Type / Scope**: Signed-in page.
*   **Proposed Changes**: Renders `LogScreen` with `ServerStore`. It also
    passes the user's own created teams and grounds, so the client can add
    them to its offline catalog.

##### 49. `src/app/(app)/matches/page.tsx` and `src/app/(app)/matches/[id]/page.tsx` (Create)

*   **Type / Scope**: Signed-in pages.
*   **Proposed Changes**:
    *   The match list, newest first, with filters by season and competition,
        the stats summary and the map.
    *   The edit page for one match: change any field, hide or unhide, refresh
        from source, update names from catalog, delete.

##### 50. `src/app/(app)/settings/page.tsx` (Create)

*   **Type / Scope**: Signed-in page.
*   **Proposed Changes**: Handle, display name, the public profile on/off
    switch with a preview link, export and import.

##### 51. `src/app/(app)/status/page.tsx` (Create)

*   **Type / Scope**: Signed-in page.
*   **Proposed Changes**: The last 20 `lookup_cache` rows (date, status code,
    remaining requests, fetched at), plus the provider teams still unlinked.

#### Client components and stores

##### 52. `src/components/logging/LogScreen.tsx`, `DateBar.tsx`, `MatchList.tsx`, `ConfirmMatch.tsx`, `ManualEntryForm.tsx`, `TeamPicker.tsx`, `GroundPicker.tsx` (Create)

*   **Type / Scope**: React client components.
*   **Proposed Changes**: The logging flow from CUJs 1–3.
    *   `DateBar` defaults to today.
    *   `MatchList` shows candidates grouped by competition, with "not linked"
        markers.
    *   `ConfirmMatch` has the ground prefilled, with its source shown in small
        text ("from match data" or "club's home ground in 2018").
    *   `ManualEntryForm` keeps its state when switched to from a failed
        lookup.
    *   `TeamPicker` and `GroundPicker` search the offline catalog first, then
        the server.
    *   `GroundPicker` can drop a pin to create a ground.
    *   All of them use only the `AttendanceStore` interface, never `fetch`
        directly.

##### 53. `src/components/map/GroundMap.tsx` (Create)

*   **Type / Scope**: React client component.
*   **Proposed Changes**: A MapLibre map with OpenFreeMap tiles. Grounds come
    from a GeoJSON source with clustering on. Tapping a ground shows the matches
    attended there, each with the ground name copied when it was logged. It is loaded only when
    on screen, to keep the first page load light.
    *   It decides which map to show. If `MAP_MODE` in `src/config/app.ts` is
        `outline`, it renders `FallbackMap` straight away.
    *   Otherwise it starts MapLibre and switches to `FallbackMap` if
        MapLibre reports a tile or style loading error, or if no tiles have
        loaded after 8 seconds.

##### 53a. `src/components/map/FallbackMap.tsx`, `src/lib/equirectangular.ts`, `public/world-outline.svg` (Create)

*   **Type / Scope**: React component, shared logic and a static asset.
*   **Proposed Changes**:
    *   **`public/world-outline.svg`**: the Natural Earth 1:110m land outline
        (public domain) in an equirectangular projection. In that projection
        longitude and latitude map straight onto x and y, so no projection
        library is needed. The source and licence are noted on the data
        sources page.
    *   **`equirectangular.ts`**: `toXY(lat, lng, width, height)` turns
        coordinates into pixel positions on the outline.
    *   **`FallbackMap`**: draws the outline with one dot per ground. Grounds
        within about 15 km of each other are drawn as one larger dot with a
        count, so a city with several grounds, like London, stays readable.
        Tapping a dot lists the grounds and matches it covers, the same as
        on the tile map.
    *   It needs no network access beyond the site itself.

##### 54. `src/components/stats/StatsSummary.tsx`, `src/components/stats/GroundList.tsx`, `src/components/profile/ProfileView.tsx` (Create)

*   **Type / Scope**: React components.
*   **Proposed Changes**: The stats and ground list displays. `ProfileView`
    combines stats, ground list and map, and is shared by the public profile
    page and demo mode.

##### 55. `src/stores/attendance-store.ts` (Create)

*   **Type / Scope**: Interface.
*   **Proposed Changes**: The `AttendanceStore` interface:
    *   `lookup(date)`, `list()`, `create(input)`, `update(id, patch)`,
        `remove(id)`
    *   `searchCatalog(query, kind)`, `createTeam(...)`, `createGround(...)`
    *   `linkProviderTeam(...)`

##### 56. `src/stores/server-store.ts` (Create)

*   **Type / Scope**: Client store.
*   **Proposed Changes**:
    *   Implements the interface by calling the API routes.
    *   When the network fails on `create`, it hands the entry to the outbox
        and returns it marked "waiting to send."
    *   When the network fails on `searchCatalog`, it searches the offline
        catalog.

##### 57. `src/stores/browser-store.ts` (Create)

*   **Type / Scope**: Client store for demo mode.
*   **Proposed Changes**:
    *   Implements the interface on IndexedDB.
    *   Lookups read the bundled demo fixtures and run the same normalising
        and ground-suggestion rules, using a copy of the catalog.
    *   It enforces the same uniqueness rule as the server.

##### 58. `src/stores/outbox.ts` and `src/stores/offline-catalog.ts` (Create)

*   **Type / Scope**: Offline support.
*   **Proposed Changes**:
    *   **Outbox:** keeps "waiting to send" entries in IndexedDB. It retries
        them when the page loads, when the browser reports it is back online,
        and every 60 seconds while the site is open. An entry is removed when
        the server accepts it, or reports it as a duplicate (the user is told
        either way).
    *   **Offline catalog:** loads `catalog.json` and the user's own entities
        into memory and searches them with `normalizeName`.

##### 59. `public/sw.js` and `src/components/RegisterServiceWorker.tsx` (Create)

*   **Type / Scope**: Service worker, hand-written and small.
*   **Proposed Changes**:
    *   Caches the app shell, the `/log` page's static assets and
        `catalog.json`.
    *   API calls are never served from cache.
    *   A version string in the file triggers updates.
    *   The registration component only runs in production.

#### Demo data

##### 60. `src/demo/fixtures/*.json` and `src/demo/demo-lookup.ts` (Create)

*   **Type / Scope**: Bundled sample data.
*   **Proposed Changes**:
    *   Recorded football-data.org responses for three sample dates. Chosen to
        include a Premier League weekend, a Brazilian evening kickoff, and a
        match with extra time.
    *   `demo-lookup.ts` serves them by date, and shows "no sample data for
        this date — try manual entry" otherwise.
    *   Before bundling, check that the provider's terms allow including a
        few recorded responses.

#### Data pipeline (runs on the author's machine, not deployed)

##### 61. `scripts/mock-football-data.ts` (Create)

*   **Type / Scope**: Test tool.
*   **Proposed Changes**: A small local HTTP server that serves files from
    `tests/fixtures/football-data/`. Special dates simulate failures:
    *   a slow response, to trigger the timeout;
    *   a 429 "too many requests";
    *   a malformed response;
    *   an empty list.

    Used by Playwright and CI.

##### 62. `scripts/wikidata-snapshot.ts` (Create)

*   **Type / Scope**: Data script.
*   **Proposed Changes**:
    *   Runs SPARQL queries against the Wikidata Query Service with a
        descriptive User-Agent, one query per league. It fetches the teams'
        QIDs, names, alternative names and countries, and their grounds'
        QIDs, names, coordinates, opening dates and home-venue statements,
        with dates where present.
    *   Writes `data/seed/wikidata-teams.json` and
        `data/seed/wikidata-grounds.json`, each with the snapshot date.
    *   Pauses between queries to respect the service's limits.

##### 63. `data/seed/competitions.json`, `team-aliases.csv`, `ground-names.csv`, `team-home-grounds.csv`, `football-data-team-links.csv`, `overrides.json` (Create)

*   **Type / Scope**: Curated seed data.
*   **Proposed Changes**:
    *   `competitions.json`: the 14 leagues.
    *   `team-aliases.csv`: extra search names.
    *   `ground-names.csv`: dated names, including sponsor renames.
    *   `team-home-grounds.csv`: dated home-ground ranges. Clubs that moved
        are researched by hand, for example Tottenham: White Hart Lane, then
        Wembley 2017–2019, then the new stadium. Every other club gets one
        range from its stadium's opening date.
    *   `football-data-team-links.csv`: provider team ID to catalog team.
    *   `overrides.json`: corrections that win over the Wikidata snapshot.

##### 64. `scripts/seed.ts` (Create)

*   **Type / Scope**: Data script.
*   **Proposed Changes**:
    *   Loads the snapshot, the curated files and the overrides into the
        database.
    *   Upserts by Wikidata QID, so running it twice changes nothing.
    *   Applies the overrides last.
    *   Reports teams with no ground and grounds with no coordinates.

##### 65. `scripts/build-catalog.ts` (Create)

*   **Type / Scope**: Build script.
*   **Proposed Changes**:
    *   Writes `public/catalog.json` from the seed files: teams with aliases,
        and grounds with current and past names and coordinates.
    *   Runs before every build.
    *   Fails if the output exceeds 300 KB compressed.

##### 66. `scripts/record-fixture.ts` (Create)

*   **Type / Scope**: Developer tool.
*   **Proposed Changes**: Uses the author's local API key to fetch one date
    from football-data.org and save it under `tests/fixtures/football-data/`.
    This is how new test cases are added without CI ever needing the key.

#### Tests

##### 67. `tests/golden/tricky-matches.json` and `tests/unit/stats.test.ts` (Create)

*   **Type / Scope**: Golden test (definition-of-done criterion 2).
*   **Proposed Changes**:
    *   About 30 hand-written attendances covering played, abandoned (with
        goals before abandonment), postponed, cancelled, awarded, extra time,
        a shootout, an own goal, a renamed ground, a relocated home, two
        grounds in one city, and a hidden match.
    *   The expected match, ground and goal counts are worked out by hand and
        stored in the file.
    *   The test checks `computeStats` against them for both the private view
        and the public view.

##### 68. `tests/unit/timezone.test.ts`, `tests/unit/normalize.test.ts`, `tests/unit/football-data-normalize.test.ts` (Create)

*   **Type / Scope**: Unit tests.
*   **Proposed Changes**:
    *   **Time zones:** a 21:30 kickoff in Buenos Aires keeps its local date
        rather than the next UTC day.
    *   **Name normalisation:** "Atlético" matches "atletico", and the Turkish
        "İ" and "ı" both match "i".
    *   **Fallback map:** `toXY` puts (0, 0), the corners and a known ground at
        the expected pixel positions. Grounds less than 15 km apart are grouped
        into one dot, and grounds further apart are not.
    *   **Provider mapping:** every provider status maps correctly, and extra
        time is separated from the full-time score, using recorded fixtures.

##### 69. `tests/db/ground-history.test.ts` (Create)

*   **Type / Scope**: Database test (definition-of-done criterion 3).
*   **Proposed Changes**:
    *   A 2018 Tottenham home match gets Wembley as its suggestion.
    *   Inserting an overlapping home-ground range for the same team is
        refused by the database.
    *   Changing a team's current ground leaves the ground of every logged
        past match unchanged.

##### 70. `tests/db/attendances.test.ts` (Create)

*   **Type / Scope**: Database test.
*   **Proposed Changes**:
    *   A manual entry followed by a lookup of the same match gives one
        attendance and an "already logged" error.
    *   The same teams on the day before trigger the near-duplicate warning.
    *   One user can't read or change another user's attendance.
    *   After a catalog team is renamed, the logged match still shows the old
        name until update names from catalog is run, and then shows the new
        one.

##### 71. `tests/db/lookup.test.ts` (Create)

*   **Type / Scope**: Database and service test.
*   **Proposed Changes**: Using the mock server and fixtures:
    *   The cache rules hold: past dates are fetched once, and recent dates
        are refetched after 1 hour.
    *   Local-date filtering works.
    *   An unlinked team is marked.
    *   Each failure type returns `{failure}` and doesn't throw.

##### 72. `tests/db/export-import.test.ts` (Create)

*   **Type / Scope**: Database test.
*   **Proposed Changes**:
    *   Export, wipe the user's data, then import: the attendance count and
        `computeStats` output are identical.
    *   Re-importing the same file creates nothing new.

##### 73. `tests/helpers/db.ts` (Create)

*   **Type / Scope**: Test helper.
*   **Proposed Changes**: Creates a fresh schema per test file on the test
    Postgres, runs the migrations, and seeds a small fixed catalog: Tottenham,
    Wembley, Boca Juniors, La Bombonera and a few others.

##### 74. `tests/e2e/log-three-taps.spec.ts`, `lookup-fallback.spec.ts`, `demo-mode.spec.ts`, `public-profile.spec.ts`, `offline-queue.spec.ts` (Create)

*   **Type / Scope**: End-to-end tests (definition-of-done criteria 1 and 4,
    plus CUJs 2, 4 and 5).
*   **Proposed Changes**:
    *   **Three taps:** counts taps from the open log screen to a saved match
        on mobile WebKit, and asserts 3 or fewer.
    *   **Lookup fallback:** forces each failure date and checks that the
        manual form appears with the date kept.
    *   **Demo mode:** runs signed out, logs two matches, and checks that no
        request went to `/api/*`.
    *   **Public profile:**
        *   a private profile returns "not found";
        *   after the profile is made public, it shows stats and leaves out
            the hidden match;
        *   after a new match is logged, the page updates.
    *   **Offline queue:** sets the browser offline, logs manually, goes back
        online, and checks the match was saved once.
    *   **Map fallback** (in `public-profile.spec.ts`): blocks requests to
        OpenFreeMap and checks that the fallback map appears within 10
        seconds with the expected number of dots.

### Verification Plan

*   **Compilation/Build**: `pnpm typecheck` and `pnpm build`. The build
    includes the catalog size check and the production check on
    `E2E_TEST_AUTH`.
*   **Unit Tests**: `pnpm test` runs the Vitest `unit` and `db` projects. The
    `db` project runs against the CI Postgres container, or a local Postgres
    via `TEST_DATABASE_URL`.
*   **Static Analysis & Linting**: `pnpm lint`, including the rule that stops
    client code importing server modules.
*   **Test Coverage Requirement**: 80% or more line coverage on `src/lib/**`
    and `src/server/**`. The stats module must reach 100%, because it encodes
    the counting rules.
*   **E2E/Integration**: `pnpm test:e2e` (Playwright) against a production
    build, with the mock football-data server, on desktop Chromium and mobile
    WebKit.
*   **Manual checks before calling version 1 done**:
    1.  Install the site to an iPhone home screen and log a real match at a
        stadium. Check the lookup and the ground suggestion.
    2.  Log a match with mobile data off, then check it arrives once signal
        returns.
    3.  Leave the site unused for more than a week, then open the public
        profile from a logged-out browser and time the load.
    4.  Run an export and keep the file somewhere other than Neon.

--------------------------------------------------------------------------------

*Drafted with EGM*
