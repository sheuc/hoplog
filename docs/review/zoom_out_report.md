# Stage 5: Initial Zoom Out Review

*   **Target:** `docs/designs/match-attendance-tracker.md` (full file)
*   **GoldfishContext:** `concepts_brief.md`
*   **Reviewers:**
    *   `egm-zoom-out`, using the `zoom-out-standard`;
    *   `egm-inventive-catalyst`, in Mode: REVIEW.
*   **Date:** 2026-12-10
*   **Failed reviewers:** none.

--------------------------------------------------------------------------------

## Part A: Zoom Out reviewer

**Verdict:** approve with changes. There are no Blockers. Several Major
findings should be resolved before implementation starts.

**Context sufficiency:** passes. The repository has no code, so the reuse
check covered libraries and platform features only.

### MAJOR 1: The lookup cache stops "refresh from source" from working, and the cache isn't needed

*   **Where:**
    *   `lookup_cache` in the data model (lines 373–376);
    *   lookup step 3 (lines 387–391);
    *   files 16, 28, 31 and 51;
    *   the cache settings in config (line 970).
*   **Problem:**
    *   A date more than 3 days old is "fetched once and then always served
        from `lookup_cache`." `refreshFromSource` re-runs the lookup for that
        date, so for any match older than 3 days it returns the same cached
        response. It can never pick up a later correction. That breaks the
        only correction path the brief allows (brief lines 211–213), and
        awarded results and corrections usually arrive days or weeks later.
    *   Nobody has shown the cache is needed: one user, a few dozen logs a
        year, about 10 requests a minute allowed.
    *   The test-fixture reason is already covered by
        `scripts/record-fixture.ts`.
    *   Storing raw provider responses adds the terms-of-use exposure the
        design flags itself.
*   **Suggested change:**
    *   Remove `lookup_cache`, its cache rules, the cache settings and the
        cache tests.
    *   If a cache is wanted at all, use Next's short time-limited fetch
        cache, and have refresh always bypass it.
    *   If the table is kept, `refreshFromSource` must bypass it explicitly.

### MAJOR 2: Demo mode copies server logic into the browser

*   **Where:** Demo mode (lines 452–460); file 29, `ground-suggest.ts`; file
    57, `browser-store.ts`; the lint rule (lines 815–817).
*   **Problem:**
    *   `BrowserStore` runs "the same normalising and ground-suggestion rules"
        and "the same uniqueness rule." In practice that is a second backend.
    *   `ground-suggest.ts` sits in `src/server/`, and the lint rule forbids
        client code from importing it. So the demo either duplicates the
        logic, which will drift, or breaks that boundary.
    *   `catalog.json` doesn't include the home-ground date ranges the
        browser would need.
*   **Suggested change:**
    *   At build time, run the real server pipeline over the 3 demo dates and
        bundle the resulting candidates as JSON. `BrowserStore.lookup` just
        reads that file.
    *   Keep `stats.ts` shared.
    *   Drop provider-team linking from the demo; the demo data can be linked
        in advance.

### MAJOR 3: Offline logging conflicts with "everything behind sign-in is rendered on each request"

*   **Where:** the rendering rules (lines 248–261); Offline behaviour (lines
    462–470); files 48 and 59; CUJ 2.
*   **Problem:**
    *   `/log` is rendered on the server for each request, so with no signal
        the installed app has no page to open. CUJ 2's offline path can't
        start.
    *   Creating a team or ground while offline is undefined. Dropping a pin
        needs map tiles, and a queued match could point at a team or ground
        the server has never seen.
    *   A hand-written service worker in a Next.js App Router app means
        listing the build's files to cache by hand. That list changes on
        every build.
*   **Suggested change:**
    *   Add a third rendering rule: `/log` is a static page shell. The API
        checks sign-in, and the user's own teams and grounds are fetched by
        the browser and kept in IndexedDB.
    *   State that offline entry only works with existing catalog teams and
        grounds; creating new ones needs a connection.
    *   Use Serwist (the maintained successor to next-pwa for Next.js), which
        generates the list of files to cache.

### MAJOR 4: The public profile doesn't meet its own "never waits on the database" goal

*   **Where:** rendering rule 1 (lines 253–257); Goal 8; CUJ 4; file 45;
    rollout (lines 673–675).
