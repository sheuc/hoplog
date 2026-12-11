// Export and import: a user's whole log as one JSON file, and back. See
// "Export and import" in docs/designs/match-attendance-tracker.md.

import 'server-only';
import { and, asc, eq, inArray, isNull } from 'drizzle-orm';
import type { Database, Queryable } from '@/db/client';
import { attendances, collectionGrounds, collections, competitions, groundNames, grounds, teams, user, wishlistGrounds } from '@/db/schema';
import {
  EXPORT_FORMAT,
  EXPORT_VERSION,
  exportFileSchema,
  type ExportAttendance,
  type ExportFile,
  type ExportGround,
  type ExportTeam,
  type GroundRef,
  type ImportResult,
  type TeamRef,
} from '@/lib/export-format';
import { ZodError } from 'zod';
import { COLLECTIONS_MAX } from '@/lib/collections';
import { metresBetween } from '@/lib/geo';
import { normalizeName } from '@/lib/normalize';
import { todayUtc } from '@/lib/timezone';
import { attendanceInputSchema, toIssues, type Issue } from '@/lib/types';
import { scoreColumns, toAttendance } from './attendances';
import { createGround, createTeam, pickNameOn } from './catalog';
import { collectionsForExport } from './collections';
import { wishlistGroundIds } from './wishlist';

type GroundRow = typeof grounds.$inferSelect;

/** Each ground's official name today (an export is a snapshot). */
async function currentNames(db: Queryable, groundIds: string[], today: string): Promise<Map<string, string>> {
  if (groundIds.length === 0) return new Map();
  const rows = await db
    .select()
    .from(groundNames)
    .where(and(inArray(groundNames.groundId, groundIds), eq(groundNames.isAlias, false)));
  return new Map(groundIds.map((id) => [id, pickNameOn(rows.filter((r) => r.groundId === id), today) ?? '']));
}

/** The user's log as an export file, and records that an export was made. */
export async function buildExport(db: Database, userId: string, now: Date): Promise<ExportFile> {
  const today = todayUtc(now);
  const [owner] = await db.select({ name: user.name, handle: user.handle }).from(user).where(eq(user.id, userId));
  if (!owner) throw new Error('No such user');

  const ownTeams = await db.select().from(teams).where(eq(teams.createdByUserId, userId)).orderBy(asc(teams.name));
  const ownGrounds = await db.select().from(grounds).where(eq(grounds.createdByUserId, userId));
  const rows = await db
    .select()
    .from(attendances)
    .where(eq(attendances.userId, userId))
    .orderBy(asc(attendances.localDate), asc(attendances.createdAt));
  const wishlist = await wishlistGroundIds(db, userId);
  const lists = await collectionsForExport(db, userId);

  const ownTeamIds = new Set(ownTeams.map((t) => t.id));
  const ownGroundIds = new Set(ownGrounds.map((g) => g.id));
  const catalogTeamIds = [...new Set(rows.flatMap((r) => [r.homeTeamId, r.awayTeamId]))].filter((id) => !ownTeamIds.has(id));
  const catalogGroundIds = [...new Set([...rows.map((r) => r.groundId), ...wishlist, ...lists.flatMap((l) => l.groundIds)])].filter(
    (id) => !ownGroundIds.has(id),
  );
  const catalogTeams = catalogTeamIds.length ? await db.select().from(teams).where(inArray(teams.id, catalogTeamIds)) : [];
  const catalogGrounds = catalogGroundIds.length
    ? await db.select().from(grounds).where(inArray(grounds.id, catalogGroundIds))
    : [];
  const names = await currentNames(db, [...ownGroundIds, ...catalogGroundIds], today);

  const groundDetails = (g: GroundRow) => ({
    name: names.get(g.id) || g.id,
    city: g.city,
    countryCode: g.countryCode,
    latitude: g.latitude,
    longitude: g.longitude,
  });
  const teamRef = (id: string): TeamRef => {
    if (ownTeamIds.has(id)) return { exportId: id };
    const t = catalogTeams.find((c) => c.id === id)!;
    return { catalogId: id, name: t.name, countryCode: t.countryCode, kind: t.kind };
  };
  const groundRef = (id: string): GroundRef =>
    ownGroundIds.has(id) ? { exportId: id } : { catalogId: id, ...groundDetails(catalogGrounds.find((g) => g.id === id)!) };

  const file: ExportFile = {
    format: EXPORT_FORMAT,
    version: EXPORT_VERSION,
    exportedAt: now.toISOString(),
    user: { displayName: owner.name, handle: owner.handle },
    teams: ownTeams.map((t) => ({ exportId: t.id, name: t.name, countryCode: t.countryCode, kind: t.kind })),
    grounds: ownGrounds.map((g) => ({ exportId: g.id, ...groundDetails(g) })),
    attendances: rows.map((row): ExportAttendance => {
      const a = toAttendance(row);
      return {
        localDate: a.localDate,
        datePrecision: a.datePrecision,
        kickoffUtc: a.kickoffUtc,
        home: teamRef(a.homeTeamId),
        away: teamRef(a.awayTeamId),
        ground: groundRef(a.groundId),
        homeTeamName: a.homeTeamName,
        awayTeamName: a.awayTeamName,
        groundName: a.groundName,
        groundSource: a.groundSource,
        competitionId: a.competitionId,
        stageLabel: a.stageLabel,
        status: a.status,
        score: a.score,
        source: a.source,
        sourceMatchId: a.sourceMatchId,
        hidden: a.hidden,
        notes: a.notes,
        rating: a.rating,
        checkedIn: a.checkedIn,
        createdAt: a.createdAt,
      };
    }),
    wishlist: wishlist.map(groundRef),
    collections: lists.map((l) => ({ name: l.name, deadline: l.deadline, grounds: l.groundIds.map(groundRef) })),
  };
  await db.update(user).set({ lastExportedAt: now }).where(eq(user.id, userId));
  return file;
}

