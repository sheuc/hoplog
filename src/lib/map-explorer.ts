// The grounds map explorer: filter the log by year and country, play it back
// year by year, and sum up the journeys. Pure and worked out when shown.

import { kmBetween, type LatLng } from './geo';
import { counts, type InsightRow } from './insights';
import type { DatePrecision } from './types';

/** One counted match, as the map needs it. */
export type ExplorerVisit = {
  groundId: string;
  name: string;
  city: string | null;
  countryCode: string;
  latitude: number;
  longitude: number;
  date: string;
  precision: DatePrecision;
};

export type ExplorerFilters = {
  /** Only matches in this year. */
  year: number | null;
  /** Only grounds in this country (as stored: GB-ENG, ES, …). */
  country: string | null;
  /** The timeline: only matches up to and including this year. */
  upToYear: number | null;
};

export const NO_FILTERS: ExplorerFilters = { year: null, country: null, upToYear: null };

export type ExplorerGround = {
  id: string;
  name: string;
  city: string | null;
  countryCode: string;
  latitude: number;
  longitude: number;
  /** Matches here within the filters. */
  visits: number;
  firstVisit: string;
  firstVisitPrecision: DatePrecision;
  lastVisit: string;
  lastVisitPrecision: DatePrecision;
  /** Straight-line distance from home; null without a home location. */
  km: number | null;
};

export type ExplorerFacts = {
  grounds: number;
  matches: number;
  countries: number;
  /** Grounds first visited (in the whole log) within the filters' period. */
  newGrounds: number;
  /** Needs a home location. */
  farthest: { groundId: string; name: string; km: number } | null;
  /** Home to the ground and back, for every match. Needs a home location. */
  roundTripKm: number | null;
};

export type ExplorerView = {
  grounds: ExplorerGround[];
  /** ISO 3166-1 alpha-2 codes to shade: England and Wales both shade GB. */
  shadedCountries: string[];
  facts: ExplorerFacts;
};

const yearOf = (date: string): number => Number(date.slice(0, 4));

/** "GB-ENG" → "GB": the country shapes only go down to whole countries. */
export const shadingCode = (countryCode: string): string => countryCode.slice(0, 2).toUpperCase();

/** The counted matches of the log, oldest first. */
export function explorerVisits(rows: readonly InsightRow[]): ExplorerVisit[] {
  return rows
    .filter(counts)
    .map((r) => ({
      groundId: r.groundId,
      name: r.groundName,
      city: r.ground.city,
      countryCode: r.ground.countryCode,
      latitude: r.ground.latitude,
      longitude: r.ground.longitude,
      date: r.localDate,
      precision: r.datePrecision,
    }))
    .sort((a, b) => a.date.localeCompare(b.date));
}

/** What the filters can offer: years oldest first, countries by number of matches. */
export function explorerOptions(visits: readonly ExplorerVisit[]): { years: number[]; countries: string[] } {
  const years = new Set<number>();
  const countries = new Map<string, number>();
  for (const v of visits) {
    years.add(yearOf(v.date));
    countries.set(v.countryCode, (countries.get(v.countryCode) ?? 0) + 1);
  }
  return {
    years: [...years].sort((a, b) => a - b),
    countries: [...countries].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).map(([code]) => code),
  };
}

export function explore(
  visits: readonly ExplorerVisit[],
  filters: ExplorerFilters,
  home: LatLng | null = null,
): ExplorerView {
  const firstEver = new Map<string, string>();
  for (const v of visits) {
    const seen = firstEver.get(v.groundId);
    if (!seen || v.date < seen) firstEver.set(v.groundId, v.date);
  }

  const kept = visits.filter(
    (v) =>
      (filters.year === null || yearOf(v.date) === filters.year) &&
      (filters.upToYear === null || yearOf(v.date) <= filters.upToYear) &&
      (filters.country === null || v.countryCode === filters.country),
  );

  const byGround = new Map<string, ExplorerGround>();
  let oneWayKm = 0;
  for (const v of kept) {
    const km = home ? kmBetween(home, v) : null;
    if (km !== null) oneWayKm += km;
    const g = byGround.get(v.groundId);
    if (!g) {
      byGround.set(v.groundId, {
        id: v.groundId,
        name: v.name,
        city: v.city,
        countryCode: v.countryCode,
        latitude: v.latitude,
        longitude: v.longitude,
        visits: 1,
        firstVisit: v.date,
        firstVisitPrecision: v.precision,
        lastVisit: v.date,
        lastVisitPrecision: v.precision,
        km,
      });
      continue;
    }
    g.visits++;
    // The newest copy of the name, like the ground list.
    if (v.date >= g.lastVisit) Object.assign(g, { name: v.name, lastVisit: v.date, lastVisitPrecision: v.precision });
    if (v.date < g.firstVisit) Object.assign(g, { firstVisit: v.date, firstVisitPrecision: v.precision });
  }

  const grounds = [...byGround.values()].sort((a, b) => b.visits - a.visits || a.name.localeCompare(b.name));
  let farthest: ExplorerFacts['farthest'] = null;
  for (const g of grounds) {
    if (g.km !== null && (!farthest || g.km > farthest.km)) farthest = { groundId: g.id, name: g.name, km: Math.round(g.km) };
  }
  const inPeriod = (date: string) =>
    (filters.year === null || yearOf(date) === filters.year) && (filters.upToYear === null || yearOf(date) <= filters.upToYear);

  return {
    grounds,
    shadedCountries: [...new Set(grounds.map((g) => shadingCode(g.countryCode)))].sort(),
    facts: {
      grounds: grounds.length,
      matches: kept.length,
      countries: new Set(grounds.map((g) => g.countryCode)).size,
      newGrounds: grounds.filter((g) => inPeriod(firstEver.get(g.id)!)).length,
      farthest,
      roundTripKm: home && kept.length > 0 ? Math.round(oneWayKm * 2) : null,
    },
  };
}
