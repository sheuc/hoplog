# Provider fixtures (invented)

Hand-written responses in football-data.org v4's format, served by
`scripts/mock-football-data.ts` in end-to-end tests. **The results are made
up**; only the team IDs are real, and they exist in `data/seed/teams.csv`,
except provider team `99901` ("Northfield Town FC"), which is deliberately
unknown to test linking.

- `matches.json`: every match the mock knows, around the sample date
  **2025-03-15**. It covers each status, extra time (9100006), a shootout
  with only `fullTime` to subtract from (9100007), an unlinked team
  (9100008), a Brazil evening kickoff that lands on the next UTC day
  (9100012), and one the night before in São Paulo (9100013).
- `updates.json`: later states served for `?ids=` and `/v4/matches/{id}`,
  so refreshing pending matches has something to find.

Real provider responses are never committed (decision record 0006,
alternative N); `.local-fixtures/` is git-ignored for those.
