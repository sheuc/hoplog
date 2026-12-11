# Stage 8: Intermediate Zoom Out

*   **Target:** `docs/designs/match-attendance-tracker.md` (full file)
*   **GoldfishContext:**
    *   `concepts_brief.md`
    *   `zoom_out_report.md`
    *   `comprehension_report.md`
    *   `critic_report.md`
*   **Reviewer:** `egm-zoom-out`, using the `zoom-out-standard`
*   **Date:** 2026-12-10
*   **Failed reviewers:** none.

This review ran in uninterrupted mode, so the document was not edited after
Stage 5. This stage checked the fixes **proposed** in Stages 6 and 7 for scope
creep, for conflicts between stages, and for anything missed.

**ID key:**

*   `S5-ZO-` and `S5-IC-`: Stage 5, from the Zoom Out and Inventive Catalyst
    reviewers.
*   `S6-#`: Stage 6, Comprehension.
*   `S7-D-`, `S7-S-` and `S7-St-`: Stage 7, from the Design, Structural and
    Style reviewers.

--------------------------------------------------------------------------------

## Verdict: approve with changes

**What still holds:** the core architecture is sound.

*   Looking a match up when it's logged.
*   Self-contained attendances.
*   One shared pure stats module.
*   The database enforcing the rule against overlapping home grounds.
*   Export as the backup.

**The main risk now is the review itself.** Applying every Stage 6 and 7 fix
as written would add:

*   an event log;
*   a smarter cache;
*   a stale-data fallback on the server;
*   automatic backups;
*   a pipeline shared between browser and server;
*   IDs generated on the phone;
*   two "awarded" statuses;
*   a four-step time-zone chain;
*   a check that pages finished rebuilding;
*   account linking across sign-in providers;
*   sign-in on preview deployments.

That amounts to a second system on top of a one-user, $0 log. Most real
defects can be fixed with one rule or one column. Several proposals also stop
being needed once the Stage 5 simplifications are applied.

**Process note:** Stage 7 only reviewed lines 1–718. Some of its findings are
partly answered already in the implementation plan:

*   export by Wikidata QID, in file 33;
*   the status mapping, in file 27.

**Counts:** 2 Blockers, each with a small fix; 11 Majors; 9 Nits.

--------------------------------------------------------------------------------

## 🔴 Blockers

### B1. A match logged at the stadium has no valid status. Fix it with one status.

*   **Raised in:** S6-#1, S5-IC-F1 and S7-D-M1.
*   **Lines:** 167–176, 347–348, 1013–1016, 1044–1047.
*   **Adopt, in a simpler form:**
    *   Add one status, `pending`. The provider's "scheduled" and "in play"
        statuses map to it.
    *   A pending match counts as a match and a ground, but its goals don't
        count until it's final.
    *   Automatic refresh only touches `pending` rows. If the user types a
        score, the match becomes `played` and is never refreshed
        automatically. That avoids needing a separate "edited by the user"
        flag.
    *   Refresh pending matches with one request from the browser when the
        match list opens, for looked-up matches that kicked off more than
        about 3 hours ago. This reuses refresh from source.
    *   Add a pending case to the golden test.
*   **Reject:**
    *   refreshing while the server renders a page, or on every signed-in
        request;
    *   a separate status-mapping document. Add the `pending` row and
        "an unknown status counts as a failure" to file 27 instead.
*   **Check rather than design:** whether the provider's `fullTime` score
    includes shootout goals. Add it to the free-tier checks.

### B2. The offline logging screen can't open. Accept the fix, but limit offline scope.

*   **Raised in:** S7-D-B1, S5-ZO-M3, S5-IC-F3 and S6-#6.
*   **Adopt:**
    *   A third rendering rule: `/log` is a static page shell, and the API
        checks sign-in.
    *   Serwist in place of a hand-written service worker.
    *   Offline entry uses existing catalog teams and grounds only. Creating
        new ones needs a connection.
    *   Queued entries are sent with `confirmNearDuplicate=true`, and any
        warnings are listed afterwards.
    *   The outbox keeps entries when the server says the user isn't signed
        in (401), and asks them to sign in again.
    *   Call `navigator.storage.persist()`.