export { metresBetween } from '@/lib/geo';

const SAME_GROUND_METRES = 100;

class ImportFailure extends Error {}

/**
 * Finds or creates the teams and grounds an import refers to. The user's own
 * entities are never duplicated: a team is the same if its normalized name and
 * country match, a ground if its normalized name matches within 100 m.
 */
class EntityResolver {
  private readonly teamIds = new Map<string, string>();
  private readonly groundIds = new Map<string, string>();
  private ownTeams: { id: string; key: string }[] = [];
  private ownGrounds: { id: string; names: Set<string>; latitude: number; longitude: number }[] = [];

  constructor(
    private readonly tx: Queryable,
    private readonly userId: string,
    private readonly file: ExportFile,
  ) {}

  async load() {
    this.ownTeams = (await this.tx.select().from(teams).where(eq(teams.createdByUserId, this.userId))).map((t) => ({
      id: t.id,
      key: teamKey(t.name, t.countryCode),
    }));
    const ground = await this.tx.select().from(grounds).where(eq(grounds.createdByUserId, this.userId));
    const names = ground.length
      ? await this.tx.select().from(groundNames).where(inArray(groundNames.groundId, ground.map((g) => g.id)))
      : [];
    this.ownGrounds = ground.map((g) => ({
      id: g.id,
      names: new Set(names.filter((n) => n.groundId === g.id).map((n) => n.normalizedName)),
      latitude: g.latitude,
      longitude: g.longitude,
    }));
  }

  async team(ref: TeamRef): Promise<string> {
    const cacheKey = 'catalogId' in ref ? `c:${ref.catalogId}` : `e:${ref.exportId}`;
    const known = this.teamIds.get(cacheKey);
    if (known) return known;
    let id: string;
    if ('exportId' in ref) {
      const own = this.file.teams.find((t) => t.exportId === ref.exportId);
      if (!own) throw new ImportFailure(`Team ${ref.exportId} isn’t in the file’s team list`);
      id = await this.ownTeam(own);
    } else {
      id = (await this.catalogTeam(ref)) ?? (await this.ownTeam(ref));
    }
    this.teamIds.set(cacheKey, id);
    return id;
  }

  async ground(ref: GroundRef): Promise<string> {
    const cacheKey = 'catalogId' in ref ? `c:${ref.catalogId}` : `e:${ref.exportId}`;
    const known = this.groundIds.get(cacheKey);
    if (known) return known;
    let id: string;
    if ('exportId' in ref) {
      const own = this.file.grounds.find((g) => g.exportId === ref.exportId);
      if (!own) throw new ImportFailure(`Ground ${ref.exportId} isn’t in the file’s ground list`);
      id = await this.ownGround(own);
    } else {
      id = (await this.catalogGround(ref)) ?? (await this.ownGround(ref));
    }
    this.groundIds.set(cacheKey, id);
    return id;
  }

