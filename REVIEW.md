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
