# 0001: Stack

*   **Status:** accepted, 2026-12-10.
*   **Detail:** [match-attendance-tracker.md, "Stack"](../designs/match-attendance-tracker.md#stack)

## Context

One developer, a budget of $0 a month, and a site that should also show
full-stack work to employers. The site needs accounts for one author, a
relational model with date-range rules, public pages that cost nothing to
serve, and a phone logging screen that works without signal.

## Decision

*   **Next.js 16** (App Router, Cache Components) with React 19 and
    TypeScript, on **Vercel's Hobby plan**.
*   **Postgres on Neon's free plan**, reached with the ordinary `pg` driver
    through **Drizzle ORM**. The same driver works locally, in CI and in
    production.
*   **Better Auth** (stable 1.x) with GitHub sign-in, limited to an
    approved list of GitHub IDs by a hook that runs before a user is created.
*   **football-data.org** (free tier) as the only match-data source.
*   **MapLibre GL** with OpenFreeMap tiles, plus a local outline style when
    the tiles can't load.
*   **Serwist** for the service worker. Its Next.js plugin needs webpack,
    so production builds run `next build --webpack`.
*   **Vitest** for unit and database tests, **Playwright** for end-to-end
    tests.

## Alternatives

*   **Cloudflare Pages, Workers and D1:** Workers aren't Node, and SQLite
    can't enforce the "no two home grounds at once" rule.
*   **A static frontend with Supabase:** free projects pause after about a
    week idle, which would break logging after a quiet spell.
*   **Auth.js v5:** still a beta, and its maintainers now point new
    projects to Better Auth.
*   **Neon's serverless driver:** it can't talk to an ordinary Postgres, so
    tests would need a second driver.

## Consequences

*   Postgres enforces the date-range rules with exclusion constraints
    (`btree_gist`), written in one hand-made migration.
*   Production builds use webpack while `next dev` keeps Turbopack, with
    the service worker off in development.
*   Nothing in the stack has a monthly cost at one user's scale.