*   **Problem:**
    *   "No pages are pre-built at deploy" means the first visit after every
        deploy queries the database, and may have to wait for it to wake.
    *   Every push to `main` deploys, so that first visit is often a
        recruiter's.
*   **Suggested change:** either
    *   (a) pre-build the known public handles at deploy using
        `generateStaticParams`, which is one database read today; or
    *   (b) reword Goal 8 and CUJ 4 to accept a delay on the first visit
        after a deploy.

    The reviewer prefers (a) as the smallest change that keeps the goal true.

### MAJOR 5: Two full map implementations

*   **Where:** the fallback map (lines 234–243); files 53 and 53a; the
    fallback tests in files 68 and 74.
*   **Problem:**
    *   The brief asked for a plain world image only "if the terms don't
        allow" OpenFreeMap.
    *   The design adds an automatic switch when tiles fail and a second
        renderer with its own projection, grouping and tap behaviour, each
        with its own tests. That is a second map component that has to keep
        matching the first.
*   **Suggested change:**
    *   Reuse MapLibre for the fallback: load the Natural Earth outline as a
        local GeoJSON source in a map style that needs no tiles. Grouping,
        tapping and data stay in one component, and `MAP_MODE` just picks the
        style.
    *   Drop `equirectangular.ts` and the custom grouping. Switch the style,
        not the component, on a tile error, or put the automatic switch off
        until it's needed.

### MAJOR 6: Provider IDs live in four places, despite "Provider IDs live only in `external_ids`"

*   **Where:** line 306; the Wikidata QID columns; `source_match_id`;
    `LOOKUP_COMPETITIONS`; `external_ids` with four entity types.
*   **Problem:**
    *   The design breaks its own rule three times.
    *   `external_ids` is a general-purpose table with no foreign keys. In
        practice it only holds football-data.org team IDs.
*   **Suggested change:**
    *   Replace it with one concrete link: either a
        `football_data_team_id` column on `teams`, or a small
        `team_provider_links` table.
    *   Correct line 306 to say where each kind of ID actually lives.

### MAJOR 7: Two catalog search implementations

*   **Where:** `team_aliases`; file 32, `searchCatalog`;
    `/api/catalog/search`; file 52, the pickers; file 58, the offline
    catalog.
*   **Problem:**
    *   The whole catalog ships to every browser as `catalog.json`.
    *   Server search duplicates the browser search, so there are two ranking
        behaviours plus an API route, for one user.
*   **Suggested change:**
    *   Make browser search over `catalog.json` plus the user's own teams and
        grounds the only search.
    *   Remove `/api/catalog/search`, the server's `searchCatalog` and the
        `team_aliases` table; aliases live in the seed files and
        `catalog.json`.
    *   Keep `ground_names` in the database, because matching venue names
        uses it.

### MAJOR 8: The design depends on checks the brief scheduled for before drafting

*   **Where:** Open Questions (lines 133–163); brief lines 430–443.
*   **Problem:** The lookup flow, ground suggestion, the cache, the demo
    sample data, `ELC` and OpenFreeMap all depend on unanswered free-tier and
    terms questions. Each one adds a hedge branch to the design.
*   **Suggested change:** Run the free-tier checks and read the three sets of
    terms before approving the design. Then remove the branches that turn
    out to be unnecessary.

### Nits

1.  **The local-date filter and ground suggestion depend on each other**
    (lookup steps 2 and 5; files 28 and 29).
    *   Problem: the local date needs the suggested ground's time zone, and
        the ground suggestion needs the local date.
    *   Suggested change: filter by the competition country's time zone
        first, then suggest the ground for that date.
2.  **Fields built for later features.**
    *   Problem: `teams.merged_into_id` exists for a merge tool that's only
        listed under Future Improvements. The `competitions.type` values are
        justified as "without a migration," but adding a value later is a
        small forward-only migration anyway.
    *   Suggested change: drop `merged_into_id`. Keep the type values without
        that justification.
3.  **Unused Auth.js tables.**
    *   Problem: with cookie-based sessions and no email sign-in, `sessions`
        and `verification_tokens` are never used.
    *   Suggested change: leave them out of the schema.
4.  **The API client is in the wrong folder.**
    *   Problem: `src/lib/football-data/client.ts` sends the API key, but it
        sits outside the folder the lint rule protects.
    *   Suggested change: move it to `src/server/football-data/`.