  /** By ID; if the catalog no longer has it, by normalized name and country. */
  private async catalogTeam(ref: Extract<TeamRef, { catalogId: string }>): Promise<string | null> {
    const [byId] = await this.tx
      .select({ id: teams.id })
      .from(teams)
      .where(and(eq(teams.id, ref.catalogId), isNull(teams.createdByUserId)));
    if (byId) return byId.id;
    const sameCountry = await this.tx
      .select({ id: teams.id, name: teams.name, shortName: teams.shortName })
      .from(teams)
      .where(and(eq(teams.countryCode, ref.countryCode), isNull(teams.createdByUserId)));
    const wanted = normalizeName(ref.name);
    return (
      sameCountry.find((t) => normalizeName(t.name) === wanted || (t.shortName && normalizeName(t.shortName) === wanted))
        ?.id ?? null
    );
  }

  private async catalogGround(ref: Extract<GroundRef, { catalogId: string }>): Promise<string | null> {
    const [byId] = await this.tx
      .select({ id: grounds.id })
      .from(grounds)
      .where(and(eq(grounds.id, ref.catalogId), isNull(grounds.createdByUserId)));
    if (byId) return byId.id;
    const [byName] = await this.tx
      .select({ id: grounds.id })
      .from(groundNames)
      .innerJoin(grounds, eq(groundNames.groundId, grounds.id))
      .where(
        and(
          eq(groundNames.normalizedName, normalizeName(ref.name)),
          eq(grounds.countryCode, ref.countryCode),
          isNull(grounds.createdByUserId),
        ),
      )
      .limit(1);
    return byName?.id ?? null;
  }

  private async ownTeam(details: Pick<ExportTeam, 'name' | 'countryCode' | 'kind'>): Promise<string> {
    const key = teamKey(details.name, details.countryCode);
    const existing = this.ownTeams.find((t) => t.key === key);
    if (existing) return existing.id;
    const created = await createTeam(this.tx, this.userId, details).catch(invalidDetails(`team “${details.name}”`));
    this.ownTeams.push({ id: created.id, key });
    return created.id;
  }

  private async ownGround(details: Omit<ExportGround, 'exportId'>): Promise<string> {
    const name = normalizeName(details.name);
    const existing = this.ownGrounds.find(
      (g) => g.names.has(name) && metresBetween(g, details) <= SAME_GROUND_METRES,
    );
    if (existing) return existing.id;
    const created = await createGround(this.tx, this.userId, details).catch(invalidDetails(`ground “${details.name}”`));
    this.ownGrounds.push({ id: created.id, names: new Set([name]), latitude: created.latitude, longitude: created.longitude });
    return created.id;
  }
}

/** A team or ground the file describes but that can't be created: this row fails, not the import. */
const invalidDetails = (what: string) => (error: unknown) => {
  if (error instanceof ZodError) throw new ImportFailure(`Can’t create ${what}: ${describeIssues(toIssues(error))}`);
  throw error;
};

const teamKey = (name: string, countryCode: string) => `${normalizeName(name)}|${countryCode.toUpperCase()}`;

const describeIssues = (issues: Issue[]) => issues.map((i) => (i.path.length ? `${i.path.join('.')}: ${i.message}` : i.message)).join('; ');

/**
 * Imports an export file for `userId` in one transaction. Matches already in
 * the log are skipped, so importing the same file twice creates nothing.
 * `today` is the server's UTC date, for the "not in the future" rule.
 */
