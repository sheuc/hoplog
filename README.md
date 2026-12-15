# Hoplog

Log the football matches you attend in person, and get a list and map of the
grounds you've visited, with stats and a shareable profile. At the ground it
takes three taps: open the site, pick the match, log. With no signal, the match
waits on the phone and is sent when the connection returns.

From the log it also works out:

- **stats:** countries, teams seen with their record in your matches, competitions,
  years and records, plus distance travelled from a private home location;
- **badges** for milestones and one-offs, each dated by the match that earned it;
- **league ground checklists:** how many of each league's current grounds you've been to;
- a **year in review** and **on this day**;
- a **matchday calendar** with week streaks, and a **picture of your totals**
  to save or share.

Each match can have a 1–5 rating and an opt-in location check-in. The grounds
page has a **map explorer** (filter by year and country, play your log back
year by year, shade the countries you've visited, with journey facts such as
your farthest trip), **journey lines** from home, a private wishlist, your own
**ground lists** (with optional deadlines), and the clubs you've seen visit your
home club. The overview shows your club's **next fixtures**, and old
matches can be **imported from a spreadsheet**.

- **Try it:** the demo at `/demo` runs entirely in your browser on sample data;
  nothing is sent to the server.
- **Status:** build steps 1–10 are done; the first deploy (step 11) is next.
- **Design:** [docs/designs/match-attendance-tracker.md](docs/designs/match-attendance-tracker.md)

## How it works

```text
 BROWSER (phone or laptop)
 +----------------------------------------------------------------------+
 |  /log (static shell)          /demo (static)       /matches etc.     |
 |      |                           |                 (per request,     |
 |      v                           v                  Server Actions)  |
 |  AttendanceStore interface                                           |
 |    ServerStore --> /api/*        BrowserStore --> IndexedDB only     |
 |      | offline? --> outbox (IndexedDB) --> sent when back online     |
 |  Catalog search: /catalog.json + user's own entities (IndexedDB)     |
 |  Service worker (Serwist): precaches /log, assets, catalog.json      |
 +------|---------------------------------------------------------------+
        | HTTPS
 +------v------------------------ VERCEL --------------------------------+
 |  CDN: /, /demo, /sources, /u/[handle], /catalog.json, /log           |
 |  Route handlers /api/*: lookup, attendances, teams, grounds,         |
 |    export, import, auth (Better Auth)                                |
 |  Server Actions: hide, delete, profile settings                      |
 |  src/server: lookup, attendances, profile, export and import         |
 |  src/lib (shared, pure): stats, names, time zones, provider mapping  |
 +------|-----------------------------|----------------------------------+
        | HTTPS (X-Auth-Token)        | SQL (pg)
        v                             v
  football-data.org v4          NEON POSTGRES
  (free tier)                   users, catalog (teams, grounds, dated
                                names and home grounds), attendances
```

- **Logging:** `/log` looks up the chosen date's matches in the covered leagues
  from football-data.org, at the moment you log. Nothing is synced or cached.
  It suggests the home team's ground on that date, from a hand-curated catalog
  with dated ground names and home grounds. Anything else is entered by hand.
- **Each logged match keeps its own copy** of the names, status and score as
  they were. Results for matches logged mid-game are fetched the next time you
  open the app.
- **Pages render in exactly three ways:**
  - public pages are built ahead of time and served from the CDN;
  - `/log` is one static page for everyone;
  - signed-in pages render on each request.
- **Sign-in** is GitHub only, limited to an approved list of GitHub IDs.

- **Insights, badges and checklists** are pure functions in `src/lib`, worked out
  when shown from the same rows as the stats. Hidden matches stay out of them on
  the public profile.

### Decision records

1. [0001: Stack](docs/decisions/0001-stack.md)
2. [0002: Self-contained attendances](docs/decisions/0002-self-contained-attendances.md)
3. [0003: The ground model](docs/decisions/0003-ground-model.md)
4. [0004: Lookup at logging time](docs/decisions/0004-lookup-at-logging-time.md)
5. [0005: The three rendering rules](docs/decisions/0005-rendering-rules.md)
6. [0006: Provider and free-tier findings](docs/decisions/0006-provider-findings.md)
7. [0007: Solo features from mobile trackers](docs/decisions/0007-solo-features.md)
8. [0008: Features from a ground-mapping site](docs/decisions/0008-map-site-features.md)

## Running locally

You need Node.js 20.9 or later, pnpm, and Docker (for Postgres).

```sh
pnpm install
cp .env.example .env.local      # local defaults; fill in the blanks you need
docker compose up -d            # Postgres 17 on localhost:5432
pnpm db:migrate                 # create the tables
pnpm db:seed                    # load the catalog from data/seed/
pnpm dev                        # http://localhost:3000
```

The service worker is only built by `pnpm build`. Use `pnpm build && pnpm
start` to try offline logging.

**Signing in locally.** Either:

- create a GitHub OAuth app with the callback
  `http://localhost:3000/api/auth/callback/github`, and set `GITHUB_CLIENT_ID`,
  `GITHUB_CLIENT_SECRET`, `BETTER_AUTH_SECRET` and your numeric GitHub ID in
  `ALLOWED_GITHUB_IDS`; or
- use the test sign-in: run `pnpm db:seed:test`, which creates
  `e2e@example.test`, then start the app with `E2E_TEST_AUTH=1`. The sign-in
  page then shows an email and password form. The password is
  `E2E_TEST_PASSWORD`, or the default in `scripts/seed.ts`. A Vercel build
  refuses to start with `E2E_TEST_AUTH=1`.

**Match lookups without an API key.** `pnpm mock:football-data` serves the
hand-written fixtures in `tests/fixtures/football-data/` on port 4010. Set
`FOOTBALL_DATA_BASE_URL=http://localhost:4010` and any non-empty
`FOOTBALL_DATA_API_KEY`. The sample date is 2025-03-15. Dates 2099-01-01 to
2099-01-05 return each failure type.

## Testing

| Command | What it does |
| --- | --- |
| `pnpm lint` | ESLint, including the rule that keeps server code out of the browser |
| `pnpm typecheck` | Generates Next.js route types, then runs `tsc` |
| `pnpm test` | Vitest unit tests, and database tests on per-file copies of a seeded template database |
| `pnpm test:coverage` | The same, with the coverage limits (80% of lines; 100% for stats) |
| `pnpm build && pnpm test:e2e` | Production build, then Playwright on desktop Chromium, mobile WebKit, and an offline project with the service worker |
| `pnpm demo:build` | Rebuilds the demo's sample lookups; CI fails if the committed file differs |

The end-to-end tests start the mock provider and the app themselves, and reset
the test user's log first. CI runs all of the above against a Postgres
service, with no repository secrets.

## Data sources

- **Matches:** Football data provided by the Football-Data.org API.
- **Catalog:** teams and grounds start from [Wikidata](https://www.wikidata.org/)
  (CC0) and are curated by hand in `data/seed/`.
- **Map:** tiles by [OpenFreeMap](https://openfreemap.org/) © OpenMapTiles, data
  from OpenStreetMap; the offline outline and the country shapes are from
  [Natural Earth](https://www.naturalearthdata.com/) (public domain).

The repository holds no recorded provider responses. Test and demo fixtures are
written by hand in the provider's format.

## License

Code: MIT. See [LICENSE](LICENSE). The catalog in `data/seed/` is CC0, derived
from Wikidata and curated by the author.
