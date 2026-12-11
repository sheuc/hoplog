// Insights beyond the three headline stats: countries, teams seen and their
// record, competitions, years, records and distance. Worked out when shown and
// never stored, like the stats. Pure: the server, the public profile and demo
// mode all use it.
//
// Counting rules (see "Insights" in the design):
// - A match counts if it is played, abandoned or pending (the same rule as stats).
// - A result needs a played match with a known score. Abandoned matches have no
//   result. The result is the score after extra time; a shootout is a draw,
//   the way league tables count it.
// - Goals are regular time plus extra time; shootout kicks are never goals.

import { kmBetween, type LatLng } from './geo';
import type { AttendanceStatus, DatePrecision, Score } from './types';

export type InsightRow = {
  id: string;
  localDate: string;
  datePrecision: DatePrecision;
  homeTeamId: string;
  awayTeamId: string;
  homeTeamName: string;
  awayTeamName: string;
  groundId: string;
  groundName: string;
  competitionId: string | null;
  competitionName: string | null;
  status: AttendanceStatus;
  score: Score | null;
  rating: number | null;
  checkedIn: boolean;
  ground: { city: string | null; countryCode: string; latitude: number; longitude: number };
};

/** Enough to show and link a match. */
export type MatchRef = {
  id: string;
  localDate: string;
  datePrecision: DatePrecision;
  homeTeamName: string;
  awayTeamName: string;
  groundName: string;
  status: AttendanceStatus;
  score: Score | null;
};

export type TeamRecord = {
  teamId: string;
  /** The name copied on the most recent match. */
  name: string;
  matches: number;
  won: number;
  drawn: number;
  lost: number;
  goalsFor: number;
  goalsAgainst: number;
};

export type CountryCount = { countryCode: string; matches: number; grounds: number };
export type CompetitionCount = { competitionId: string | null; name: string; matches: number };
export type YearCount = { year: number; matches: number; grounds: number; newGrounds: number; goals: number };

export type DistanceStats = {
  /** Home to the ground and back, for every match. */
  roundTripKm: number;
  furthest: { groundId: string; name: string; km: number };
};

export type Insights = {
  countries: CountryCount[];
  teams: TeamRecord[];
  competitions: CompetitionCount[];
  /** Newest first. */
  years: YearCount[];
  results: { homeWins: number; draws: number; awayWins: number };
  /** Over matches with a known score. Null when there are none. */
  averageGoals: number | null;
  goalless: number;
  biggestWin: MatchRef | null;
  highestScoring: MatchRef | null;
  topRated: (MatchRef & { rating: number }) | null;
  averageRating: number | null;
  rated: number;
  checkedIn: number;
  mostVisited: { groundId: string; name: string; visits: number } | null;
  /** Only when a home location is given (never on the public profile). */
  distance: DistanceStats | null;
};

const COUNTS: ReadonlySet<AttendanceStatus> = new Set(['played', 'abandoned', 'pending']);

export const counts = (row: { status: AttendanceStatus }): boolean => COUNTS.has(row.status);

/** Home and away goals after extra time, or null without a score. */
export function finalScore(score: Score | null): [number, number] | null {
  if (!score?.rt) return null;
  const et = score.et ?? [0, 0];
  return [score.rt[0] + et[0], score.rt[1] + et[1]];
}

export function goalsIn(score: Score | null): number {
  const final = finalScore(score);
  return final ? final[0] + final[1] : 0;
}

/** 'home', 'away' or 'draw' for a played match with a known score; null otherwise. */
export function resultOf(row: { status: AttendanceStatus; score: Score | null }): 'home' | 'away' | 'draw' | null {
  if (row.status !== 'played') return null;
  const final = finalScore(row.score);
  if (!final) return null;
  return final[0] > final[1] ? 'home' : final[0] < final[1] ? 'away' : 'draw';
}

/** The fields a MatchRef is made from; an Attendance has them too. */
export type MatchRow = MatchRef;

export function matchRef(row: MatchRow): MatchRef {
  return {
    id: row.id,
    localDate: row.localDate,
    datePrecision: row.datePrecision,
    homeTeamName: row.homeTeamName,
    awayTeamName: row.awayTeamName,
    groundName: row.groundName,
    status: row.status,
    score: row.score,
  };
}

/** Oldest first, the order every walk below expects. Ties keep their order. */
export const byDate = <T extends { localDate: string }>(rows: readonly T[]): T[] =>
  rows.toSorted((a, b) => a.localDate.localeCompare(b.localDate));

const round1 = (n: number) => Math.round(n * 10) / 10;

/**
 * `rows` must already be the rows to show (hidden ones dropped for the
 * public view). `home` adds distance stats.
 */
