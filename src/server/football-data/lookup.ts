// Lookup at logging time, and refreshing pending matches. See "Lookup steps"
// and "Refreshing pending matches" in the design. Nothing from a lookup is
// stored until the user logs a candidate.

import 'server-only';
import { and, eq, inArray, isNotNull, lt } from 'drizzle-orm';
import { PENDING_REFRESH_AFTER_HOURS } from '@/config/app';
import type { Queryable } from '@/db/client';
import { attendances, competitions, teams } from '@/db/schema';
import { mapScore, mapStatus, toCandidateBase, type CandidateBase, type ProviderMatch } from '@/lib/football-data';
import { dateWindow } from '@/lib/timezone';
import type { Attendance, AttendanceStatus, Candidate, LookupFailure, LookupResult, Score } from '@/lib/types';
import { toAttendance } from '../attendances';
import { groundNameOn, homeGroundOn, visibleTo } from '../catalog';
import { failure, type FootballDataClient } from './client';

/** The competitions with automatic lookup: code → { id, timeZone }. */
async function lookupCompetitions(db: Queryable) {
  const rows = await db
    .select({ id: competitions.id, code: competitions.footballDataCode, timeZone: competitions.timeZone })
    .from(competitions)
    .where(isNotNull(competitions.footballDataCode));
  return new Map(rows.map((r) => [r.code!, { id: r.id, timeZone: r.timeZone }]));
}

/** Matches on local date `date` in the covered leagues, ready to log. */
export async function lookupDate(
  db: Queryable,
  client: FootballDataClient,
  userId: string,
  date: string,
): Promise<LookupResult> {
  const covered = await lookupCompetitions(db);
  if (covered.size === 0) return { candidates: [] };
  const { dateFrom, dateTo } = dateWindow(date);
  const fetched = await client.fetchMatches(dateFrom, dateTo, [...covered.keys()]);
  if ('failure' in fetched) return fetched;

  // 1–2: map status and score, keep matches whose local date is `date`.
  const bases: (CandidateBase & { competitionId: string })[] = [];
  for (const match of fetched.ok) {
    const competition = covered.get(match.competition.code);
    if (!competition) continue; // a league we didn't ask for
    const base = toCandidateBase(match, competition.timeZone);
    if (!base) return failure('bad_shape');
    if (base.localDate === date) bases.push({ ...base, competitionId: competition.id });
  }

  // 3: provider team → our team (catalog, or the user's own if they linked it).
  const providerIds = [...new Set(bases.flatMap((b) => [b.home.footballDataTeamId, b.away.footballDataTeamId]))];
  const linked = providerIds.length
    ? await db
        .select({ id: teams.id, footballDataTeamId: teams.footballDataTeamId })
        .from(teams)
        .where(and(inArray(teams.footballDataTeamId, providerIds), visibleTo(teams.createdByUserId, userId)))
    : [];
  const teamFor = new Map(linked.map((t) => [t.footballDataTeamId!, t.id]));

  // 4: suggest the home team's ground on the date.
  const candidates: Candidate[] = [];
  for (const base of bases) {
    const homeTeamId = teamFor.get(base.home.footballDataTeamId) ?? null;
    const awayTeamId = teamFor.get(base.away.footballDataTeamId) ?? null;
    const groundId = homeTeamId ? await homeGroundOn(db, homeTeamId, date) : null;
    const groundName = groundId ? await groundNameOn(db, groundId, date) : null;
    candidates.push({
      providerMatchId: base.providerMatchId,
      kickoffUtc: base.kickoffUtc,
      localDate: base.localDate,
      competitionId: base.competitionId,
      status: base.status,
      score: base.score,
      home: { teamId: homeTeamId, ...base.home },
      away: { teamId: awayTeamId, ...base.away },
      suggestedGround:
        groundId && groundName ? { groundId, groundName, groundSource: 'home_ground_history' } : null,
    });
  }

  // 5: grouped by competition, then by kickoff.
  candidates.sort(
    (a, b) => a.competitionId.localeCompare(b.competitionId) || a.kickoffUtc.localeCompare(b.kickoffUtc),
  );
  return { candidates };
}