*   **Reject:**
    *   IDs generated on the phone, and "ground to be confirmed"
        placeholders;
    *   separate idempotency keys. The existing unique rule already turns a
        resend into "already logged";
    *   S5-IC-F2's saved copy of today's matches on the phone, and its
        stale-data fallback on the server. The lookup list is already in the
        page's memory if `/log` was opened while online.
*   Extend the existing `offline-queue.spec.ts` rather than adding a new test.

--------------------------------------------------------------------------------

## 🟡 Majors

| # | Issue | Recommendation |
| --- | --- | --- |
| M1 | **The lookup cache.** Three stages propose three conflicting fixes: S5-ZO-M1, S5-IC-F2, S6-#2 and S7-D-M4. | Adopt S5-ZO-M1 and **remove `lookup_cache`**. Reject S7-D-M4's smarter cache rules and S5-IC-F2's server fallback. *Missed by every stage:* `refreshFromSource` should fetch the single match by `source_match_id`, not re-run a whole-date lookup. Confirm the single-match endpoint in the free-tier checks. |
| M2 | **Demo mode and offline ground suggestion.** Raised in S5-ZO-M2, S5-IC-F4 and S6-#3. | Adopt S5-ZO-M2: build the demo candidates at build time with the real server code. Add one current `home_ground_id` per team to `catalog.json`, and list the file's fields. Offline logging only happens on match day, so the current ground is the right suggestion. Reject S5-IC-F4's shared pipeline and data interface. Drop "enforces the same uniqueness rule" from `BrowserStore`. |
| M3 | **"Awarded."** Raised in S6-#7, S7-D-M2, S7-S-M5 and S7-St-M13. | Adopt S7-St-M13: `awarded` means never played. A match played and then awarded stays `played`, with the score from the pitch. A refresh never changes `played` to `awarded`. Reject a second status or a `was_played` flag. |
| M4 | **The order of time zone and date filtering.** Raised in S5-ZO Nit 1, S6-#5, S7-D-M5, S7-S-M4 and S7-St-M12. | Add a `time_zone` column to `competitions`, set by hand for 9 rows (Brazil uses `America/Sao_Paulo`). Filter by date first, then suggest the ground for the user's chosen date. Reject S7-D-M5's four-step chain; the phone's own time zone says nothing about the venue. Keep its evening-kickoff test fixtures. |
| M5 | **Public profile freshness.** Raised in S5-ZO-M4, S5-IC-F6, S6-#4 and S7-D-M3. | Pre-build public handles with `generateStaticParams`, returning an empty list if the database can't be reached. For changes that reduce what's public, **expire the page immediately** rather than showing the old version while it rebuilds. Add "hide, load, it's gone" to `public-profile.spec.ts`. Reject a request after deploy to warm the page, a check that rebuilds finished, and monitoring for failed rebuilds. |
| M6 | **Observability.** Raised in S5-ZO Nit 7, S7-D-M8 and S7-St-M14. These conflict directly. | Delete "nothing can fail unattended." Show the outbox count in the app. Reject `event_log`: every unattended failure it would record shows up to the only user the next time they use the site. Drop `/status` and show the unlinked-team count on the settings page. |
| M7 | **Provider IDs.** Raised in S5-ZO-M6, S7-D-N2 and S7-St-M3. | Adopt S5-ZO-M6: replace `external_ids` with a unique `teams.football_data_team_id` column, and line 306 then becomes simply true. Reject keeping the general table with a list of exceptions. |
| M8 | **Missed by earlier stages: two sign-in providers serve no one in version 1.** Related to S7-D-M12. | Use **one provider** (GitHub suits a portfolio) and approve by account ID. Employers use demo mode. Move the second provider to Future Improvements. That makes S7-D-M12's account-linking policy unnecessary. |
| M9 | **Missed by earlier stages: preview deployments with a Neon database branch for each pull request are a team workflow.** Related to S7-D-N6, S7-D-M13 and S7-St-M9. | Turn previews off, or run them with no database. Sign-in on previews can't work anyway: OAuth doesn't allow wildcard callback URLs. Allow test sign-in only when `E2E_TEST_AUTH=1` and `VERCEL` is unset. Reject the extra CI test for previews and the branch clean-up. |
| M10 | **The Risks section.** Raised in S7-S-B1 and S7-D-M11. | Adopt a short table of about 8 rows, collecting what's already in the design. Mark most rows "accepted": Vercel's non-commercial terms, the restore window, exact dates shown publicly, and no account deletion while the author is the only user. Reword goal 11 to "the data model is multi-user." Reject adding new mitigations through the table. |
| M11 | **The checks still gate approval.** Raised in S5-ZO-M8, S7-D-M9, S6-#10, S7-St-M5 and S7-St Nit 12. | Run the free-tier checks and read the terms, then delete the branches that turn out unnecessary. Reject building a parallel set of invented test fixtures unless the terms forbid recorded ones. Reject tracking the source of every field; `source` and `ground_source` are enough. |

