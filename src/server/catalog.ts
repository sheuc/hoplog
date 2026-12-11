// The catalog service: date-history queries, teams and grounds created by a
// user, linking a provider team, and the user's own entities for search.

import 'server-only';
import { randomUUID } from 'node:crypto';
import tzLookup from '@photostructure/tz-lookup';
import { and, eq, gt, inArray, isNull, lte, or } from 'drizzle-orm';
import type { Queryable } from '@/db/client';
import { groundNames, grounds, teamHomeGrounds, teams } from '@/db/schema';
import type { CatalogJsonGround, CatalogJsonTeam } from '@/lib/catalog-json';
import { normalizeName } from '@/lib/normalize';
import { newGroundSchema, newTeamSchema, type NewGround, type NewTeam } from '@/lib/types';

/** Rows whose half-open [validFrom, validTo) range contains `date`. */
function validOn(
  validFrom: typeof teamHomeGrounds.validFrom | typeof groundNames.validFrom,
  validTo: typeof teamHomeGrounds.validTo | typeof groundNames.validTo,
  date: string,
) {
  return and(or(isNull(validFrom), lte(validFrom, date)), or(isNull(validTo), gt(validTo, date)));
}

/** The team's home ground on `date` (YYYY-MM-DD), or null if none is recorded. */
export async function homeGroundOn(db: Queryable, teamId: string, date: string): Promise<string | null> {
  const [row] = await db
    .select({ groundId: teamHomeGrounds.groundId })
    .from(teamHomeGrounds)
    .where(and(eq(teamHomeGrounds.teamId, teamId), validOn(teamHomeGrounds.validFrom, teamHomeGrounds.validTo, date)))
    .limit(1);
  return row?.groundId ?? null;
}

type NameRange = { name: string; validFrom: string | null; validTo: string | null };

/**
 * Picks the official name for `date` from a ground's official names.
 * If no range covers the date: before the first name → the first name;
 * after the last one ended → the last name.
 */
export function pickNameOn(names: NameRange[], date: string): string | null {
  const covering = names.find(
    (n) => (n.validFrom === null || n.validFrom <= date) && (n.validTo === null || date < n.validTo),
  );
  if (covering) return covering.name;
  const byStart = names.toSorted((a, b) => (a.validFrom ?? '').localeCompare(b.validFrom ?? ''));
  const next = byStart.find((n) => n.validFrom !== null && n.validFrom > date);
  return next?.name ?? byStart.at(-1)?.name ?? null;
}

/** The ground's official name on `date` (see pickNameOn for gaps). */
export async function groundNameOn(db: Queryable, groundId: string, date: string): Promise<string | null> {
  const names = await db
    .select({ name: groundNames.name, validFrom: groundNames.validFrom, validTo: groundNames.validTo })
    .from(groundNames)
    .where(and(eq(groundNames.groundId, groundId), eq(groundNames.isAlias, false)));
  return pickNameOn(names, date);
}

/** Catalog rows (no owner) plus the user's own. */
export function visibleTo(owner: typeof teams.createdByUserId | typeof grounds.createdByUserId, userId: string) {
  return or(isNull(owner), eq(owner, userId));
}

export async function teamVisible(db: Queryable, userId: string, teamId: string): Promise<boolean> {
  const [row] = await db
    .select({ id: teams.id })
    .from(teams)
    .where(and(eq(teams.id, teamId), visibleTo(teams.createdByUserId, userId)));
  return row !== undefined;
}

export async function createTeam(db: Queryable, userId: string, input: NewTeam): Promise<CatalogJsonTeam> {
  const team = newTeamSchema.parse(input);
  const [row] = await db
    .insert(teams)
    .values({ id: randomUUID(), ...team, createdByUserId: userId })
    .returning();
  return toCatalogTeam(row!, []);
}