5.  **The diagram and the text disagree.**
    *   Problem: the diagram says the service worker holds unsent entries,
        but the text puts them in the page's IndexedDB outbox. The diagram's
        table list also leaves out `team_aliases`.
    *   Suggested change: align them. The README reuses this diagram, so
        employers will see it.
6.  **Too much low-level detail in the implementation plan.**
    *   Problem: normalisation steps, function signatures, the handle format
        rule, `toXY`, the 60-second retry timer, and method lists. The plan
        will go stale at the first refactor.
    *   Suggested change: describe modules by what they're responsible for,
        and move function-level rules into tests.
7.  **The `/status` page is more than one user needs.**
    *   Problem: without `lookup_cache`, the page has almost no data left.
    *   Suggested change: show the count of unlinked teams elsewhere and drop
        the page, or move it to Future Improvements.

### Already well judged (no change needed)

*   Looking a match up when it's logged.
*   Self-contained attendances.
*   The shared pure `stats.ts` with its golden test.
*   The database rule against overlapping home grounds.
*   Export and import as the backup.
*   Builds and tests that need no API keys.

--------------------------------------------------------------------------------

## Part B: Inventive Catalyst reviewer (Mode: REVIEW)

**Verdict:** the overall architecture holds up. The reviewer found six false
compromises and one Nit. None is a Blocker. The recurring pattern: having
rejected a nightly sync or scheduled job, the design assumes the only other
option is a manual or degraded path.

**No false compromise was found in:**

*   the copied match details on each attendance;
*   rejecting a nightly sync;
*   rejecting a second fixtures API;
*   needing Postgres for the overlap rule on home-ground dates;
*   the fallback map.

### Finding 1 (Major): A match logged at the stadium never gets its final score unless the user refreshes it by hand

*   **Where:** CUJ 1; the status mapping in file 27; the attendance status
    list (lines 347–348); the rule that `played` needs a score; "refresh from
    source."
*   **Contradiction:**
    *   Matches are usually logged before full time. Stats and the public
        profile stay wrong until the author taps refresh on each match.
    *   No status covers a match still in progress, and `played` requires a
        score, so the status such a match is saved with is undefined.
*   **Resolution:**
    *   Add a non-final status, or a `pending_result` flag.
    *   On signed-in requests, or on the next lookup, refresh looked-up
        matches that are still non-final and kicked off more than about 3
        hours ago. Only score and status change, never the ground or names.
*   **Side effects:**
    *   Writes would happen while loading pages, so attach them to the action
        that loads the match list, not to a GET request that can be cached.
    *   It uses some API quota.
    *   A score the user edited must never be overwritten.
    *   Each refresh rebuilds the profile.

### Finding 2 (Major): No signal at the stadium means losing the fast lookup path

*   **Where:** The Problem section; CUJ 2; the lookup failure rules; the
    service worker rule; the cache rules.
*   **Contradiction:** The 3-tap goal is given up in exactly the setting the
    design calls typical, a phone with poor signal at the ground. A failed
    refetch also falls back to manual entry even when a copy from less than
    an hour earlier exists.
*   **Resolution:**
    *   When the logging screen opens with a connection, fetch today's
        matches and keep them on the device. At the ground, use that copy and
        send the chosen match through the outbox.
    *   On the server, when a refetch fails, return the cached copy with a
        "data from HH:MM" note.
*   **Side effects:**
    *   The copy on the phone can be out of date.
    *   It needs a clean-up rule.
    *   The server must check the entry against the provider match ID when it
        arrives.
    *   Keeping data on the device falls under the provider's terms
        question.

### Finding 3 (Major): The rule that every signed-in page is rendered per request works against offline logging

*   **Where:** rendering rule 2; the signed-in layout; the `/log` page;
    Offline behaviour; the service worker.
*   **Contradiction:** The design treats "behind sign-in" and "needs the
    server on every request" as the same thing. `/demo` already shows the
    logging screens can be a static page.
*   **Resolution:**
    *   Make `/log` a static page shell. Check sign-in in the API routes only,
        and load the user's own teams and grounds into the offline catalog.
    *   The other signed-in pages stay rendered per request.