--------------------------------------------------------------------------------

## 🟢 Nits

1.  **Approximate dates.**
    *   Apply the unique rule only when the exact day is known. Store an
        approximate date as the first day of the period, plus its precision.
    *   Reject a start-and-end date range, a unique rule on
        `source_match_id`, and closing the "duplicate team created by the
        user" gap for one user.
2.  **The merge column: conflicting proposals.** Stage 5 drops
    `teams.merged_into_id`; Stage 7 adds `grounds.merged_into_id`. Drop
    both.
3.  **Ground nicknames.** Put ground aliases in the seed and `catalog.json`.
    Reject a `ground_aliases` table.
4.  **Seeding home grounds.**
    *   Load home-ground ranges only from the hand-curated CSV. Use Wikidata
        once, to draft that file.
    *   The database rule then makes a bad seed fail loudly.
    *   Write down the estimated row count.
5.  **Export and import.**
    *   The round-trip test resets the **whole** database.
    *   Catalog entries without a Wikidata QID are matched by name and
        country.
    *   Reject exporting provider links.
6.  **Backups.**
    *   Reject an automatic off-site copy on every change.
    *   Optionally, add "last export N days ago" in settings.
7.  **Missed by earlier stages: privacy.**
    *   The default handle comes from the email address, and it then appears
        in the public URL. Require the user to choose a handle before the
        profile can go public.
    *   List the public profile's fields, and never publish `notes`.
8.  **Missed by earlier stages: small scope creep.**
    *   The match list filters by "season," but seasons aren't stored and
        leagues use different calendars. Filter by year instead.
    *   `computeStats` adds "countries" and "grounds per competition." Drop
        them, or add them to the golden test.
    *   Put Stage 6 and 7 fixes into tests, not into more plan detail.
9.  **Editorial changes to adopt as written:**
    *   remove the "option B" label;
    *   define the ground rule;
    *   remove the drafting notes;
    *   fix the heading levels;
    *   align the diagram, after the removals above;
    *   rename the open question;
    *   mark goals 1–4 as release criteria;
    *   make goals 1 and 2 measurable;
    *   start the demo on a sample date.

    S5-ZO-M5's fallback map that reuses MapLibre still stands; no later
    stage contradicts it.

--------------------------------------------------------------------------------

## Adopt or reject, at a glance

**Adopt:**

*   the `pending` status;
*   a static `/log` page shell, with Serwist;
*   remove `lookup_cache`;
*   a time zone for each competition;
*   pre-build public handles, and expire pages immediately when something is
    made less public;
*   the `football_data_team_id` column;
*   the unique rule applied only to exact dates;
*   a chosen handle, and `notes` never published;
*   the editorial fixes.

**Adopt, in a simpler form:**

*   refresh pending matches when the match list opens;
*   a short Risks table;
*   one sign-in provider;
*   no Neon database branch for each pull request;
*   each team's current home ground in `catalog.json`;
*   seed home grounds from the hand-curated CSV only;
*   refresh by match ID.

**Reject:**

*   S7-D-M4's cache rules;
*   S5-IC-F2's server fallback and the copy of matches on the phone;
*   S5-IC-F4's shared pipeline;
*   S7-D-M5's time-zone chain;
*   two "awarded" statuses or a `was_played` flag;
*   `event_log`;
*   the check that rebuilds finished;
*   automatic off-site backup;
*   IDs generated on the phone and "ground to be confirmed" placeholders;
*   idempotency keys;
*   `grounds.merged_into_id`;
*   a `ground_aliases` table;
*   start-and-end approximate dates;
*   a policy for linking several sign-in providers;
*   the sign-in setup for preview deployments;
*   a parallel set of invented test fixtures, before the terms have been
    read.
