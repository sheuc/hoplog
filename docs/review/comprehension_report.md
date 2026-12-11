# Stage 6: Comprehension Test

*   **Target:** `docs/designs/match-attendance-tracker.md`
    *   FeatureRange: lines 1–718
    *   DetailedRange: lines 719–1592
*   **Reviewer:** `egm-comprehension`, Mode: REVIEW. Dispatched directly, with
    no document standard and no GoldfishContext.
*   **Date:** 2026-12-10

--------------------------------------------------------------------------------

**What this proposes**

The document proposes a new website, built from an empty repository, where one
approved user (the author) logs the football matches they attended in person.
The site then shows stats, a list and map of grounds visited, and an optional
public profile page.

*   If a match is in one of about nine covered leagues, its details are
    looked up from football-data.org's free tier at the moment of logging and
    copied into the user's own attendance record. After that the record never
    depends on the provider again.
*   Every other match is entered by hand. Teams and grounds are picked from a
    catalog seeded from a committed Wikidata snapshot plus hand-curated files.
*   The stack is Next.js on Vercel Hobby with Neon Postgres. Public pages are
    built ahead of time so they load while the database is asleep. Signed-in
    pages are rendered on each request.
*   There is also a browser-only demo mode, an offline queue for logging
    without signal, JSON export and import as the backup, and a test suite
    that needs no API keys.

**How the existing system works, per this document**

There is no existing system: the repository is empty (line 756), and every
file is new. Today, "groundhoppers" keep records in spreadsheets, notebooks or
mobile-only apps such as Futbology; no web equivalent was found.

The outside systems the design relies on:

*   football-data.org's free tier, believed to allow about 10 requests a
    minute. Its coverage and venue fields are not yet confirmed.
*   The Wikidata Query Service, for a one-off snapshot taken offline.
*   OpenFreeMap tiles.
*   Neon's free plan, which sleeps and has a short restore window.
*   Vercel Hobby.

--------------------------------------------------------------------------------

## Findings

**Summary:** 1 Blocker, 6 Major, 9 Nits. The document is mostly
self-contained and its terms are well defined. The gaps are places where its
parts do not connect.

### 1. 🔴 Blocker: logging on the day at the stadium has no valid status or score

*   **Scope:** CUJ 1 (lines 167–176); the status list (lines 347–348); the
    provider status mapping (lines 1044–1047); validation (lines 1013–1016).
*   **Problem:**
    *   CUJ 1 has the user log the match at the stadium, which means before
        or during it. The provider will report it as scheduled or in play,
        and those statuses are "kept, with the score left empty."
    *   The site's status list (`played`, `abandoned`, `postponed`,
        `cancelled`, `awarded`) has no matching value, and validation
        requires a score for `played`.
    *   So it is undefined what status a mid-match log is saved with, whether
        validation rejects it, and how the final score ever arrives.
    *   Stats for a match logged before full time are therefore undefined.
*   **Suggested change:**
    *   Either add a pending status with a rule for how it becomes `played`
        (for example, prompt a refresh about 3 hours after kickoff),
    *   or save it as `played` with an empty score, relax the validation and
        say how stats treat it.

    Cover the case in CUJ 1 and in the golden test.

### 2. 🟡 Major: the cache rules stop "refresh from source" from fetching corrections

*   **Scope:** the cache rules (lines 387–391); `refreshFromSource` (lines
    1101–1103); Alternative I (line 631).
*   **Problem:**
    *   A refresh on any match older than 3 days returns the cached copy, so
        it can never pick up a later correction, which is the very job the
        design gives it.
    *   It is also unclear whether a copy fetched on match day, possibly
        before kickoff, counts as the one permanent fetch.
*   **Suggested change:** State that refresh bypasses the cache, or give an
    exact rule for refetching copies fetched before final results were
    available.

### 3. 🟡 Major: demo mode and offline entry need data and code that only exist on the server

*   **Scope:** `BrowserStore` (lines 1359–1362); the contents of
    `catalog.json` (lines 1455–1456); the lint rule (lines 816–817); files
    28–29; CUJs 2 and 3.
*   **Problem:**
    *   `catalog.json` has no home-ground date ranges, no dates for when each
        ground name applies, and no provider links. So neither the demo nor
        offline entry can suggest a ground by date or link provider teams.
    *   The suggestion and lookup logic sits in `src/server/**`, which the
        lint rule stops client code from importing.
    *   The phrase "a copy of the catalog" is never explained.
*   **Suggested change:**
    *   List exactly what fields `catalog.json` contains.
    *   Move the pure suggestion and date-filtering logic to `src/lib/`, and
        have both stores call it.
    *   Name the catalog source the demo uses.

### 4. 🟡 Major: "a visitor never waits on the database" conflicts with building on first visit

*   **Scope:** rendering rule 1 (lines 253–257); CUJ 4; goal 8; file 45
    (lines 1231–1232); rollout (line 673); manual check 3.
*   **Problem:** The first visit after a deploy queries Neon, which may be
    asleep. The document never says whether the profile cache survives a
    new deployment.
*   **Suggested change:** Pre-build the author's profile at deploy, or soften
    the guarantee and say which visit can wait.

### 5. 🟡 Major: lookup order, the time zone used and "main zone" don't connect