*   **Side effects:**
    *   A signed-out visitor briefly sees the empty shell before being
        redirected.
    *   The page needs a signed-in check in the browser.
    *   The offline catalog can go stale.
    *   ADR 0005 gains a third case.

### Finding 4 (Major): Lookup and ground-suggestion logic is tied to the server, so demo and offline can't share it

*   **Where:** files 28 and 29; the lint rule; `BrowserStore`; the contents
    of `catalog.json`; CUJ 3; offline manual entry.
*   **Contradiction:**
    *   Only the stats module is shared. Ground suggestion and local-date
        filtering would have to be written twice.
    *   `catalog.json` has no home-ground date ranges or provider links, so
        offline manual entry can't suggest a ground. CUJ 3 then only works
        online.
*   **Resolution:**
    *   Move the steps that turn a provider match into a candidate (normalise,
        filter by date, map IDs, suggest a ground) into `src/lib` as pure
        functions. They read their data through a small interface. The server
        supplies a database-backed version, and the browser supplies one
        backed by `catalog.json`.
    *   Add the home-ground ranges and provider links to `catalog.json`.
*   **Side effects:**
    *   The two data sources need a shared test to keep them consistent.
    *   `catalog.json` gets larger.
    *   Ground ranges the user creates aren't in the offline copy until it is
        refreshed.

### Finding 5 (Major): Durable backups seen as needing either manual discipline or a scheduled job

*   **Where:** Open Question "Backups"; Observability; Rollout; Export; Goal
    9.
*   **Contradiction:** The log is the only source of truth, yet keeping it
    safe depends on the author remembering to download a file.
*   **Resolution:**
    *   Back up when data changes, not on a timer: after any change, write
        the current export to a free second store, for example a private
        GitHub repo or Vercel Blob.
    *   A lighter option: show "last export N days ago" with a warning, and
        keep a copy on the author's own devices.
*   **Side effects:**
    *   One more secret and one more outside dependency.
    *   The backup can quietly fall behind, so show its time on the status
        page.
    *   Personal location history then exists in a second place.

### Finding 6 (Major): Public profiles aren't pre-built at deploy, so the first visit after each deploy may wait on the database

*   **Where:** Goal 8; CUJ 4; rendering rule 1; file 45; rollout; manual
    check 3.
*   **Contradiction:** Keeping the database out of the build costs a slow
    first visit after each deploy. If Neon's free allowance is used up, that
    visit gets an error. (Check against the Vercel docs that each deployment
    starts with an empty page cache.)
*   **Resolution:**
    *   Pre-build public profiles at build time. If the database can't be
        reached, fall back to building on first visit, so an outage never
        fails a deploy.
    *   Or request each profile once after deploy to warm it.
    *   Add a test for the first visit after a deploy.
*   **Side effects:**
    *   The build now reads the database.
    *   Preview builds need their Neon branch.
    *   The build must apply the same privacy filter as the page.

### Finding 7 (Nit): Duplicate detection relies on a date that depends on time zones, when an exact provider ID is available

*   **Where:** the unique rule and near-duplicate warning; `source_match_id`.
*   **Resolution:**
    *   Add a unique rule on (`user_id`, `source`, `source_match_id`) when the
        ID is set.
    *   Keep the date-and-teams rule for manual entries.
*   **Side effects:**
    *   Two rules for one idea, which the docs must explain.
    *   Import must keep `source_match_id`.

--------------------------------------------------------------------------------

## Where the two reviewers overlap

| Topic | Zoom Out | Inventive Catalyst |
| --- | --- | --- |
| Offline `/log` can't open with no signal | Major 3 | Finding 3 |
| Demo and offline need server-only logic | Major 2 (bundle candidates built ahead of time) | Finding 4 (move the pipeline into `src/lib` behind an interface) |
| First profile visit after a deploy waits on the database | Major 4 | Finding 6 |
| `lookup_cache` | Major 1 (remove it) | Finding 2 (use it as a stale-if-error fallback) |

The two reviewers **disagree** on the lookup cache and on how far to share the
lookup logic:

*   **Zoom Out** removes the lookup cache and simplifies demo mode.
*   **Inventive Catalyst** uses the cache to cover failed refetches. It also
    moves the full lookup pipeline into shared code, so offline entry and the
    demo can run it too.
