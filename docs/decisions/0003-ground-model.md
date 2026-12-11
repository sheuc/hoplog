# 0003: The ground model

*   **Status:** accepted, 2026-12-10.
*   **Detail:** [match-attendance-tracker.md, "grounds"](../designs/match-attendance-tracker.md#grounds)

## Context

"Grounds visited" is the headline stat, so what counts as one ground has to
be clear. Clubs move (Tottenham played at Wembley for two seasons), stadiums
are renamed, and some are rebuilt on the same site.

## Decision

*   **A ground is a physical stadium.**
    *   A rename keeps the same ground.
    *   A new stadium, or a full rebuild on the same site (old and new
        Wembley), is a new ground.
    *   A temporary home is its own ground.
*   **Names are dated.** `ground_names` holds each official name with a
    half-open `[valid_from, valid_to)` range. An exclusion constraint stops
    a ground having two official names at once. Nicknames are aliases and
    may overlap.
*   **Home grounds are dated too.** `team_home_grounds` records which
    ground a team used and when, with the same no-overlap rule per team.
    Clubs sharing a ground are fine.
*   **History only suggests.** When a match is logged, the home team's
    ground on that date is offered; the user can change it, and the
    attendance stores whatever was chosen (`ground_source` says which).

## Alternatives

*   **One name per ground:** simpler, but an old match would show today's
    sponsor name.
*   **Deriving the ground from the home team at display time:** wrong for
    neutral venues, temporary moves and finals.

## Consequences

*   The catalog needs researched date ranges for clubs that moved; these
    are curated by hand in `data/seed/`.
*   Offline and in demo mode there is no date history (`catalog.json` has
    only current home grounds), which is right for match day.
