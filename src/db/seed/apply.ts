// Writes a validated catalog to the database in one transaction.
//
// - Catalog rows are upserted by id; rows created by users are never touched
//   (their ids are UUIDs, catalog ids start with wd- or cu-).
// - Each catalog ground's names and each catalog team's home grounds are
//   replaced wholesale, so the CSV is the single source of truth for them.
// - A team's football_data_team_id is only overwritten by a non-empty CSV
//   value, so a link the user made in the app survives a re-seed.
// - Each catalog league's member list (competition-teams.csv) is replaced wholesale.
// - Catalog rows missing from the CSV are left alone: attendances may use them.

import 'server-only';
import { inArray, sql } from 'drizzle-orm';
import type { Database } from '../client';
import { competitions, competitionTeams, groundNames, grounds, teamHomeGrounds, teams } from '../schema';
import { normalizeName } from '@/lib/normalize';
import type { Catalog } from './catalog';

export type SeedCounts = {
  competitions: number;
  teams: number;
  grounds: number;
  groundNames: number;
  teamHomeGrounds: number;
  competitionTeams: number;
};

const CHUNK = 500;

function chunks<T>(rows: T[]): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < rows.length; i += CHUNK) out.push(rows.slice(i, i + CHUNK));
  return out;
}

/** `excluded.<column>` for upserts, using the snake_case column name. */
const excluded = (column: string) => sql.raw(`excluded.${column}`);

export async function applyCatalog(db: Database, catalog: Catalog): Promise<SeedCounts> {
  return db.transaction(async (tx) => {
    for (const batch of chunks(catalog.competitions)) {
      await tx
        .insert(competitions)
        .values(
          batch.map((c) => ({
            id: c.id,
            name: c.name,
            countryCode: c.country_code,
            type: c.type,
            tier: c.tier,
            timeZone: c.time_zone,
            footballDataCode: c.football_data_code,
            wikidataQid: c.wikidata_qid,
          })),
        )
        .onConflictDoUpdate({
          target: competitions.id,
          set: {
            name: excluded('name'),
            countryCode: excluded('country_code'),
            type: excluded('type'),
            tier: excluded('tier'),
            timeZone: excluded('time_zone'),
            footballDataCode: excluded('football_data_code'),
            wikidataQid: excluded('wikidata_qid'),
          },
        });
    }

    for (const batch of chunks(catalog.grounds)) {
      await tx
        .insert(grounds)
        .values(
          batch.map((g) => ({
            id: g.id,
            latitude: g.latitude,
            longitude: g.longitude,
            city: g.city,
            countryCode: g.country_code,
            timeZone: g.time_zone,
            openedOn: g.opened_on,
            closedOn: g.closed_on,
            wikidataQid: g.wikidata_qid,
          })),
        )
        .onConflictDoUpdate({
          target: grounds.id,
          set: {
            latitude: excluded('latitude'),
            longitude: excluded('longitude'),
            city: excluded('city'),
            countryCode: excluded('country_code'),
            timeZone: excluded('time_zone'),
            openedOn: excluded('opened_on'),
            closedOn: excluded('closed_on'),
            wikidataQid: excluded('wikidata_qid'),
          },
        });
    }

    const groundIds = catalog.grounds.map((g) => g.id);
    for (const batch of chunks(groundIds)) {
      await tx.delete(groundNames).where(inArray(groundNames.groundId, batch));
    }
    const nameIndex = new Map<string, number>();
    const nameRows = catalog.groundNames.map((n) => {
      const index = (nameIndex.get(n.ground_id) ?? 0) + 1;
      nameIndex.set(n.ground_id, index);
      return {
        id: `${n.ground_id}#name-${index}`,
        groundId: n.ground_id,
        name: n.name,
        normalizedName: normalizeName(n.name),
        validFrom: n.valid_from,
        validTo: n.valid_to,
        isAlias: n.is_alias,
      };
    });
    for (const batch of chunks(nameRows)) await tx.insert(groundNames).values(batch);

    for (const batch of chunks(catalog.teams)) {
      await tx
        .insert(teams)
        .values(
          batch.map((t) => ({
            id: t.id,
            name: t.name,
            shortName: t.short_name,
            countryCode: t.country_code,
            kind: t.kind,
            wikidataQid: t.wikidata_qid,
            footballDataTeamId: t.football_data_team_id,
          })),
        )
        .onConflictDoUpdate({
          target: teams.id,
          set: {
            name: excluded('name'),
            shortName: excluded('short_name'),
            countryCode: excluded('country_code'),
            kind: excluded('kind'),
            wikidataQid: excluded('wikidata_qid'),
            footballDataTeamId: sql`coalesce(excluded.football_data_team_id, ${teams.footballDataTeamId})`,
          },
        });
    }

    const teamIds = catalog.teams.map((t) => t.id);
    for (const batch of chunks(teamIds)) {
      await tx.delete(teamHomeGrounds).where(inArray(teamHomeGrounds.teamId, batch));
    }
    const homeIndex = new Map<string, number>();
    const homeRows = catalog.teamHomeGrounds.map((h) => {
      const index = (homeIndex.get(h.team_id) ?? 0) + 1;
      homeIndex.set(h.team_id, index);
      return {
        id: `${h.team_id}#home-${index}`,
        teamId: h.team_id,
        groundId: h.ground_id,
        validFrom: h.valid_from,
        validTo: h.valid_to,
      };
    });
    for (const batch of chunks(homeRows)) await tx.insert(teamHomeGrounds).values(batch);

    // Each catalog league's member list is replaced wholesale.
    const competitionIds = catalog.competitions.map((c) => c.id);
    if (competitionIds.length > 0) await tx.delete(competitionTeams).where(inArray(competitionTeams.competitionId, competitionIds));
    const memberRows = catalog.competitionTeams.map((m) => ({ competitionId: m.competition_id, teamId: m.team_id, season: m.season }));
    for (const batch of chunks(memberRows)) await tx.insert(competitionTeams).values(batch);

    return {
      competitions: catalog.competitions.length,
      teams: catalog.teams.length,
      grounds: catalog.grounds.length,
      groundNames: nameRows.length,
      teamHomeGrounds: homeRows.length,
      competitionTeams: memberRows.length,
    };
  });
}
