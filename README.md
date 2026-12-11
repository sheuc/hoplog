# Hoplog

Log the football matches you attend in person, and get a list and map of the
grounds you've visited, with stats and a shareable profile.

**Status:** under construction (build step 1 of 11).

- Design: [docs/designs/match-attendance-tracker.md](docs/designs/match-attendance-tracker.md)
- Provider findings: [docs/decisions/0006-provider-findings.md](docs/decisions/0006-provider-findings.md)
- Review history: [docs/review/](docs/review/)

## Stack

Next.js 16 (App Router, Cache Components) on Vercel, Postgres on Neon through
Drizzle, Better Auth with GitHub sign-in, MapLibre with OpenFreeMap, Vitest and
Playwright.

## Running locally

Requires Node.js 20.9 or later and pnpm.

```sh
pnpm install
cp .env.example .env.local   # then fill in the blanks
pnpm dev                     # http://localhost:3000
```

| Command | What it does |
| --- | --- |
| `pnpm lint` | ESLint, including the rule that keeps server code out of the browser |
| `pnpm typecheck` | Generates Next.js route types, then runs `tsc` |
| `pnpm test` | Vitest unit and database tests |
| `pnpm build && pnpm test:e2e` | Production build, then Playwright on desktop Chromium and mobile WebKit |

## Data sources

Football data provided by the Football-Data.org API. Map tiles by
OpenFreeMap © OpenMapTiles, data from OpenStreetMap.

## License

Code: MIT. See [LICENSE](LICENSE).
