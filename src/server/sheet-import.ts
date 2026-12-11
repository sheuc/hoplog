// Saving matches read from a pasted spreadsheet. The browser has already
// matched team names to team IDs; here each row gets the home team's ground on
// the date and goes through createAttendance, so the usual checks (teams
// visible to the user, no duplicates) apply. One row's problem never stops
// the others. Undo deletes exactly the matches this import made.

import 'server-only';
import { and, eq, inArray } from 'drizzle-orm';
import { z } from 'zod';
import type { Queryable } from '@/db/client';
import { attendances, competitions } from '@/db/schema';
import { SHEET_ROWS_MAX } from '@/lib/sheet-import';
import { isIsoDate } from '@/lib/timezone';
import { createAttendance } from './attendances';
import { homeGroundOn } from './catalog';

const goals = z.number().int().min(0).max(99);
export const importRowSchema = z.object({
  line: z.number().int().positive(),
  localDate: z.string().refine(isIsoDate),
  homeTeamId: z.string().min(1).max(100),
  awayTeamId: z.string().min(1).max(100),
  score: z.tuple([goals, goals]).nullable(),
  competition: z.string().trim().max(100).nullable(),
});
export const importRowsSchema = z.array(importRowSchema).min(1).max(SHEET_ROWS_MAX);
export type ImportRow = z.infer<typeof importRowSchema>;

export type RowOutcome =
  | { line: number; outcome: 'created'; id: string }
  | { line: number; outcome: 'already-logged' | 'possible-duplicate' | 'no-ground' | 'invalid'; reason: string };

/** Competition by ID, football-data code or name, case ignored. */
async function competitionResolver(db: Queryable) {
  const rows = await db.select({ id: competitions.id, name: competitions.name, code: competitions.footballDataCode }).from(competitions);
  const byKey = new Map<string, string>();
  for (const c of rows) {
    for (const key of [c.id, c.name, c.code]) if (key) byKey.set(key.toLowerCase(), c.id);
  }
  return (text: string | null) => (text ? (byKey.get(text.toLowerCase()) ?? null) : null);
}

export async function importRows(db: Queryable, userId: string, rows: readonly ImportRow[], today: string): Promise<RowOutcome[]> {
  const competitionOf = await competitionResolver(db);
  const outcomes: RowOutcome[] = [];
  for (const row of rows) {
    const groundId = await homeGroundOn(db, row.homeTeamId, row.localDate);
    if (!groundId) {
      outcomes.push({ line: row.line, outcome: 'no-ground', reason: 'No home ground is known for the home team on that date. Add it by hand.' });
      continue;
    }
    const result = await createAttendance(
      db,
      userId,
      {
        localDate: row.localDate,
        datePrecision: 'day',
        homeTeamId: row.homeTeamId,
        awayTeamId: row.awayTeamId,
        groundId,
        groundSource: 'home_ground_history',
        competitionId: competitionOf(row.competition),
        status: 'played',
        score: row.score ? { rt: row.score } : null,
        source: 'manual',
      },
      today,
    );
    if ('ok' in result) outcomes.push({ line: row.line, outcome: 'created', id: result.ok.id });
    else if ('alreadyLogged' in result) outcomes.push({ line: row.line, outcome: 'already-logged', reason: 'Already in your log.' });
    else if ('nearDuplicate' in result) {
      outcomes.push({ line: row.line, outcome: 'possible-duplicate', reason: 'The same teams are in your log a day either side. Log it by hand if it’s a different match.' });
    } else outcomes.push({ line: row.line, outcome: 'invalid', reason: result.invalid.map((i) => i.message).join('; ') });
  }
  return outcomes;
}

/** Deletes the user's matches with these IDs (an import being undone). Returns how many went. */
export async function deleteImported(db: Queryable, userId: string, ids: readonly string[]): Promise<number> {
  if (ids.length === 0) return 0;
  const rows = await db
    .delete(attendances)
    .where(and(eq(attendances.userId, userId), inArray(attendances.id, [...ids])))
    .returning({ id: attendances.id });
  return rows.length;
}
