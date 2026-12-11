# 0004: Lookup at logging time

*   **Status:** accepted, 2026-12-10.
*   **Detail:** [match-attendance-tracker.md, "Provider integration"](../designs/match-attendance-tracker.md#provider-integration-football-dataorg-v4)

## Context

Logging at the ground should take three taps: open, pick the match, log.
That needs the day's fixtures. The free football-data.org tier allows 10
requests a minute, covers a fixed set of leagues, and delays scores.

## Decision

*   **Matches are looked up when the user logs**, with one request for the
    chosen date across every covered league. The request covers a three-day
    window, so a late kickoff in Brazil that falls on the next UTC day is
    still found, and the results are filtered by each competition's local
    date.
*   **Nothing is cached or synced.** Every lookup goes to the provider.
*   **Failures fall back to manual entry** with the date kept, and the
    message says why: timeout, rate limit, not available, bad response or
    no connection.
*   **Results arrive later.** A match logged before it ends is `pending`.
    Pending matches are refreshed, by ID, when the user next opens the
    app, at least three hours after kickoff.
*   **Provider teams are linked once.** A provider team the catalog
    doesn't know can be linked to a catalog team, or a new one, from the
    confirm screen, and is recognised from then on.

## Alternatives

*   **A nightly sync of every covered league:** logging would never wait
    on the API, but most synced data would never be read, free schedulers
    can stop without notice, and storing a full copy of provider data adds
    licence exposure.
*   **A lookup cache table:** one user never nears the rate limit, and a
    cache would get in the way of corrections.
*   **A second provider for more leagues:** doubles the team-matching work,
    and its free plan may not serve the current season.

## Consequences

*   Leagues outside the free tier are manual entry only.
*   No provider data is stored beyond the copied status and score of
    matches the user logged.
*   Test and demo fixtures are written by hand in the provider's format;
    real responses are never committed.
