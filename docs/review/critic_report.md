# Stage 7: Critic Review

*   **Target:** `docs/designs/match-attendance-tracker.md`, FeatureRange only
    (lines 1–718)
*   **GoldfishContext:** `concepts_brief.md`
*   **Reviewers** (single pass, consolidated run):
    *   `egm-design`, using the `feature-spec-standard`;
    *   `egm-structural`, using the `feature-spec-standard`;
    *   `egm-style`, with no standard.
*   **Date:** 2026-12-10
*   **Failed reviewers:** none.

| Reviewer | Blocker | Major | Nit | Verdict |
| --- | --- | --- | --- | --- |
| Design | 1 | 13 | 6 | Does not pass as written |
| Structural | 1 | 5 | 10 | Does not pass yet |
| Style | 0 | 15 | 21 | Plain and direct; Majors are contradictions, unmeasurable criteria and overclaims |

--------------------------------------------------------------------------------

## Part A: Design critic

### 🔴 B1: The rendering rules make offline logging (CUJ 2) impossible

*   **Lines:** 248–261, 178–187, 274–275, 462–470.
*   **Problem:**
    *   Rule 2 says every signed-in page, including the logging screen, is
        rendered on the server for each request. CUJ 2 needs that screen to
        work with no signal.
    *   With the App Router, that only works offline by caching each user's
        own rendered page and its data. That cached copy goes stale and holds
        personal data.
    *   Moving between pages inside the app needs fresh server data, which
        fails offline.
    *   No tool has been chosen for the service worker.
*   **Fix:**
    *   Add a third rule: the logging screen is a static page that is the same
        for every user. It loads its data through `/api/*` using the
        `AttendanceStore` interface, and it is the only signed-in page the
        service worker caches in advance.
    *   Name the service-worker tool.
    *   Add a Playwright test: in airplane mode, open the app, log a manual
        match, go back online, and check the match is sent.

### 🟡 Majors

1.  **A match logged at the stadium may never get its final score or status**
    (lines 167–176, 347–353, 402–404).
    *   **Problem:** There is no "not finished" status. The only correction
        path is the manual refresh button, so goal stats will often be wrong.
        Nothing maps the provider's statuses to the site's, and the
        provider's score fields aren't pinned down. Reportedly `fullTime` can
        include shootout goals; check this.
    *   **Fix:**
        *   Add a `pending` status.
        *   Refresh pending looked-up matches the next time the app or match
            list opens.
        *   Leave pending matches out of goal stats until they're final.
        *   Add a status-mapping table, and treat an unknown status as a
            failure.
        *   Use recorded responses that include an extra-time match and a
            shootout match.
2.  **"Awarded" mixes up two different events** (lines 347–348, 442–446).
    *   **Problem:** A match played and then awarded is counted as not
        attended. Pressing refresh could remove a real attendance.
    *   **Fix:** Use two statuses, or add a `was_played` flag. Refresh must
        never overwrite the user saying the match was played. Add both cases
        to the test suite.
3.  **Public profile caching** (lines 253–257, 474–480).
    *   **Problem 1, privacy:** Because the old page keeps being served while
        the new one builds, a match the user just hid, or a profile just made
        private, can still be seen briefly. A page under an old handle can
        also stay live.
    *   **Problem 2, cold load:** The first visit after a deploy may wait on
        the database. Vercel's page cache is reportedly kept per deployment.
    *   **Problem 3, silent failures:** Background rebuilds can fail without
        anyone noticing.
    *   **Fix:**
        *   For changes that reduce what's public, confirm the page was
            rebuilt, or return a hard "not found," before the save counts as
            done.
        *   Make "not found" responses uncacheable.
        *   Pre-build public handles at build time.
        *   Add an end-to-end test: hide a match, then load the profile
            straight away and check it's gone.
4.  **The lookup cache can keep pre-match data forever** (lines 387–391).
    *   **Problem:** The cache rule looks only at the date, not at when the
        data was fetched. A copy fetched before kickoff becomes permanent
        once the date is 3 days old. Each request also covers 3 UTC days, so
        cache entries overlap.
    *   **Fix:**
        *   Treat a cached copy as final only if it was fetched more than 3
            days after the date, or if every match in it is finished.
        *   Make refresh bypass the cache.
        *   Key the cache by the exact UTC date range requested.