export async function importExport(
  db: Database,
  userId: string,
  raw: unknown,
  today: string,
): Promise<{ ok: ImportResult } | { invalid: Issue[] }> {
  const parsed = exportFileSchema.safeParse(raw);
  if (!parsed.success) return { invalid: toIssues(parsed.error) };
  const file = parsed.data;

  return db.transaction(async (tx) => {
    const resolver = new EntityResolver(tx, userId, file);
    await resolver.load();
    const knownCompetitions = new Set((await tx.select({ id: competitions.id }).from(competitions)).map((c) => c.id));
    const result: ImportResult = { created: 0, skipped: 0, failed: [] };

    for (const [index, a] of file.attendances.entries()) {
      // Check everything but the references first, so a bad row creates no teams or grounds.
      const checked = attendanceInputSchema(today).safeParse({
        ...a,
        homeTeamId: 'home',
        awayTeamId: 'away',
        groundId: 'ground',
      });
      if (!checked.success) {
        result.failed.push({ index, reason: describeIssues(toIssues(checked.error)) });
        continue;
      }
      if (a.competitionId && !knownCompetitions.has(a.competitionId)) {
        result.failed.push({ index, reason: `Unknown competition ${a.competitionId}` });
        continue;
      }
      let homeTeamId: string, awayTeamId: string, groundId: string;
      try {
        homeTeamId = await resolver.team(a.home);
        awayTeamId = await resolver.team(a.away);
        groundId = await resolver.ground(a.ground);
      } catch (error) {
        if (!(error instanceof ImportFailure)) throw error;
        result.failed.push({ index, reason: error.message });
        continue;
      }
      if (homeTeamId === awayTeamId) {
        result.failed.push({ index, reason: 'Both teams are the same team' });
        continue;
      }

      // Approximate dates have no unique index, so check those by hand.
      if (a.datePrecision !== 'day') {
        const [same] = await tx
          .select({ id: attendances.id })
          .from(attendances)
          .where(
            and(
              eq(attendances.userId, userId),
              eq(attendances.datePrecision, a.datePrecision),
              eq(attendances.localDate, a.localDate),
              eq(attendances.homeTeamId, homeTeamId),
              eq(attendances.awayTeamId, awayTeamId),
            ),
          );
        if (same) {
          result.skipped += 1;
          continue;
        }
      }

      const inserted = await tx
        .insert(attendances)
        .values({
          id: crypto.randomUUID(),
          userId,
          homeTeamId,
          awayTeamId,
          groundId,
          homeTeamName: a.homeTeamName,
          awayTeamName: a.awayTeamName,
          groundName: a.groundName,
          competitionId: a.competitionId,
          stageLabel: a.stageLabel,
          localDate: a.localDate,
          datePrecision: a.datePrecision,
          kickoffUtc: a.kickoffUtc ? new Date(a.kickoffUtc) : null,
          status: a.status,
          ...scoreColumns(a.score),
          source: a.source,
          sourceMatchId: a.sourceMatchId,
          groundSource: a.groundSource,
          hidden: a.hidden,
          notes: a.notes?.trim() || null,
          rating: a.rating,
          checkedIn: a.checkedIn && a.datePrecision === 'day',
          createdAt: new Date(a.createdAt),
        })
        .onConflictDoNothing()
        .returning({ id: attendances.id });
      if (inserted.length > 0) result.created += 1;
      else result.skipped += 1;
    }

    // The wishlist: a ground that can't be found or made is left out, not an error.
    for (const ref of file.wishlist) {
      let groundId: string;
      try {
        groundId = await resolver.ground(ref);
      } catch (error) {
        if (error instanceof ImportFailure) continue;
        throw error;
      }
      await tx.insert(wishlistGrounds).values({ userId, groundId }).onConflictDoNothing();
    }

    // Ground lists: merged into a list of the same name if there is one. As
    // with the wishlist, a ground that can't be found or made is left out.
    const existing = await tx.select().from(collections).where(eq(collections.userId, userId));
    const byName = new Map(existing.map((c) => [c.name.toLowerCase(), c.id]));
    for (const list of file.collections) {
      let id = byName.get(list.name.toLowerCase());
      if (!id) {
        if (byName.size >= COLLECTIONS_MAX) continue;
        id = crypto.randomUUID();
        await tx.insert(collections).values({ id, userId, name: list.name, deadline: list.deadline });
        byName.set(list.name.toLowerCase(), id);
      }
      for (const ref of list.grounds) {
        let groundId: string;
        try {
          groundId = await resolver.ground(ref);
        } catch (error) {
          if (error instanceof ImportFailure) continue;
          throw error;
        }
        await tx.insert(collectionGrounds).values({ collectionId: id, groundId }).onConflictDoNothing();
      }
    }
    return { ok: result };
  });
}
