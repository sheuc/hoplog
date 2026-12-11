// The attendances service. Every function takes the signed-in user's ID and
// filters by it; nothing here trusts an ID sent by the browser.

import 'server-only';
import { randomUUID } from 'node:crypto';
import { and, desc, eq, gte, inArray, lt, lte, ne, or, sql } from 'drizzle-orm';
import type { Queryable } from '@/db/client';
import { attendances, competitions, grounds, teams } from '@/db/schema';
import { addDays } from '@/lib/timezone';
import {
  attendanceInputSchema,
  attendancePatchSchema,
  toIssues,
  type Attendance,
  type AttendanceInput,
  type Issue,
  type Score,
  type ValidAttendanceInput,
} from '@/lib/types';
import { groundNameOn, visibleTo } from './catalog';

type Row = typeof attendances.$inferSelect;

export type CreateResult =
  | { ok: Attendance }
  | { alreadyLogged: string }
  | { nearDuplicate: Attendance[] }
  | { invalid: Issue[] };

export type UpdateResult = { ok: Attendance } | { notFound: true } | { alreadyLogged: string } | { invalid: Issue[] };

export function toAttendance(row: Row): Attendance {
  const pair = (h: number | null, a: number | null): [number, number] | undefined =>
    h === null || a === null ? undefined : [h, a];
  const rt = pair(row.homeRt, row.awayRt);
  const score: Score | null = rt
    ? Object.fromEntries(
        Object.entries({ rt, et: pair(row.homeEt, row.awayEt), pen: pair(row.homePen, row.awayPen) }).filter(
          ([, v]) => v !== undefined,
        ),
      )
    : null;
  return {
    id: row.id,
    localDate: row.localDate,
    datePrecision: row.datePrecision,
    kickoffUtc: row.kickoffUtc?.toISOString() ?? null,
    homeTeamId: row.homeTeamId,
    awayTeamId: row.awayTeamId,
    groundId: row.groundId,
    homeTeamName: row.homeTeamName,
    awayTeamName: row.awayTeamName,
    groundName: row.groundName,
    groundSource: row.groundSource,
    competitionId: row.competitionId,
    stageLabel: row.stageLabel,
    status: row.status,
    score,
    source: row.source,
    sourceMatchId: row.sourceMatchId,
    hidden: row.hidden,
    notes: row.notes,
    rating: row.rating,
    checkedIn: row.checkedIn,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

/** Back from the stored shape to an input, so a PATCH can be merged and re-validated. */
function toInput(a: Attendance): ValidAttendanceInput {
  return {
    localDate: a.localDate,
    datePrecision: a.datePrecision,
    kickoffUtc: a.kickoffUtc,
    homeTeamId: a.homeTeamId,
    awayTeamId: a.awayTeamId,
    groundId: a.groundId,
    groundSource: a.groundSource,
    competitionId: a.competitionId,
    stageLabel: a.stageLabel,
    status: a.status,
    score: a.score,
    source: a.source,
    sourceMatchId: a.sourceMatchId,
    notes: a.notes,
    rating: a.rating,
    checkedIn: a.checkedIn,
  };
}

export function scoreColumns(score: Score | null | undefined) {
  return {
    homeRt: score?.rt?.[0] ?? null,
    awayRt: score?.rt?.[1] ?? null,
    homeEt: score?.et?.[0] ?? null,
    awayEt: score?.et?.[1] ?? null,
    homePen: score?.pen?.[0] ?? null,
    awayPen: score?.pen?.[1] ?? null,
  };
}

function inputColumns(input: ValidAttendanceInput) {
  return {
    localDate: input.localDate,
    datePrecision: input.datePrecision,
    kickoffUtc: input.kickoffUtc ? new Date(input.kickoffUtc) : null,
    homeTeamId: input.homeTeamId,
    awayTeamId: input.awayTeamId,
    groundId: input.groundId,
    groundSource: input.groundSource,
    competitionId: input.competitionId ?? null,
    stageLabel: input.stageLabel ?? null,
    status: input.status,
    ...scoreColumns(input.score),
    source: input.source,
    sourceMatchId: input.sourceMatchId ?? null,
    notes: input.notes?.trim() || null,
    rating: input.rating ?? null,
    checkedIn: input.checkedIn ?? false,
  };
}

type CopiedNames = { homeTeamName: string; awayTeamName: string; groundName: string };

/**
 * Checks that the teams, ground and competition exist and are the catalog's
 * or the user's own, and returns the names to copy onto the attendance: the
 * teams' names and the ground's official name on the match date.
 */
async function resolveNames(
  db: Queryable,
  userId: string,
  input: ValidAttendanceInput,
): Promise<{ names: CopiedNames } | { invalid: Issue[] }> {
  const issues: Issue[] = [];
  const found = await db
    .select({ id: teams.id, name: teams.name })
    .from(teams)
    .where(and(inArray(teams.id, [input.homeTeamId, input.awayTeamId]), visibleTo(teams.createdByUserId, userId)));
  const nameOf = (id: string) => found.find((t) => t.id === id)?.name;
  const homeTeamName = nameOf(input.homeTeamId);
  const awayTeamName = nameOf(input.awayTeamId);
  if (!homeTeamName) issues.push({ path: ['homeTeamId'], message: 'Unknown team' });
  if (!awayTeamName) issues.push({ path: ['awayTeamId'], message: 'Unknown team' });

  const [ground] = await db
    .select({ id: grounds.id })
    .from(grounds)
    .where(and(eq(grounds.id, input.groundId), visibleTo(grounds.createdByUserId, userId)));
  const groundName = ground ? await groundNameOn(db, ground.id, input.localDate) : null;
  if (!groundName) issues.push({ path: ['groundId'], message: 'Unknown ground' });

  if (input.competitionId) {
    const [competition] = await db
      .select({ id: competitions.id })
      .from(competitions)
      .where(eq(competitions.id, input.competitionId));
    if (!competition) issues.push({ path: ['competitionId'], message: 'Unknown competition' });
  }
  if (issues.length > 0 || !homeTeamName || !awayTeamName || !groundName) return { invalid: issues };
  return { names: { homeTeamName, awayTeamName, groundName } };
}

/** The user's day-precision attendance of exactly this fixture on this date, if any. */
async function sameFixture(db: Queryable, userId: string, input: ValidAttendanceInput, exceptId?: string) {
  if (input.datePrecision !== 'day') return undefined;
  const [row] = await db
    .select({ id: attendances.id })
    .from(attendances)
    .where(
      and(
        eq(attendances.userId, userId),
        eq(attendances.datePrecision, 'day'),
        eq(attendances.localDate, input.localDate),
        eq(attendances.homeTeamId, input.homeTeamId),
        eq(attendances.awayTeamId, input.awayTeamId),
        exceptId ? ne(attendances.id, exceptId) : undefined,
      ),
    );
  return row?.id;
}

/** The same two teams (either way round) within a day either side. */
async function nearDuplicates(db: Queryable, userId: string, input: ValidAttendanceInput): Promise<Attendance[]> {
  if (input.datePrecision !== 'day') return [];
  const { homeTeamId: h, awayTeamId: a } = input;
  const rows = await db
    .select()
    .from(attendances)
    .where(
      and(
        eq(attendances.userId, userId),
        eq(attendances.datePrecision, 'day'),
        gte(attendances.localDate, addDays(input.localDate, -1)),
        lte(attendances.localDate, addDays(input.localDate, 1)),
        or(
          and(eq(attendances.homeTeamId, h), eq(attendances.awayTeamId, a)),
          and(eq(attendances.homeTeamId, a), eq(attendances.awayTeamId, h)),
        ),
      ),
    );
  return rows.map(toAttendance);
}

const UNIQUE_VIOLATION = '23505';

function isUniqueViolation(error: unknown): boolean {
  let current: unknown = error;
  while (current && typeof current === 'object') {
    if ((current as { code?: unknown }).code === UNIQUE_VIOLATION) return true;
    current = (current as { cause?: unknown }).cause;
  }
  return false;
}

/**
 * Creates an attendance, in one transaction with the duplicate checks.
 * `today` is the server's UTC date, for the "not in the future" rule.
 */
export async function createAttendance(
  db: Queryable,
  userId: string,
  raw: unknown,
  today: string,
): Promise<CreateResult> {
  const parsed = attendanceInputSchema(today).safeParse(raw);
  if (!parsed.success) return { invalid: toIssues(parsed.error) };
  const input = parsed.data;
  try {
    return await db.transaction(async (tx): Promise<CreateResult> => {
      const resolved = await resolveNames(tx, userId, input);
      if ('invalid' in resolved) return resolved;
      const existing = await sameFixture(tx, userId, input);
      if (existing) return { alreadyLogged: existing };
      if (!input.confirmNearDuplicate) {
        const near = await nearDuplicates(tx, userId, input);
        if (near.length > 0) return { nearDuplicate: near };
      }
      const [row] = await tx
        .insert(attendances)
        .values({ id: randomUUID(), userId, ...inputColumns(input), ...resolved.names })
        .returning();
      return { ok: toAttendance(row!) };
    });
  } catch (error) {
    // Two requests for the same match at once: the unique index catches the second.
    if (!isUniqueViolation(error)) throw error;
    const existing = await sameFixture(db, userId, input);
    if (existing) return { alreadyLogged: existing };
    throw error;
  }
}

export async function getAttendance(db: Queryable, userId: string, id: string): Promise<Attendance | null> {
  const [row] = await db
    .select()
    .from(attendances)
    .where(and(eq(attendances.id, id), eq(attendances.userId, userId)));
  return row ? toAttendance(row) : null;
}

export type ListFilter = { year?: number; competitionId?: string };

/** Newest first. */
export async function listAttendances(db: Queryable, userId: string, filter: ListFilter = {}): Promise<Attendance[]> {
  const rows = await db
    .select()
    .from(attendances)
    .where(
      and(
        eq(attendances.userId, userId),
        filter.year !== undefined ? gte(attendances.localDate, `${filter.year}-01-01`) : undefined,
        filter.year !== undefined ? lt(attendances.localDate, `${filter.year + 1}-01-01`) : undefined,
        filter.competitionId ? eq(attendances.competitionId, filter.competitionId) : undefined,
      ),
    )
    .orderBy(desc(attendances.localDate), desc(attendances.createdAt));
  return rows.map(toAttendance);
}

/** Years and competitions the user has logged, for the list filters. */
export async function listFacets(db: Queryable, userId: string) {
  const years = await db
    .selectDistinct({ year: sql<number>`extract(year from ${attendances.localDate})::int` })
    .from(attendances)
    .where(eq(attendances.userId, userId));
  const comps = await db
    .selectDistinct({ id: competitions.id, name: competitions.name })
    .from(attendances)
    .innerJoin(competitions, eq(attendances.competitionId, competitions.id))
    .where(eq(attendances.userId, userId));
  return {
    years: years.map((y) => y.year).sort((a, b) => b - a),
    competitions: comps.sort((a, b) => a.name.localeCompare(b.name)),
  };
}

/**
 * Changes part of an attendance. The result is validated as a whole. Copied
 * names are refreshed only for what changed: a new team copies that team's
 * name; a new ground or date copies the ground's name on the (new) date.
 */
export async function updateAttendance(
  db: Queryable,
  userId: string,
  id: string,
  rawPatch: unknown,
  today: string,
): Promise<UpdateResult> {
  const patch = attendancePatchSchema.safeParse(rawPatch);
  if (!patch.success) return { invalid: toIssues(patch.error) };
  try {
    return await db.transaction(async (tx): Promise<UpdateResult> => {
      const [row] = await tx
        .select()
        .from(attendances)
        .where(and(eq(attendances.id, id), eq(attendances.userId, userId)))
        .for('update');
      if (!row) return { notFound: true };
      const merged: AttendanceInput = { ...toInput(toAttendance(row)), ...patch.data };
      const parsed = attendanceInputSchema(today).safeParse(merged);
      if (!parsed.success) return { invalid: toIssues(parsed.error) };
      const input = parsed.data;
      const resolved = await resolveNames(tx, userId, input);
      if ('invalid' in resolved) return resolved;
      const existing = await sameFixture(tx, userId, input, id);
      if (existing) return { alreadyLogged: existing };
      const names = {
        homeTeamName: input.homeTeamId === row.homeTeamId ? row.homeTeamName : resolved.names.homeTeamName,
        awayTeamName: input.awayTeamId === row.awayTeamId ? row.awayTeamName : resolved.names.awayTeamName,
        groundName:
          input.groundId === row.groundId && input.localDate === row.localDate
            ? row.groundName
            : resolved.names.groundName,
      };
      const [updated] = await tx
        .update(attendances)
        .set({ ...inputColumns(input), ...names })
        .where(eq(attendances.id, id))
        .returning();
      return { ok: toAttendance(updated!) };
    });
  } catch (error) {
    if (!isUniqueViolation(error)) throw error;
    // Another request logged the same match meanwhile.
    const again = await getAttendance(db, userId, id);
    const input = again ? attendanceInputSchema(today).safeParse({ ...toInput(again), ...patch.data }) : null;
    const existing = input?.success ? await sameFixture(db, userId, input.data, id) : undefined;
    if (existing) return { alreadyLogged: existing };
    throw error;
  }
}

/** Copies the current catalog names: team names, and the ground's name on the match date. */
export async function updateNamesFromCatalog(db: Queryable, userId: string, id: string): Promise<Attendance | null> {
  const [row] = await db
    .select()
    .from(attendances)
    .where(and(eq(attendances.id, id), eq(attendances.userId, userId)));
  if (!row) return null;
  const found = await db
    .select({ id: teams.id, name: teams.name })
    .from(teams)
    .where(inArray(teams.id, [row.homeTeamId, row.awayTeamId]));
  const nameOf = (teamId: string, fallback: string) => found.find((t) => t.id === teamId)?.name ?? fallback;
  const groundName = (await groundNameOn(db, row.groundId, row.localDate)) ?? row.groundName;
  const [updated] = await db
    .update(attendances)
    .set({
      homeTeamName: nameOf(row.homeTeamId, row.homeTeamName),
      awayTeamName: nameOf(row.awayTeamId, row.awayTeamName),
      groundName,
    })
    .where(eq(attendances.id, id))
    .returning();
  return toAttendance(updated!);
}

export async function setHidden(db: Queryable, userId: string, id: string, hidden: boolean): Promise<boolean> {
  const rows = await db
    .update(attendances)
    .set({ hidden })
    .where(and(eq(attendances.id, id), eq(attendances.userId, userId)))
    .returning({ id: attendances.id });
  return rows.length > 0;
}

export async function deleteAttendance(db: Queryable, userId: string, id: string): Promise<boolean> {
  const rows = await db
    .delete(attendances)
    .where(and(eq(attendances.id, id), eq(attendances.userId, userId)))
    .returning({ id: attendances.id });
  return rows.length > 0;
}