/** Creates a ground with one official name. The time zone comes from the coordinates. */
export async function createGround(db: Queryable, userId: string, input: NewGround): Promise<CatalogJsonGround> {
  const ground = newGroundSchema.parse(input);
  const id = randomUUID();
  const timeZone = tzLookup(ground.latitude, ground.longitude);
  const insert = async (tx: Queryable) => {
    await tx.insert(grounds).values({
      id,
      latitude: ground.latitude,
      longitude: ground.longitude,
      city: ground.city ?? null,
      countryCode: ground.countryCode,
      timeZone,
      createdByUserId: userId,
    });
    await tx
      .insert(groundNames)
      .values({ id: randomUUID(), groundId: id, name: ground.name, normalizedName: normalizeName(ground.name) });
  };
  await db.transaction(insert);
  return {
    id,
    name: ground.name,
    city: ground.city ?? null,
    countryCode: ground.countryCode,
    latitude: ground.latitude,
    longitude: ground.longitude,
    timeZone,
    search: [normalizeName(ground.name)],
  };
}

export type LinkResult = { ok: CatalogJsonTeam } | { notFound: true } | { conflict: string };

/**
 * Records that football-data.org team `footballDataTeamId` is `teamId`.
 * Refused if the provider ID already belongs to another team, or the team
 * already has a different provider ID.
 */
export async function linkProviderTeam(
  db: Queryable,
  userId: string,
  footballDataTeamId: number,
  teamId: string,
): Promise<LinkResult> {
  const link = async (tx: Queryable): Promise<LinkResult> => {
    const [team] = await tx
      .select()
      .from(teams)
      .where(and(eq(teams.id, teamId), visibleTo(teams.createdByUserId, userId)))
      .for('update');
    if (!team) return { notFound: true };
    if (team.footballDataTeamId === footballDataTeamId) return { ok: toCatalogTeam(team, []) };
    if (team.footballDataTeamId !== null) {
      return { conflict: `${team.name} is already linked to provider team ${team.footballDataTeamId}` };
    }
    const [owner] = await tx
      .select({ name: teams.name })
      .from(teams)
      .where(eq(teams.footballDataTeamId, footballDataTeamId));
    if (owner) return { conflict: `Provider team ${footballDataTeamId} is already linked to ${owner.name}` };
    const [updated] = await tx.update(teams).set({ footballDataTeamId }).where(eq(teams.id, teamId)).returning();
    return { ok: toCatalogTeam(updated!, []) };
  };
  return db.transaction(link);
}

/** The teams and grounds the user created, in catalog.json's shape so search can merge them. */
export async function myEntities(
  db: Queryable,
  userId: string,
  today: string,
): Promise<{ teams: CatalogJsonTeam[]; grounds: CatalogJsonGround[] }> {
  const ownTeams = await db.select().from(teams).where(eq(teams.createdByUserId, userId)).orderBy(teams.name);
  const ownGrounds = await db.select().from(grounds).where(eq(grounds.createdByUserId, userId));
  const names = ownGrounds.length
    ? await db
        .select()
        .from(groundNames)
        .where(
          inArray(
            groundNames.groundId,
            ownGrounds.map((g) => g.id),
          ),
        )
    : [];
  return {
    teams: ownTeams.map((t) => toCatalogTeam(t, [])),
    grounds: ownGrounds.map((g) => {
      const own = names.filter((n) => n.groundId === g.id);
      return {
        id: g.id,
        name: pickNameOn(own.filter((n) => !n.isAlias), today) ?? '',
        city: g.city,
        countryCode: g.countryCode,
        latitude: g.latitude,
        longitude: g.longitude,
        timeZone: g.timeZone,
        search: [...new Set(own.map((n) => n.normalizedName))],
      };
    }),
  };
}

function toCatalogTeam(team: typeof teams.$inferSelect, aliases: string[]): CatalogJsonTeam {
  const search = [team.name, team.shortName, ...aliases].filter((n): n is string => !!n).map(normalizeName);
  return {
    id: team.id,
    name: team.name,
    shortName: team.shortName,
    countryCode: team.countryCode,
    search: [...new Set(search)],
    homeGroundId: null,
    footballDataTeamId: team.footballDataTeamId,
  };
}