type Outcome = { status: AttendanceStatus; score: Score | null };

/** The provider's current status and score, or null for an unknown status. */
function outcomeOf(match: ProviderMatch): Outcome | null {
  const status = mapStatus(match.status);
  if (!status) return null;
  return { status, score: status === 'played' ? mapScore(match.score) : null };
}

function outcomeColumns({ status, score }: Outcome) {
  return {
    status,
    homeRt: score?.rt?.[0] ?? null,
    awayRt: score?.rt?.[1] ?? null,
    homeEt: score?.et?.[0] ?? null,
    awayEt: score?.et?.[1] ?? null,
    homePen: score?.pen?.[0] ?? null,
    awayPen: score?.pen?.[1] ?? null,
  };
}

export type RefreshPendingResult = { updated: number; stillPending: number } | { failure: LookupFailure };

/**
 * Updates the user's looked-up matches that are still pending more than 3
 * hours after kickoff. Changes only status and score, and only on rows that
 * are still pending when written.
 */
export async function refreshPending(
  db: Queryable,
  client: FootballDataClient,
  userId: string,
  now: Date = new Date(),
): Promise<RefreshPendingResult> {
  const cutoff = new Date(now.getTime() - PENDING_REFRESH_AFTER_HOURS * 3_600_000);
  const due = await db
    .select({ id: attendances.id, sourceMatchId: attendances.sourceMatchId })
    .from(attendances)
    .where(
      and(
        eq(attendances.userId, userId),
        eq(attendances.status, 'pending'),
        eq(attendances.source, 'lookup'),
        isNotNull(attendances.sourceMatchId),
        lt(attendances.kickoffUtc, cutoff),
      ),
    );
  if (due.length === 0) return { updated: 0, stillPending: 0 };

  const fetched = await client.fetchByIds([...new Set(due.map((d) => d.sourceMatchId!))]);
  if ('failure' in fetched) return fetched;
  const byId = new Map(fetched.ok.map((m) => [m.id, m]));

  let updated = 0;
  for (const row of due) {
    const match = byId.get(row.sourceMatchId!);
    const outcome = match ? outcomeOf(match) : null;
    if (!outcome || outcome.status === 'pending') continue;
    const written = await db
      .update(attendances)
      .set(outcomeColumns(outcome))
      .where(and(eq(attendances.id, row.id), eq(attendances.status, 'pending')))
      .returning({ id: attendances.id });
    updated += written.length;
  }
  return { updated, stillPending: due.length - updated };
}

export type RefreshOneResult = { ok: Attendance } | { notFound: true } | { notFromLookup: true } | { failure: LookupFailure };

/**
 * "Refresh from source" on the edit page: copies the provider's status and
 * score onto one match, whatever its status, except that a played match is
 * never turned into an awarded one.
 */
export async function refreshOne(
  db: Queryable,
  client: FootballDataClient,
  userId: string,
  id: string,
): Promise<RefreshOneResult> {
  const [row] = await db
    .select()
    .from(attendances)
    .where(and(eq(attendances.id, id), eq(attendances.userId, userId)));
  if (!row) return { notFound: true };
  if (row.source !== 'lookup' || row.sourceMatchId === null) return { notFromLookup: true };
  const fetched = await client.fetchOne(row.sourceMatchId);
  if ('failure' in fetched) return fetched;
  const outcome = outcomeOf(fetched.ok);
  if (!outcome) return failure('bad_shape');
  if (row.status === 'played' && outcome.status === 'awarded') return { ok: toAttendance(row) };
  const [updated] = await db
    .update(attendances)
    .set(outcomeColumns(outcome))
    .where(eq(attendances.id, id))
    .returning();
  return { ok: toAttendance(updated!) };
}
