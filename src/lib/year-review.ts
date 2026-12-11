// A year in review: one calendar year of the log, with what was new that year.
// Pure; built from the same rows and rules as the insights.

import type { Badge } from './badges';
import type { DatePrecision } from './types';
import { byDate, computeInsights, counts, matchRef, type InsightRow, type Insights, type MatchRef } from './insights';

export type YearReview = {
  year: number;
  matches: number;
  grounds: number;
  /** Grounds visited for the first time ever in this year, in visit order. */
  newGrounds: { groundId: string; name: string; on: string; precision: DatePrecision }[];
  countries: string[];
  goals: number;
  averageGoals: number | null;
  topTeam: { name: string; matches: number } | null;
  topGround: { name: string; visits: number } | null;
  /** 1–12; only matches with an exact day or month count. */
  busiestMonth: { month: number; matches: number } | null;
  first: MatchRef | null;
  last: MatchRef | null;
  biggestWin: Insights['biggestWin'];
  highestScoring: Insights['highestScoring'];
  topRated: Insights['topRated'];
  /** Badges first earned this year. */
  badges: Badge[];
};

const inYear = (year: number) => (row: { localDate: string }) => row.localDate.startsWith(`${year}-`);

/** Null when nothing counted that year. `rows` is the whole log (to know which grounds were new). */
export function yearReview(rows: readonly InsightRow[], year: number, badges: readonly Badge[]): YearReview | null {
  const all = byDate(rows.filter(counts));
  const these = all.filter(inYear(year));
  if (these.length === 0) return null;

  const seenBefore = new Set(all.filter((r) => r.localDate < `${year}-01-01`).map((r) => r.groundId));
  const newGrounds: YearReview['newGrounds'] = [];
  for (const r of these) {
    if (seenBefore.has(r.groundId)) continue;
    seenBefore.add(r.groundId);
    newGrounds.push({ groundId: r.groundId, name: r.groundName, on: r.localDate, precision: r.datePrecision });
  }

  const insights = computeInsights(these);
  const goals = insights.years.find((y) => y.year === year)?.goals ?? 0;

  const months = new Map<number, number>();
  for (const r of these) {
    if (r.datePrecision === 'year') continue;
    const m = Number(r.localDate.slice(5, 7));
    months.set(m, (months.get(m) ?? 0) + 1);
  }
  let busiestMonth: YearReview['busiestMonth'] = null;
  for (const [month, matches] of [...months].sort((a, b) => a[0] - b[0])) {
    if (!busiestMonth || matches > busiestMonth.matches) busiestMonth = { month, matches };
  }

  const dated = these.filter((r) => r.datePrecision === 'day');
  const topTeam = insights.teams[0];

  return {
    year,
    matches: these.length,
    grounds: new Set(these.map((r) => r.groundId)).size,
    newGrounds,
    countries: insights.countries.map((c) => c.countryCode),
    goals,
    averageGoals: insights.averageGoals,
    topTeam: topTeam ? { name: topTeam.name, matches: topTeam.matches } : null,
    topGround: insights.mostVisited ? { name: insights.mostVisited.name, visits: insights.mostVisited.visits } : null,
    busiestMonth,
    first: dated[0] ? matchRef(dated[0]) : null,
    last: dated.at(-1) ? matchRef(dated.at(-1)!) : null,
    biggestWin: insights.biggestWin,
    highestScoring: insights.highestScoring,
    topRated: insights.topRated,
    badges: badges.filter((b) => b.earned?.on.startsWith(`${year}-`)),
  };
}

const MONTHS = new Intl.DateTimeFormat('en-GB', { month: 'long', timeZone: 'UTC' });

/** "March" for 3. */
export const monthName = (month: number): string => MONTHS.format(new Date(Date.UTC(2000, month - 1, 1)));
