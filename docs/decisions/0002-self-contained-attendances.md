# 0002: Self-contained attendances

*   **Status:** accepted, 2026-12-10.
*   **Detail:** [match-attendance-tracker.md, "attendances"](../designs/match-attendance-tracker.md#attendances)

## Context

A logged match refers to two teams and a ground in the catalog. Names
change: grounds are renamed for sponsors, and clubs rebrand. A provider can
also correct a result after the fact. The log is personal history and should
read the way it happened.

## Decision

Each attendance stores its own copy of what was true when it was logged:

*   the team and ground **names**, with the ground's official name on the
    match date;
*   the **status and score**, split into regular time, extra time and
    shootout;
*   the **ground**, chosen per match rather than derived from the home team.

The catalog IDs stay alongside, for counting distinct grounds and for the
map. Nothing updates an attendance by itself:

*   "Update names" copies the catalog's current names, on request;
*   "Refresh from source" copies the provider's status and score, on
    request, and never touches the names or the ground;
*   pending matches fetch their result once, when the user next opens the
    app.

## Alternatives

*   **Shared match records** that every user's attendance points at: a
    correction would reach everyone, but it needs merge logic, ID mapping,
    and rules for conflicts with the user's own edits.

## Consequences

*   Pages read one table and never join through to names.
*   The export file carries the copied names, so an import restores the
    log as it was even if the catalog has changed since.
*   A wrong name stays wrong until the user asks to update it, which is
    deliberate.