*   **Scope:** "How a lookup works," steps 2 and 5 (lines 381–401); file 28,
    steps 5–6; file 29; the `competitions` table.
*   **Problem:**
    *   The Technical Plan filters by date first and suggests the ground
        afterwards. File 28 suggests first, then filters.
    *   `suggestGround` needs a local date before the match's local date is
        known.
    *   "The competition country's main zone" has nowhere to live, since no
        time zone is stored for competitions or countries. Brazil spans
        several time zones.
*   **Suggested change:**
    *   Make the two descriptions use the same order.
    *   Pass the user's chosen date into `suggestGround`.
    *   Add a `default_time_zone` per competition, and say where its values
        come from.

### 6. 🟡 Major: the offline logging screen depends on a page rendered on each request

*   **Scope:** rendering rule 2 (lines 258–261); file 47; the service worker
    (lines 1379–1383); CUJ 2.
*   **Problem:**
    *   The service worker doesn't cache the `/log` page itself or the user's
        own teams and grounds. So it's unclear how the logging screen opens
        with no connection.
    *   "App shell" is not defined for a page rendered on each request.
*   **Suggested change:** State what the service worker returns for `/log`
    while offline, and how the user's own teams and grounds and their
    signed-in state are available offline.

### 7. 🟡 Major: an `awarded` match can't be classified for stats

*   **Scope:** the status list; the stats table (lines 442–446); goal 2; the
    golden test.
*   **Problem:**
    *   An awarded match that was actually played, such as a result
        overturned for an ineligible player, can't be told apart from one
        never played.
    *   For such a match, it is unclear whether goals come from the score on
        the pitch or the awarded score.
*   **Suggested change:** Add a flag, or two separate statuses, for "awarded
    after being played," with stats and goals rules. Or state that `awarded`
    always means "not played," and say how to log a played-then-awarded
    match.

### 8. 🟢 Nit: references to context the document doesn't define

*   **Scope:** "option B" (line 221); "Per the ground rule" (line 326); "the
    brief" (lines 340, 440, 234, 365).
*   **Problem:**
    *   "Option B" could be confused with the document's own Alternative B.
    *   "The ground rule" is never introduced, and its boundary between a
        rebuild and a renovation isn't stated.
    *   The brief is only linked at line 687.
*   **Suggested change:** Say "option B of the brainstorm brief," introduce
    the ground rule with a one-line boundary, and link the brief at its first
    mention.

### 9. 🟢 Nit: a queued entry that gets a near-duplicate warning isn't handled

*   **Scope:** the outbox (lines 1368–1372); the near-duplicate warning.
*   **Problem:**
    *   A queued entry that triggers a warning needing confirmation would be
        retried forever.
    *   It's unstated whether a team or ground can be created offline.
*   **Suggested change:** Say what happens to the queued entry in that case,
    and whether creating teams or grounds offline is supported.

### 10. 🟢 Nit: the Championship count is fixed but its coverage is conditional

*   **Scope:** goal 5; the catalog (lines 416–423); `ELC` (lines 966–969).
*   **Problem:** The text fixes "nine looked-up leagues," but Championship
    lookup depends on the free tier.
*   **Suggested change:** Add one sentence on what changes if `ELC` is
    dropped.

### 11. 🟢 Nit: the stored date for approximate dates isn't given

*   **Scope:** `date_precision` (lines 345–346); the unique rule.
*   **Problem:** If approximate dates are stored as the first of the month
    or year, two real matches in the same period would clash under the
    unique rule.
*   **Suggested change:** State what is stored, and whether the uniqueness
    checks apply to approximate dates.

### 12. 🟢 Nit: demo visitors can't find the sample dates

*   **Scope:** CUJ 5; the demo sample data (lines 1392–1396); the `DateBar`
    default.
*   **Problem:** The date defaults to today, but only three sample dates have
    data, so a first-time visitor sees "no sample data."
*   **Suggested change:** Default the demo to a sample date, or show buttons
    for the sample dates.

### 13. 🟢 Nit: two explanations of where test fixtures come from

*   **Scope:** line 374 and file 66.
*   **Problem:** Line 374 says `lookup_cache` provides recorded responses for
    tests, but fixtures actually come from `scripts/record-fixture.ts`.
*   **Suggested change:** Remove the claim at line 374, or explain the link.

### 14. 🟢 Nit: an Open Questions heading reads like a rate limit

*   **Scope:** line 138.
*   **Problem:** "One request per day" reads as a limit of one request a day.
*   **Suggested change:** Rename it to "one request per looked-up date."

### 15. 🟢 Nit: ground nicknames have nowhere to go

*   **Scope:** the `ground_names` overlap rule; search "matches aliases"; the
    La Bombonera seed.
*   **Problem:** "La Bombonera" and "Estadio Alberto J. Armando" can't both
    be stored for the same period, so the nickname can't be used for search
    or for matching the provider's venue name.
*   **Suggested change:** Add aliases for grounds, or state that only one
    name per period is searchable.

### 16. 🟢 Nit: the diagram leaves out some routes

*   **Scope:** the diagram (lines 280–285) and files 37–39.
*   **Problem:** The diagram leaves out `/api/settings`, `/api/teams/link`,
    and the refresh and update-names routes. File 37's heading also leaves
    out the update-names route file.
*   **Suggested change:** Add the missing routes to the diagram and to file
    37's heading.
