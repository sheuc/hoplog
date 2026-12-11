// League ground checklists: the current home grounds of a league's clubs, and
// which of them the user has been to. A ground counts as visited after any
// counted match there, whoever played. Clubs that share a ground share one
// line. Definitions come from the database on the server and from
// catalog.json in demo mode; both end up as ChecklistDef.

import type { CatalogJson } from './catalog-json';
import { byDate, counts } from './insights';
import type { AttendanceStatus, DatePrecision } from './types';

export type ChecklistDef = {
  competitionId: string;
  name: string;
  countryCode: string;
  season: string;
  /** One per ground, in name order. */
  grounds: { groundId: string; name: string; teams: string[] }[];
  /** Clubs in the league with no current home ground in the catalog. */
  teamsWithoutGround: string[];
};

export type ChecklistGround = ChecklistDef['grounds'][number] & {
  firstVisit: { on: string; precision: DatePrecision } | null;
};

export type Checklist = Omit<ChecklistDef, 'grounds'> & {
  grounds: ChecklistGround[];
  visited: number;
  total: number;
  /** When the last ground was first visited, if every ground has been. */
  completedOn: { on: string; precision: DatePrecision } | null;
};

type Member = { competitionId: string; competitionName: string; countryCode: string; season: string; teamName: string; groundId: string | null; groundName: string | null };

/** Groups league members by ground. Members are one row per club. */
export function buildChecklistDefs(members: readonly Member[]): ChecklistDef[] {
  const defs = new Map<string, ChecklistDef>();
  for (const m of members) {
    let def = defs.get(m.competitionId);
    if (!def) {
      def = { competitionId: m.competitionId, name: m.competitionName, countryCode: m.countryCode, season: m.season, grounds: [], teamsWithoutGround: [] };
      defs.set(m.competitionId, def);
    }
    if (!m.groundId || !m.groundName) {
      def.teamsWithoutGround.push(m.teamName);
      continue;
    }
    const ground = def.grounds.find((g) => g.groundId === m.groundId);
    if (ground) ground.teams.push(m.teamName);
    else def.grounds.push({ groundId: m.groundId, name: m.groundName, teams: [m.teamName] });
  }
  for (const def of defs.values()) {
    def.grounds.sort((a, b) => a.name.localeCompare(b.name));
    for (const g of def.grounds) g.teams.sort((a, b) => a.localeCompare(b));
    def.teamsWithoutGround.sort((a, b) => a.localeCompare(b));
  }
  return [...defs.values()];
}

/** The same definitions from catalog.json, for demo mode. */
export function checklistDefsFromCatalog(catalog: CatalogJson): ChecklistDef[] {
  const teams = new Map(catalog.teams.map((t) => [t.id, t]));
  const grounds = new Map(catalog.grounds.map((g) => [g.id, g]));
  const members: Member[] = [];
  for (const c of catalog.competitions) {
    for (const teamId of c.teamIds ?? []) {
      const team = teams.get(teamId);
      if (!team) continue;
      const ground = team.homeGroundId ? grounds.get(team.homeGroundId) : undefined;
      members.push({
        competitionId: c.id,
        competitionName: c.name,
        countryCode: c.countryCode,
        season: c.season ?? '',
        teamName: team.name,
        groundId: ground?.id ?? null,
        groundName: ground?.name ?? null,
      });
    }
  }
  return buildChecklistDefs(members);
}

type VisitRow = { groundId: string; localDate: string; datePrecision: DatePrecision; status: AttendanceStatus };

/**
 * Ticks off each league's grounds from the user's rows (already filtered for
 * the view). Leagues with progress come first, most complete first; the rest
 * keep the definitions' order.
 */
export function computeChecklists(defs: readonly ChecklistDef[], rows: readonly VisitRow[]): Checklist[] {
  const firstVisits = new Map<string, { on: string; precision: DatePrecision }>();
  for (const row of byDate(rows.filter(counts))) {
    if (!firstVisits.has(row.groundId)) firstVisits.set(row.groundId, { on: row.localDate, precision: row.datePrecision });
  }

  const lists = defs.map((def, order) => {
    const grounds = def.grounds.map((g) => ({ ...g, firstVisit: firstVisits.get(g.groundId) ?? null }));
    const visited = grounds.filter((g) => g.firstVisit).length;
    const total = grounds.length;
    let completedOn: Checklist['completedOn'] = null;
    if (total > 0 && visited === total) {
      completedOn = grounds.map((g) => g.firstVisit!).reduce((latest, v) => (v.on > latest.on ? v : latest));
    }
    return { list: { ...def, grounds, visited, total, completedOn }, order };
  });

  const share = (c: Checklist) => (c.total === 0 ? 0 : c.visited / c.total);
  return lists
    .sort((a, b) => share(b.list) - share(a.list) || a.order - b.order)
    .map((l) => l.list);
}
