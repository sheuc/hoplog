// Lines drawn on the grounds map: journeys from home to each ground, and the
// clubs seen visiting the user's home club. Pure and worked out when shown.

import { greatCircle, type LatLng } from './geo';
import { counts, resultOf, type InsightRow } from './insights';
import type { DatePrecision } from './types';

export type MapLine = {
  id: string;
  label: string;
  /** How many matches the line stands for: drawn thicker for more. */
  weight: number;
  path: [number, number][];
};

type VisitedGround = LatLng & { id: string; name: string; visits: number };

/** One line from home to each visited ground, weighted by visits. */
export function journeyLines(home: LatLng, grounds: readonly VisitedGround[]): MapLine[] {
  return grounds.map((g) => ({
    id: `journey:${g.id}`,
    label: `${g.name} · ${g.visits} ${g.visits === 1 ? 'visit' : 'visits'}`,
    weight: g.visits,
    path: greatCircle(home, g),
  }));
}

export type Visitor = {
  teamId: string;
  /** As copied on the most recent match. */
  name: string;
  matches: number;
  /** From the home club's side. Matches without a result count in none of these. */
  won: number;
  drawn: number;
  lost: number;
  lastSeen: string;
  lastSeenPrecision: DatePrecision;
};

export type VisitorSummary = {
  /** Matches with the home club as the home team. */
  matches: number;
  /** Most matches first, then most recent. */
  visitors: Visitor[];
  lines: MapLine[];
  /** The grounds those matches were at (usually one). */
  grounds: (LatLng & { id: string; name: string; visits: number })[];
};

/**
 * The clubs the user has seen play at their home club. `awayGroundOf` gives
 * the away team's home ground on the match date (null if not known), where
 * each visitor's line starts.
 */
export function visitorSummary(
  rows: readonly InsightRow[],
  homeTeamId: string,
  awayGroundOf: (teamId: string, date: string) => LatLng | null,
): VisitorSummary {
  const home = rows.filter((r) => r.homeTeamId === homeTeamId && counts(r)).sort((a, b) => a.localDate.localeCompare(b.localDate));
  const visitors = new Map<string, Visitor>();
  const lines = new Map<string, MapLine>();
  const grounds = new Map<string, LatLng & { id: string; name: string; visits: number }>();

  for (const row of home) {
    const v = visitors.get(row.awayTeamId) ?? { teamId: row.awayTeamId, name: row.awayTeamName, matches: 0, won: 0, drawn: 0, lost: 0, lastSeen: row.localDate, lastSeenPrecision: row.datePrecision };
    v.matches += 1;
    v.name = row.awayTeamName;
    v.lastSeen = row.localDate;
    v.lastSeenPrecision = row.datePrecision;
    const result = resultOf(row);
    if (result === 'home') v.won += 1;
    else if (result === 'away') v.lost += 1;
    else if (result === 'draw') v.drawn += 1;
    visitors.set(row.awayTeamId, v);

    const ground = grounds.get(row.groundId) ?? { id: row.groundId, name: row.groundName, latitude: row.ground.latitude, longitude: row.ground.longitude, visits: 0 };
    ground.visits += 1;
    grounds.set(row.groundId, ground);

    const from = awayGroundOf(row.awayTeamId, row.localDate);
    if (!from) continue;
    const key = `visitor:${row.awayTeamId}:${row.groundId}`;
    const line = lines.get(key);
    if (line) {
      line.weight += 1;
      line.label = `${row.awayTeamName} · ${line.weight} visits`;
    } else {
      lines.set(key, { id: key, label: `${row.awayTeamName} · 1 visit`, weight: 1, path: greatCircle(from, row.ground) });
    }
  }

  return {
    matches: home.length,
    visitors: [...visitors.values()].sort((a, b) => b.matches - a.matches || b.lastSeen.localeCompare(a.lastSeen)),
    lines: [...lines.values()],
    grounds: [...grounds.values()],
  };
}