5.  **Filtering by venue time zone needs a ground that hasn't been chosen
    yet** (lines 381–386 vs 396–401).
    *   **Fix:** Define the order for choosing a time zone:
        1.  the provider's venue matched to a ground;
        2.  the home team's ground on that date;
        3.  a default time zone for the competition or country;
        4.  the device's time zone.

        Name competitions that span several time zones (Brazil). Add test
        fixtures for an evening kickoff in Buenos Aires and one in Brazil.
6.  **The duplicate rule fails for approximate dates and can be bypassed**
    (lines 345–346, 368–372, 498–499).
    *   **Problem:** It's undefined what date is stored when only the month
        or year is known. Two approximate matches can clash. A team the user
        created can get past the duplicate check. Import can lose rows
        without saying so.
    *   **Fix:**
        *   Apply the hard uniqueness rule only when the exact day is known
            (a partial unique index). Approximate dates get a warning
            instead.
        *   Store approximate dates as a start-and-end range.
        *   Resolve merged teams before checking for duplicates.
        *   Make import report the rows it skipped.
7.  **Export and import can't restore a database rebuilt from scratch**
    (lines 494–502, 680–681).
    *   **Problem:** Catalog references use internal IDs, which change when
        the catalog is re-seeded. Links, names and aliases the user created
        aren't exported. The round-trip test passes only because "wipe"
        clears just the matches.
    *   **Fix:**
        *   Give catalog entries stable IDs, or match them by Wikidata QID.
        *   Export everything the user created.
        *   Define "wipe" as dropping and re-seeding the whole database.
        *   State when migrations run.
8.  **"Nothing can fail unattended" is not true** (lines 504–513).
    *   **Problem:** Several things can fail with nobody watching:
        *   profile rebuilds;
        *   entries stuck in the phone's queue;
        *   running out of Neon's free allowance;
        *   a revoked API key;
        *   expired sign-in credentials.

        Vercel Hobby reportedly keeps logs for only about an hour; check
        this.
    *   **Fix:** Add a small `event_log` table shown on `/status`. Show the
        number of queued entries in the app. Remove the claim.
9.  **Recorded provider responses in the repo and the demo may break the
    data licence** (lines 111–113, 373–376, 457–459).
    *   **Problem:** Test fixtures, `lookup_cache` and demo mode all republish
        provider data, which the brief warned against.
    *   **Fix:** Use invented fixtures that copy the response shape until the
        terms have been read. Record which source each field came from, or
        state that this was dropped and why.
10. **Seeding will run into the overlap rule, and goal 3 depends on manual
    work nobody has planned** (lines 331–336, 416–420).
    *   **Fix:**
        *   Define how the seed handles conflicts: send them to a report
            rather than inserting them.
        *   Say that dated history is curated by hand, with an estimated row
            count.
        *   Add seed tests for Spurs, Arsenal, Everton and Barcelona's move
            to Montjuïc.
11. **No Risks and Limits section, and the multi-user claim isn't backed
    up.**
    *   **Problem:** Several of the brief's risks aren't carried over:
        *   exact dates shown publicly;
        *   Vercel Hobby's non-commercial terms;
        *   Neon's limit on database branches;
        *   account deletion.

        Goal 11's "without a redesign" ignores several shared or single-user
        pieces:
        *   one shared API key;
        *   provider links that any user's action can change;
        *   an approved list held in an environment variable;
        *   a static catalog file that can't include user-created teams;
        *   no rule for whose created teams search shows.
    *   **Fix:** Add a risks table. Reword goal 11 to "the data model is
        multi-user," and list what would change when sign-up opens.
12. **The email-based approved list isn't checked for each provider**
    (lines 486–488).
    *   **Problem:** GitHub doesn't report whether an email is verified the
        way Google does. By default, Auth.js also refuses a second provider
        with the same email (`OAuthAccountNotLinked`).
    *   **Fix:** Approve accounts by provider plus provider account ID, or
        check verification for each provider. State the policy for linking
        accounts.
13. **The test-only sign-in could be switched on in a deployed environment**
    (lines 658–660, 673–675).
    *   **Problem:** Preview deployments run with `NODE_ENV=production`, so
        "not production" is ambiguous.
    *   **Fix:** Allow it only when `E2E_TEST_AUTH=1` and `VERCEL` is unset.
        Check this while the app runs, not just at build. Leave the code out
        of Vercel builds. Add a CI test that a preview deployment refuses it.

