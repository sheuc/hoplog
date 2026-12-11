// The home club's next fixtures, for the overview. From football-data.org
// (the same free plan as the lookup), so only clubs in the competitions it
// covers have them. Cached for a few hours per club, which keeps well inside
// the plan's 10 requests a minute; a failure is cached for minutes only.

import 'server-only';
import { and, eq, inArray, isNotNull, isNull } from 'drizzle-orm';
import { cacheLife, cacheTag } from 'next/cache';
import type { Queryable } from '@/db/client';
import { competitions, teams } from '@/db/schema';
import { mapStatus } from '@/lib/football-data';
import { addDays, localDateOf } from '@/lib/timezone';
import { createFootballDataClient } from './football-data/client';

export const FIXTURE_DAYS = 60;
export const FIXTURES_SHOWN = 5;

export type Fixture = {
  id: number;
  kickoffUtc: string;
  /** In the competition's time zone (UTC if it isn't one we know), such as "Sat 14 Feb, 15:00". */
  kickoff: string;
  localDate: string;
  competition: string;
  homeName: string;
  awayName: string;
  /** The home club is the home team. */
  atHome: boolean;
};

export type FixturesResult = { fixtures: Fixture[] } | { unavailable: true } | { failed: true };

async function teamMatches(providerTeamId: number, today: string) {
  'use cache';
  cacheTag(`fixtures:${providerTeamId}`);
  const result = await createFootballDataClient().fetchTeamMatches(providerTeamId, today, addDays(today, FIXTURE_DAYS));
  if ('failure' in result) cacheLife('minutes');
  else cacheLife('hours');
  return result;
}

function kickoffLabel(utc: string, timeZone: string): string {
  return new Intl.DateTimeFormat('en-GB', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
    timeZone,
  }).format(new Date(utc));
}

/** The next fixtures of the user's home club, soonest first. */
export async function nextFixtures(db: Queryable, teamId: string, now: Date = new Date()): Promise<FixturesResult> {
  const [team] = await db.select({ providerId: teams.footballDataTeamId }).from(teams).where(eq(teams.id, teamId));
  if (!team?.providerId) return { unavailable: true };

  const today = now.toISOString().slice(0, 10);
  const result = await teamMatches(team.providerId, today);
  if ('failure' in result) return { failed: true };

  const upcoming = result.ok
    .filter((m) => mapStatus(m.status) === 'pending' && Date.parse(m.utcDate) >= now.getTime() - 2 * 3_600_000)
    .sort((a, b) => a.utcDate.localeCompare(b.utcDate))
    .slice(0, FIXTURES_SHOWN);
  if (upcoming.length === 0) return { fixtures: [] };

  const known = await db
    .select({ code: competitions.footballDataCode, name: competitions.name, timeZone: competitions.timeZone })
    .from(competitions)
    .where(isNotNull(competitions.footballDataCode));
  const competitionOf = new Map(known.map((c) => [c.code!, c]));
  const providerIds = [...new Set(upcoming.flatMap((m) => [m.homeTeam.id, m.awayTeam.id]).filter((id): id is number => id !== null))];
  const ourTeams = await db
    .select({ providerId: teams.footballDataTeamId, name: teams.name })
    .from(teams)
    .where(and(inArray(teams.footballDataTeamId, providerIds), isNull(teams.createdByUserId)));
  const nameOf = new Map(ourTeams.map((t) => [t.providerId!, t.name]));
  const teamName = (t: { id: number | null; name: string | null }) => (t.id !== null ? nameOf.get(t.id) : undefined) ?? t.name ?? 'To be decided';

  return {
    fixtures: upcoming.map((m) => {
      const competition = competitionOf.get(m.competition.code);
      const timeZone = competition?.timeZone ?? 'UTC';
      return {
        id: m.id,
        kickoffUtc: m.utcDate,
        kickoff: kickoffLabel(m.utcDate, timeZone),
        localDate: localDateOf(m.utcDate, timeZone),
        competition: competition?.name ?? m.competition.code,
        homeName: teamName(m.homeTeam),
        awayName: teamName(m.awayTeam),
        atHome: m.homeTeam.id === team.providerId,
      };
    }),
  };
}
