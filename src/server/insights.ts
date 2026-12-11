// Loads what the stats page and the public profile summarize: the user's rows
// with ground and competition details, the league checklists, and the
// (private) home location.

import 'server-only';
import { and, eq, gt, inArray, isNull, lte, or } from 'drizzle-orm';
import type { Queryable } from '@/db/client';
import { attendances, competitions, competitionTeams, groundNames, grounds, teamHomeGrounds, teams, user } from '@/db/schema';
import { buildChecklistDefs, type ChecklistDef } from '@/lib/checklists';
import type { LatLng } from '@/lib/geo';
import type { ProfileRow } from '@/lib/profile';
import { toAttendance } from './attendances';
import { pickNameOn } from './catalog';

/** Every attendance of the user, with what the summaries need. Hidden ones included. */
export async function loadProfileRows(db: Queryable, userId: string): Promise<ProfileRow[]> {
  const rows = await db
    .select({
      attendance: attendances,
      competitionName: competitions.name,
      ground: { city: grounds.city, countryCode: grounds.countryCode, latitude: grounds.latitude, longitude: grounds.longitude },
    })
    .from(attendances)
    .innerJoin(grounds, eq(attendances.groundId, grounds.id))
    .leftJoin(competitions, eq(attendances.competitionId, competitions.id))
    .where(eq(attendances.userId, userId));
  return rows.map((r) => ({ ...toAttendance(r.attendance), competitionName: r.competitionName, ground: r.ground }));
}

/**
 * Each league's clubs with their home ground on `today` and the ground's
 * name on that day, grouped into checklists. Ordered by tier, then league ID.
 */
export async function loadChecklistDefs(db: Queryable, today: string): Promise<ChecklistDef[]> {
  const members = await db
    .select({
      competitionId: competitionTeams.competitionId,
      competitionName: competitions.name,
      countryCode: competitions.countryCode,
      tier: competitions.tier,
      season: competitionTeams.season,
      teamName: teams.name,
      groundId: teamHomeGrounds.groundId,
    })
    .from(competitionTeams)
    .innerJoin(competitions, eq(competitionTeams.competitionId, competitions.id))
    .innerJoin(teams, eq(competitionTeams.teamId, teams.id))
    .leftJoin(
      teamHomeGrounds,
      and(
        eq(teamHomeGrounds.teamId, teams.id),
        or(isNull(teamHomeGrounds.validFrom), lte(teamHomeGrounds.validFrom, today)),
        or(isNull(teamHomeGrounds.validTo), gt(teamHomeGrounds.validTo, today)),
      ),
    );

  const groundIds = [...new Set(members.map((m) => m.groundId).filter((id): id is string => id !== null))];
  const names = groundIds.length
    ? await db
        .select({ groundId: groundNames.groundId, name: groundNames.name, validFrom: groundNames.validFrom, validTo: groundNames.validTo })
        .from(groundNames)
        .where(and(inArray(groundNames.groundId, groundIds), eq(groundNames.isAlias, false)))
    : [];
  const byGround = Map.groupBy(names, (n) => n.groundId);
  const nameOf = (id: string | null) => (id ? pickNameOn(byGround.get(id) ?? [], today) : null);

  return buildChecklistDefs(
    members
      .map((m) => ({ ...m, groundName: nameOf(m.groundId) }))
      .sort((a, b) => (a.tier ?? 99) - (b.tier ?? 99) || a.competitionId.localeCompare(b.competitionId)),
  );
}

export async function loadHome(db: Queryable, userId: string): Promise<LatLng | null> {
  const [row] = await db
    .select({ latitude: user.homeLatitude, longitude: user.homeLongitude })
    .from(user)
    .where(eq(user.id, userId));
  if (row?.latitude == null || row.longitude == null) return null;
  return { latitude: row.latitude, longitude: row.longitude };
}
