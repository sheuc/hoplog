// The user's home club and home city: set by hand in settings, never worked
// out from the log. Shown on the overview page only.

import 'server-only';
import { and, eq } from 'drizzle-orm';
import type { Queryable } from '@/db/client';
import { teams, user } from '@/db/schema';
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
