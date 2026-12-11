// The duplicate rules for stores that keep attendances in memory or IndexedDB
// (demo mode). The server applies the same rules in SQL
// (src/server/attendances.ts); tests/unit/duplicates.test.ts pins them down.

import { addDays } from './timezone';
import type { Attendance, DatePrecision } from './types';

type Fixture = { localDate: string; datePrecision?: DatePrecision; homeTeamId: string; awayTeamId: string };

/** The ID of an existing day-precision attendance of exactly this fixture on this date. */
export function sameFixture(existing: readonly Attendance[], input: Fixture, exceptId?: string): string | undefined {
  if ((input.datePrecision ?? 'day') !== 'day') return undefined;
  return existing.find(
    (a) =>
      a.id !== exceptId &&
      a.datePrecision === 'day' &&
      a.localDate === input.localDate &&
      a.homeTeamId === input.homeTeamId &&
      a.awayTeamId === input.awayTeamId,
  )?.id;
}

/** The same two teams, either way round, within a day either side. */
export function nearDuplicates(existing: readonly Attendance[], input: Fixture): Attendance[] {
  if ((input.datePrecision ?? 'day') !== 'day') return [];
  const from = addDays(input.localDate, -1);
  const to = addDays(input.localDate, 1);
  const teams = new Set([input.homeTeamId, input.awayTeamId]);
  return existing.filter(
    (a) =>
      a.datePrecision === 'day' &&
      a.localDate >= from &&
      a.localDate <= to &&
      teams.has(a.homeTeamId) &&
      teams.has(a.awayTeamId) &&
      a.homeTeamId !== a.awayTeamId,
  );
}
