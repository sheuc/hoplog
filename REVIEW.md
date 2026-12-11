# Overnight review log

- **Branch:** `overnight/build-steps` (from `main` at `a422e9a`). Nothing pushed, nothing merged.
- **Plan:** continue the build order in
  [docs/designs/match-attendance-tracker.md](docs/designs/match-attendance-tracker.md),
  one step per commit, each verified with lint, typecheck, unit/db tests and build
  (plus end-to-end tests where the step has them).
- **Out of scope tonight:** step 11 (deploy) needs your accounts; anything needing
  real secrets is tested with mocks or throwaway values only.

Checklist:

1. Step 2b: catalog draft pipeline (Wikidata + football-data.org) and draft CSVs
2. Step 3: time zones, provider status/score mapping, stats with the golden test, `catalog.json`
3. Step 4: sign-in (Better Auth, GitHub, approved list, test-only sign-in)
4. Step 5: manual logging end to end
5. Step 6: lookup, team linking, pending refresh, mock provider
6. Step 7: public profile and map
7. Step 8: demo mode
8. Step 9: offline (Serwist, outbox)
9. Step 10: export/import, README, decision records

---

## Task 1: Step 2b, catalog draft pipeline: DONE (curation by hand still open)

Commit `6b8b303`.

**Files:** `scripts/wikidata-snapshot.ts`, `scripts/draft-seed.ts`, `scripts/catalog/{leagues,wikidata}.ts`,
`data/seed/*.csv`, `data/seed/CURATION.md`, `tests/unit/wikidata.test.ts`,
`tests/unit/catalog-validate.test.ts`, `package.json` (2 scripts), `.gitignore`, design doc build-order row.

- Two-stage pipeline:
  - `pnpm wikidata:snapshot` gathers teams, venues and places. Wikidata responses
    are cached in the git-ignored `data/wikidata/`. Provider responses are cached in
    the git-ignored `.local-fixtures/`.
  - `pnpm seed:draft` writes the CSVs plus a curation checklist.
- **Draft catalog:** 14 leagues, 298 teams, 338 grounds, 892 ground names and
  351 home-ground ranges. All 176 football-data.org teams are linked to a provider ID;
  I checked each pairing.
- **A bug found and fixed while checking the data:** the name matcher gave FC Barcelona
  Espanyol's provider ID. Matching now assigns the best pairs first, across the whole league.

**Results:**
- `lint`, `typecheck` and `build` pass.
- 82 of 82 tests pass, including a new test that `data/seed` passes the seed checks.
- The real catalog seeds into a clean local database in about 1 s.
- Spurs on 2018-03-01 resolve to Wembley Stadium.

**Assumptions and questions:**
- **Curation needed:** `data/seed/CURATION.md` lists 232 items to check by hand.
- **The 5 manual leagues are approximate** (Argentina 25, MLS 31, Liga MX 32,
  Belgium 18, Turkey 16 clubs). Wikidata's current-season items list no teams, so these
  came from "league" statements with no end date. That catches clubs relegated years
  ago; Liga MX's 32 includes old clubs. **Check them against the real tables.**
- **Hand edit:** Wikidata has no record of Spurs at Wembley, so I added the new Wembley
  (Q128468, opened 2007, a separate ground from the old Wembley, Q43279) and the
  2017-05-15 to 2019-04-03 range. Re-running `seed:draft` would overwrite this; it's
  noted at the top of `CURATION.md`.
- **The snapshot was fetched without a contact address in the User-Agent**, to avoid
  sending your details. That's why Wikidata limited the rate. When you re-run it, you
  can set `WIKIDATA_USER_AGENT` with your own contact.
- **Provider data in the repo:** `teams.csv` and `team-aliases.csv` contain
  football-data.org team IDs, names and three-letter codes, which the design needs.
  No raw provider responses are committed.
- **One wrong item to fix:** "Real Madrid (wd-Q2469894)" in the Liga MX list is a
  defunct Mexican club, not the Spanish one. Delete it during curation.

## Task 2: Step 3, time zones, provider mapping, stats and `catalog.json`: DONE

Commit: see `git log` ("Step 3: …").

**Files:** `src/lib/{timezone,football-data,stats,types,catalog-json}.ts`,
`scripts/build-catalog.ts`, `scripts/catalog/catalog-json.ts`,
`tests/golden/edge-cases.json`, 4 new unit test files, `package.json` (`build` now runs
`catalog:build` first), CI (coverage limits), and the design doc's build-order row.

- **Provider mapping:** every row of the status table and the score table has a test.
  - It includes the real Liverpool v PSG shootout response from Step 0.
  - Inconsistent scores (parts larger than the total) become "score unknown", not
    negative numbers.
- **Golden set:** 32 attendances covering every case listed in release criterion 2.
  - Expected totals were worked out by hand first: private 28 matches, 16 grounds,
    64 goals, 3 pending, 3 unknown; public 24, 14, 55, 2, 3.
  - The code matched both on the first run.
- **`catalog.json`:** built from `data/seed` before every `next build`. It's 149 KB
  raw and 35 KB gzipped; the build fails above 300 KB gzipped.

**Results:**
- `lint`, `typecheck` and `build` pass, and the end-to-end smoke test passes (2 of 2).
- 143 of 143 unit and database tests pass.
- Line coverage is 100% on `src/lib` and `src/server`, so `stats.ts` meets its 100% limit.

**Assumptions:**
- `SUSPENDED` maps to `pending`, as the design says.
- A missing `score.duration` is treated as `REGULAR`.
- The `catalog.json` "current" home ground and ground name are the ones in force
  on the build date (UTC).
