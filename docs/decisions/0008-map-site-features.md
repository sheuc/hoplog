# 0008: Features from a ground-mapping site

*   **Status:** accepted, 2026-12-11. Extends [0007](0007-solo-features.md).
*   **Detail:** [match-attendance-tracker.md, "Lists, journeys, matchdays and fixtures"](../designs/match-attendance-tracker.md#lists-journeys-matchdays-and-fixtures)

## Context

A review of a web ground-mapping site turned up 14 ideas. Each was judged
against the same rules as 0007: one user, $0, no photos, no paid data, no
social features. Seven were chosen; the other seven wait (more ready-made
lists, a season goal, levels, a poster, a season wrapped, upcoming trips,
offline tickets).

## Decision

Build these seven:

*   **Spreadsheet import** (`/import`): paste rows of date, home, away and
    optionally score and competition. Each row is placed at the home
    team's ground on that date and logged as a manual match. The whole
    import can be undone straight after.
*   **Ground lists ("collections"):** the user's own named lists of grounds,
    with progress and an optional deadline.
*   **Journey lines:** on the grounds map, great-circle lines from the
    private home location to each visited ground, thicker for more visits.
    They can be switched off.
*   **Home-fan visitor map:** for the home club, which clubs the user has
    seen visit, with the club's record against each, and lines from each
    visitor's ground on the match date.
*   **Matchday heat map and streaks:** a calendar of matchdays per year on
    the stats pages, plus the longest and current runs of weeks with a
    match.
*   **Shareable card:** a picture of the totals or a year (square or story
    size), drawn in the browser and saved or shared from there.
*   **Fixture sync:** the home club's next matches on the overview, from
    football-data.org.

## Consequences

*   **Two new tables,** `collections` and `collection_grounds`, in
    migration 0004. Lists are private, at most 50 per user and 300 grounds
    each. They are exported, and an import merges into a list with the
    same name.
*   **Journey lines show the home location's rough position,** so they are
    only on the signed-in grounds page, never on the public profile.
*   **The share card never leaves the device.** It is a canvas; nothing is
    uploaded or stored.
*   **Fixture sync makes one provider call per club per hour** at most
    (cached with `cacheTag('fixtures:<id>')`, a few minutes after a
    failure), well inside the free tier's 10 a minute. Only clubs linked to
    a provider team can show fixtures. It has been tested against the mock
    provider only; the free tier's `/v4/teams/{id}/matches` still needs a
    real check (see [0006](0006-provider-findings.md)).
*   **Imported rows are ordinary manual matches** (`source = manual`), so
    the already-logged and near-duplicate rules apply to them as they do to
    one typed in. A row already logged, a near-duplicate (same teams a day
    either side) and a row whose home team had no known ground on the date
    are each reported and left out; the user can log those by hand.
*   **Streaks and the calendar count only matches with a known day.** A
    match dated only to a month or year isn't shown on them.