export function computeInsights(rows: readonly InsightRow[], options: { home?: LatLng | null } = {}): Insights {
  const counted = byDate(rows.filter(counts));

  const countries = new Map<string, { matches: number; grounds: Set<string> }>();
  const teams = new Map<string, TeamRecord>();
  const competitions = new Map<string, CompetitionCount>();
  const years = new Map<number, { matches: number; grounds: Set<string>; newGrounds: number; goals: number }>();
  const groundVisits = new Map<string, { name: string; visits: number }>();
  const results = { homeWins: 0, draws: 0, awayWins: 0 };
  let scoredMatches = 0;
  let goals = 0;
  let goalless = 0;
  let biggestWin: { row: InsightRow; margin: number; goals: number } | null = null;
  let highestScoring: { row: InsightRow; goals: number } | null = null;
  let topRated: InsightRow | null = null;
  let ratingSum = 0;
  let rated = 0;
  let checkedIn = 0;

  const team = (id: string, name: string) => {
    let record = teams.get(id);
    if (!record) {
      record = { teamId: id, name, matches: 0, won: 0, drawn: 0, lost: 0, goalsFor: 0, goalsAgainst: 0 };
      teams.set(id, record);
    }
    record.name = name; // oldest first, so the latest name wins
    record.matches++;
    return record;
  };

  for (const row of counted) {
    const country = countries.get(row.ground.countryCode) ?? { matches: 0, grounds: new Set<string>() };
    country.matches++;
    country.grounds.add(row.groundId);
    countries.set(row.ground.countryCode, country);

    const compKey = row.competitionId ?? '';
    const comp = competitions.get(compKey) ?? {
      competitionId: row.competitionId,
      name: row.competitionName ?? 'Other',
      matches: 0,
    };
    comp.matches++;
    competitions.set(compKey, comp);

    const firstVisit = !groundVisits.has(row.groundId);
    const visit = groundVisits.get(row.groundId) ?? { name: row.groundName, visits: 0 };
    visit.visits++;
    visit.name = row.groundName;
    groundVisits.set(row.groundId, visit);

    const year = Number(row.localDate.slice(0, 4));
    const y = years.get(year) ?? { matches: 0, grounds: new Set<string>(), newGrounds: 0, goals: 0 };
    y.matches++;
    y.grounds.add(row.groundId);
    if (firstVisit) y.newGrounds++;
    years.set(year, y);

    const home = team(row.homeTeamId, row.homeTeamName);
    const away = team(row.awayTeamId, row.awayTeamName);

    if (row.checkedIn) checkedIn++;
    if (row.rating !== null) {
      rated++;
      ratingSum += row.rating;
      if (!topRated || row.rating >= (topRated.rating ?? 0)) topRated = row; // latest of equal ratings
    }

    const final = row.status === 'pending' ? null : finalScore(row.score);
    if (!final) continue;
    const total = final[0] + final[1];
    scoredMatches++;
    goals += total;
    y.goals += total;
    if (!highestScoring || total > highestScoring.goals) highestScoring = { row, goals: total };

    const result = resultOf(row);
    if (!result) continue; // abandoned: goals count, the result doesn't
    if (total === 0) goalless++;
    home.goalsFor += final[0];
    home.goalsAgainst += final[1];
    away.goalsFor += final[1];
    away.goalsAgainst += final[0];
    if (result === 'draw') {
      results.draws++;
      home.drawn++;
      away.drawn++;
    } else {
      if (result === 'home') results.homeWins++;
      else results.awayWins++;
      (result === 'home' ? home : away).won++;
      (result === 'home' ? away : home).lost++;
      const margin = Math.abs(final[0] - final[1]);
      if (!biggestWin || margin > biggestWin.margin || (margin === biggestWin.margin && total > biggestWin.goals)) {
        biggestWin = { row, margin, goals: total };
      }
    }
  }

  let mostVisited: Insights['mostVisited'] = null;
  for (const [groundId, v] of groundVisits) {
    if (!mostVisited || v.visits > mostVisited.visits) mostVisited = { groundId, name: v.name, visits: v.visits };
  }

  let distance: DistanceStats | null = null;
  if (options.home && counted.length > 0) {
    let oneWay = 0;
    let furthest: DistanceStats['furthest'] | null = null;
    for (const row of counted) {
      const km = kmBetween(options.home, row.ground);
      oneWay += km;
      if (!furthest || km > furthest.km) furthest = { groundId: row.groundId, name: row.groundName, km: Math.round(km) };
    }
    distance = { roundTripKm: Math.round(oneWay * 2), furthest: furthest! };
  }

  return {
    countries: [...countries]
      .map(([countryCode, c]) => ({ countryCode, matches: c.matches, grounds: c.grounds.size }))
      .sort((a, b) => b.matches - a.matches || a.countryCode.localeCompare(b.countryCode)),
    teams: [...teams.values()].sort((a, b) => b.matches - a.matches || a.name.localeCompare(b.name)),
    competitions: [...competitions.values()].sort((a, b) => b.matches - a.matches || a.name.localeCompare(b.name)),
    years: [...years]
      .map(([year, y]) => ({ year, matches: y.matches, grounds: y.grounds.size, newGrounds: y.newGrounds, goals: y.goals }))
      .sort((a, b) => b.year - a.year),
    results,
    averageGoals: scoredMatches > 0 ? round1(goals / scoredMatches) : null,
    goalless,
    biggestWin: biggestWin ? matchRef(biggestWin.row) : null,
    highestScoring: highestScoring ? matchRef(highestScoring.row) : null,
    topRated: topRated ? { ...matchRef(topRated), rating: topRated.rating! } : null,
    averageRating: rated > 0 ? round1(ratingSum / rated) : null,
    rated,
    checkedIn,
    mostVisited,
    distance,
  };
}

/** Day-precision matches on today's day and month in earlier years, newest first. */
export function onThisDay(rows: readonly MatchRow[], today: string): (MatchRef & { yearsAgo: number })[] {
  const monthDay = today.slice(5);
  const year = Number(today.slice(0, 4));
  return rows
    .filter((r) => counts(r) && r.datePrecision === 'day' && r.localDate.slice(5) === monthDay && r.localDate < today)
    .map((r) => ({ ...matchRef(r), yearsAgo: year - Number(r.localDate.slice(0, 4)) }))
    .sort((a, b) => a.yearsAgo - b.yearsAgo);
}
