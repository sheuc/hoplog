# 0005: The three rendering rules

*   **Status:** accepted, 2026-12-10.
*   **Detail:** [match-attendance-tracker.md, "Rendering rules"](../designs/match-attendance-tracker.md#rendering-rules)

## Context

Public pages should cost nothing to serve and stay up when the database is
asleep. The logging page must open with no signal. Signed-in pages need the
session. Mixing these freely makes caching hard to reason about.

## Decision

Every page is rendered in exactly one of three ways:

1.  **Public, built ahead of time:** `/`, `/demo`, `/sources` and
    `/u/[handle]`. They are served from the CDN. A public profile is
    refreshed through cache tags when its owner changes something.
2.  **The static logging page:** `/log`. It is the same for every user and
    holds no user data. In the browser it loads data from `/api/*`, which
    checks the session, and the service worker caches it for offline use.
3.  **Signed-in pages rendered on each request:** `/matches`,
    `/matches/[id]` and `/settings`. They read the session inside a
    `<Suspense>` boundary, as Cache Components requires.

## Alternatives

*   **Rendering everything per request:** simpler caching, but public
    pages would wake the database and the logging page couldn't open
    offline.
*   **A static site built from a log kept in git:** nothing to pause, but
    logging from a phone would need a custom write path, and there would be
    no API or accounts.

## Consequences

*   A private profile and an unknown handle look the same ("Not found").
    Because the static shell is sent first, the status is 200 with a
    `noindex` tag rather than 404.
*   Changes that affect the public profile expire its cache at once
    (`revalidateTag(tag, { expire: 0 })`, or `updateTag` in Server
    Actions).
*   The CSP is a fixed header rather than per-request nonces, which would
    force every page to render on each request.
