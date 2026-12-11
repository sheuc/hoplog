// Builds the /catalog.json payload from a validated catalog.

import type { Catalog } from '@/db/seed/catalog';
import type { CatalogJson } from '@/lib/catalog-json';
import { normalizeName } from '@/lib/normalize';
import { pickNameOn } from '@/server/catalog';

const covers = (row: { valid_from: string | null; valid_to: string | null }, date: string) =>
  (row.valid_from === null || row.valid_from <= date) && (row.valid_to === null || date < row.valid_to);

function uniqueNormalized(names: (string | null | undefined)[]): string[] {
  return [...new Set(names.filter((n): n is string => !!n).map(normalizeName).filter(Boolean))];
}

/** `today` decides which home ground and ground name count as current. */
export function buildCatalogJson(catalog: Catalog, today: string): CatalogJson {
  const aliasesByTeam = Map.groupBy(catalog.teamAliases, (a) => a.team_id);
  const namesByGround = Map.groupBy(catalog.groundNames, (n) => n.ground_id);
  const homesByTeam = Map.groupBy(catalog.teamHomeGrounds, (h) => h.team_id);
  const membersByCompetition = Map.groupBy(catalog.competitionTeams, (m) => m.competition_id);

  return {
    version: 1,
    competitions: catalog.competitions.map((c) => ({
      id: c.id,
      name: c.name,
      countryCode: c.country_code,
      timeZone: c.time_zone,
      footballDataCode: c.football_data_code,
      teamIds: (membersByCompetition.get(c.id) ?? []).map((m) => m.team_id),
      season: membersByCompetition.get(c.id)?.[0]?.season ?? null,
    })),
    teams: catalog.teams.map((t) => ({
      id: t.id,
      name: t.name,
      shortName: t.short_name,
      countryCode: t.country_code,
      search: uniqueNormalized([t.name, t.short_name, ...(aliasesByTeam.get(t.id) ?? []).map((a) => a.alias)]),
      homeGroundId: (homesByTeam.get(t.id) ?? []).find((h) => covers(h, today))?.ground_id ?? null,
      footballDataTeamId: t.football_data_team_id,
    })),
    grounds: catalog.grounds.map((g) => {
      const names = namesByGround.get(g.id) ?? [];
      const official = names
        .filter((n) => !n.is_alias)
        .map((n) => ({ name: n.name, validFrom: n.valid_from, validTo: n.valid_to }));
      const name = pickNameOn(official, today) ?? g.id;
      return {
        id: g.id,
        name,
        city: g.city,
        countryCode: g.country_code,
        latitude: g.latitude,
        longitude: g.longitude,
        timeZone: g.time_zone,
        search: uniqueNormalized([name, ...names.map((n) => n.name)]),
      };
    }),
  };
}
