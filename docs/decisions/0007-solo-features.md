# 0007: Solo features from mobile trackers

*   **Status:** accepted, 2026-12-11. Narrows [Alternative B](../designs/match-attendance-tracker.md#b-matching-existing-apps-full-feature-set)
    and two lines of [Non-Goals](../designs/match-attendance-tracker.md#non-goals).
*   **Detail:** [match-attendance-tracker.md, "Insights, badges and checklists"](../designs/match-attendance-tracker.md#insights-badges-and-checklists)

## Context

Version 1 rejected matching existing mobile trackers' full feature set as
too large for one developer at $0. Most of that size came from features that
need other people or other data: friends, a feed, leaderboards, lineups and
goalscorers, photos. The rest needs only the user's own log, which version 1
already has, plus the catalog.

## Decision

Build the features that need nothing beyond the user's log and the catalog:

*   **Insights:** countries, teams seen with a won/drawn/lost record, competitions,
    years, results, records (biggest win, most goals, best rated, most
    visited ground) and, with a private home location, distance travelled.
*   **Badges:** milestone ladders (matches, grounds, countries, goals) and
    one-off achievements, each dated by the match that earned it.
*   **League ground checklists:** the current home grounds of each catalog
    league's clubs, ticked off by any visit.
*   **Year in review** and **on this day**.
*   **Ratings:** 1 to 5, per match, shown publicly.
*   **A grounds wishlist:** private.
*   **Check-in:** an opt-in browser-location check when logging.

All of it is worked out when shown and never stored, like the stats.

Still out:

*   friends, a feed and leaderboards: they need open sign-up first (see
    Future Improvements);
*   players seen, goalscorers and lineups: the free provider tier doesn't
    have them;
*   match photos: storage would break the $0 budget.

## Consequences

*   **Check-in is self-attested.** The browser compares its position with
    the ground's coordinates and sends only "checked in: yes". The server
    can't verify it, and the position is never sent or stored. With one
    approved user, that is enough; open sign-up would need more before a
    check-in counted toward anything shared.
*   **League membership is a new catalog file**, `competition-teams.csv`,
    generated from the Wikidata snapshot by `pnpm seed:draft:leagues`. It is
    the current season only, so a checklist means "this season's clubs'
    grounds", not "every ground the league has used". Five leagues' lists
    need a hand check (`data/seed/CURATION.md`).
*   **The public profile carries more,** but only from rows it already
    shows: hidden matches stay out of the badges, checklists and team
    records. The home location never leaves the signed-in stats page.
*   **The home club and home city are chosen, not guessed.** The overview
    first showed the most-seen team and country, which read as the user's
    own club and home. Now the user sets both in settings; with neither
    set, the overview links there instead. They aren't on the public
    profile.
*   **The export file gains optional fields** (`rating`, `checkedIn`,
    `wishlist`), so files from before this change still import. The format
    version stays 1.
