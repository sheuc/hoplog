// The user's home club and home city: set by hand in settings, never worked
// out from the log. Shown on the overview page only.

import 'server-only';
import { and, eq, inArray } from 'drizzle-orm';
import type { Queryable } from '@/db/client';
import { grounds, teamHomeGrounds, teams, user } from '@/db/schema';
import type { LatLng } from '@/lib/geo';
import type { InsightRow } from '@/lib/insights';
import { visibleTo } from './catalog';

export const HOME_CITY_MAX = 60;

export type HomeClub = {
  team: { id: string; name: string; countryCode: string } | null;
  city: string | null;
};

export async function loadHomeClub(db: Queryable, userId: string): Promise<HomeClub> {
  const [row] = await db
    .select({ city: user.homeCity, teamId: teams.id, teamName: teams.name, countryCode: teams.countryCode })
    .from(user)
    .leftJoin(teams, eq(teams.id, user.homeTeamId))
    .where(eq(user.id, userId));
  if (!row) return { team: null, city: null };
  return {
    team: row.teamId && row.teamName && row.countryCode ? { id: row.teamId, name: row.teamName, countryCode: row.countryCode } : null,
    city: row.city,
  };
}

/** A city as typed, tidied: spaces collapsed, blank means none. Null if it can't be used. */
export function normalizeHomeCity(city: string): { city: string | null } | null {
  const tidied = city.replace(/\s+/g, ' ').trim();
  if (tidied === '') return { city: null };
  if (tidied.length > HOME_CITY_MAX || /[\u0000-\u001f\u007f]/.test(tidied)) return null;
  return { city: tidied };
}

export type SetHomeClubResult = 'ok' | 'unknown-team' | 'bad-city';

/** Sets both at once; a null team or blank city clears that one. */
export async function setHomeClub(
  db: Queryable,
  userId: string,
  teamId: string | null,
  city: string,
): Promise<SetHomeClubResult> {
  const normalized = normalizeHomeCity(city);
  if (!normalized) return 'bad-city';
  if (teamId !== null) {
    const [team] = await db
      .select({ id: teams.id })
      .from(teams)
      .where(and(eq(teams.id, teamId), visibleTo(teams.createdByUserId, userId)));
    if (!team) return 'unknown-team';
  }
  await db.update(user).set({ homeTeamId: teamId, homeCity: normalized.city }).where(eq(user.id, userId));
  return 'ok';
}

/**
 * For the visitor map: each away team's home ground on the date it visited
 * the home club, as a lookup over every home-ground spell of those teams.
 */
export async function loadAwayGrounds(
  db: Queryable,
  rows: readonly InsightRow[],
  homeTeamId: string,
): Promise<(teamId: string, date: string) => LatLng | null> {
  const awayTeamIds = [...new Set(rows.filter((r) => r.homeTeamId === homeTeamId).map((r) => r.awayTeamId))];
  const spells = awayTeamIds.length
    ? await db
        .select({
          teamId: teamHomeGrounds.teamId,
          validFrom: teamHomeGrounds.validFrom,
          validTo: teamHomeGrounds.validTo,
          latitude: grounds.latitude,
          longitude: grounds.longitude,
        })
        .from(teamHomeGrounds)
        .innerJoin(grounds, eq(teamHomeGrounds.groundId, grounds.id))
        .where(inArray(teamHomeGrounds.teamId, awayTeamIds))
    : [];
  const byTeam = Map.groupBy(spells, (s) => s.teamId);
  // validTo is exclusive, as in homeGroundOn.
  return (teamId, date) => {
    const spell = byTeam
      .get(teamId)
      ?.find((s) => (s.validFrom === null || s.validFrom <= date) && (s.validTo === null || s.validTo > date));
    return spell ? { latitude: spell.latitude, longitude: spell.longitude } : null;
  };
}
