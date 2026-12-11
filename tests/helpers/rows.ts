// A logged match as the insight, badge and checklist functions see it, with
// defaults for every field the test doesn't care about.

import type { InsightRow } from '@/lib/insights';

let n = 0;
export function insightRow(overrides: Partial<InsightRow> = {}): InsightRow {
  n += 1;
  return {
    id: `m${n}`,
    localDate: '2024-01-01',
    datePrecision: 'day',
    homeTeamId: 'ars',
    awayTeamId: 'che',
    homeTeamName: 'Arsenal',
    awayTeamName: 'Chelsea',
    groundId: 'emirates',
    groundName: 'Emirates Stadium',
    competitionId: 'eng-1',
    competitionName: 'Premier League',
    status: 'played',
    score: { rt: [1, 0] },
    rating: null,
    checkedIn: false,
    ground: { city: 'London', countryCode: 'GB-ENG', latitude: 51.555, longitude: -0.108 },
    ...overrides,
  };
}