### 🟢 Nits

1.  **Offline gaps.**
    *   A pin can't be dropped without map tiles; allow a "ground to be
        confirmed" placeholder.
    *   Teams and grounds created offline need IDs generated on the device.
    *   Queued sends need an idempotency key.
    *   Teams the user created aren't in `catalog.json`.
    *   Call `navigator.storage.persist()`.
    *   Keep the queue if the session has expired.
2.  Line 306 contradicts `source_match_id`.
3.  The ground merge tool needs a `merged_into_id` column on `grounds`.
4.  **Catalog details.**
    *   The Championship's inclusion should be conditional.
    *   Say whether historical teams are in the catalog.
5.  List the public profile's fields, and never publish `notes`.
6.  **Previews.**
    *   Google sign-in doesn't allow wildcard redirect URLs, so sign-in
        won't work on previews.
    *   Delete Neon preview branches to stay within the limit.
    *   Consider adding Alternatives for the offline approach and the
        public-page strategy.

--------------------------------------------------------------------------------

## Part B: Structural reviewer

### 🔴 S-B1: The required Risks and Mitigations section is missing

*   **Problem:**
    *   Risks are spread across Open Questions (with no mitigations), lookup
        failures and the NFRs.
    *   These risks have no handling anywhere:
        *   running out of Neon's compute allowance;
        *   Vercel's non-commercial terms;
        *   the request limit during a session filling in history;
        *   the restore window;
        *   location privacy;
        *   account deletion;
        *   an exit plan for each service.
*   **Fix:**
    *   Add `## Risks & Mitigations` between Alternatives and NFRs, as a table
        with the columns Risk, Likelihood and impact, Mitigation, and Status
        (mitigated, accepted or deferred).
    *   Trim Open Questions to unknowns only, each linked to its risk row.

### 🟡 Majors

1.  **Heading levels.** "Additional Resources" (line 685) and "Future
    Improvements" (line 696) are third-level headings sitting under the
    NFRs. Promote them, or add an `## Appendix` above them.
2.  **"Option B" (line 221)** clashes with Alternative B. Drop the label.
3.  **The diagram doesn't match the text.** It's missing:
    *   `team_aliases`;
    *   `/status`;
    *   the refresh, update-names and team-link routes.

    The data-sources page is also named two ways.
4.  **"How a lookup works" doesn't match Open Questions, and its steps are
    in the wrong order.**
    *   It asks about a 3-day range, while the open question asks about a
        single date.
    *   The date filter uses the venue before the venue is suggested.
5.  **The stats table uses a category the data model can't store**
    ("awarded without being played").

### 🟢 Nits

1.  "Proposed solution in one paragraph" is a list, inside The Problem.
    Rename it and move it.
2.  Consider using the standard's heading names: "Problem Statement" and
    "Proposed Architecture."
3.  Terms rely on the brief ("ground rule," "overlap rule"). Define them, or
    link the brief.
4.  **Drafting notes left in.**
    *   "Change any of them if you prefer."
    *   "Decided by the author when…"

    Remove them, or move them to a decision log.
5.  `team_aliases` is nested inside another table's bullet; give it its own.
6.  The diagram's right border is uneven.
7.  Lines 418 and 687 run past 80 columns.
8.  Additional Resources has no links; add URLs.
9.  The Championship is both conditional and counted as included.
10. **Repetition and layout.**
    *   The security text is duplicated between Sign-in and the NFRs.
    *   The test-only sign-in is introduced only in the NFRs.
    *   Goals mixes the definition of done with scope; add sub-headings.
    *   Horizontal rules are used unevenly.

--------------------------------------------------------------------------------

## Part C: Style reviewer

### 🟡 Majors

1.  **"Option B" points outside the document** (line 221). Use
    "### Stack (chosen by the author)."
2.  **"Routine choices; change any of them if you prefer"** (lines
    226–227) makes it unclear which choices are firm. Drizzle is required.
    Rewrite to say any can be swapped except where a requirement depends on
    it.
3.  **"Provider IDs live only in `external_ids`" is contradicted** by
    `accounts`, the QID columns and `source_match_id`. Rewrite to list the
    exceptions.
4.  **"The ground rule" is never defined** (line 326). State it in full.
5.  **The Championship is both conditional and confirmed.** Also, "the full
    set of teams" overclaims, since the snapshot likely holds current
    teams only.
6.  **The status of goals 5–12 is unclear.** Rewrite: "Goals 1–4 are the
    release criteria. Goals 5–12 are in scope but don't block release."
7.  **Goals 1 and 2 can't be measured.**
    *   Define how taps are counted, including date and ground changes.
    *   Replace "about 30 tricky matches" with "at least 30 matches,
        including at least one of each listed case."
    *   Use "edge-case fixture set" consistently.
8.  **The test-sign-in build rule reads backwards** (lines 658–660). As
    written it would break every E2E build. Rewrite: "A production build
    fails if `E2E_TEST_AUTH=1` is set."
9.  **"Production data is never used for previews" contradicts "a copy of
    the database"** (lines 673–675). Say where preview branches come
    from.
10. **"Any data shown before a match is logged"** (line 122) conflicts with
    the lookup list. Rewrite: "any match data shown outside the logging
    flow."
11. **The open question says one date, but the flow fetches three days.**
    Rename it and align the wording.
12. **The venue time zone is used before the venue is known** (step 2 vs
    step 5).
13. **`awarded` is ambiguous.** Define it as "never played." A played match
    whose result is later changed stays `played` with the changed score.
14. **Absolute claims.**
    *   "Nothing can fail unattended" (line 506);
    *   "The user is told and nothing is lost" (lines 469–470);
    *   "Nothing typed is lost" (line 187).

    Reword each to say what actually happens.
15. **Rejection reasons cite criteria that aren't in this document,** such
    as "the first success criterion" and "it works." The claim that
    Next.js with Postgres is the stack employers name most often has no
    source; attribute it to the author's reading of job ads.

### 🟢 Nits

1.  "Costs $0" is a constraint, not a measured fact.
2.  Say the search for competing web apps wasn't exhaustive.
3.  "Much faster with a keyboard" is unmeasured.
4.  "Real" is repeated, and "not a to-do app" is an aside.
5.  "The risk is the opposite one" has no clear referent.
6.  "In one paragraph" labels a bulleted list.
7.  "Busy cities" is vague.
8.  "No lock-in" overclaims.
9.  "Portfolio quality" is a subjective label.
10. "Sign in in."
11. "Limits exposure" overstates; the demo and test fixtures publish
    provider data.
12. Figures from memory are written as facts; mark each one
    "(unverified)." Also, "adds up to about a second" hedges twice.
13. Reword CUJ 1's opening.
14. Reword "groups nearby points by itself."
15. Remove the notes about the drafting process.
16. Reword "The ground list always works."
17. **Rendering wording.**
    *   "The main risk of this stack" is an unsupported ranking.
    *   The rebuild triggers leave out "delete."
    *   "Never waits on the database" ignores the first build.
    *   "Never stored" should be "never stored in the database."
18. The alias examples should be shown in the stored, normalised form.
19. Add a cache rule for future dates.
20. **Informal wording in the Alternatives.**
    *   "competes head-on"
    *   "fewer reasons not to switch" (a double negative)
    *   "friendlier"
    *   "a richer data story"
    *   "built in a weekend"
    *   "not taken forward," which repeats "Rejected by author."
21. **NFRs.**
    *   They repeat the security text.
    *   The list of outside requests leaves out the sign-in redirects.
    *   Define 1.5 s as a p95 response time.
    *   Make the catalog size limit a CI check.

--------------------------------------------------------------------------------

## Findings raised by more than one Stage 7 reviewer

| Issue | Design | Structural | Style |
| --- | --- | --- | --- |
| Missing Risks section | M11 | S-B1 | — |
| `awarded` is ambiguous | M2 | M5 | M13 |
| Lookup time-zone order | M5 | M4 | M12 |
| Championship counted both ways | N4 | Nit 9 | M5 |
| "Option B" label | — | M2 | M1 |
| Provider IDs "only in `external_ids`" | N2 | — | M3 |
| Test sign-in rule | M13 | — | M8 |
| "Nothing can fail unattended" | M8 | — | M14 |
