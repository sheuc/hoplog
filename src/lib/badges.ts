// Badges: milestones and one-off achievements, worked out from the log when
// shown and never stored. Each earned badge carries the date of the match that
// earned it. Pure: the server, the public profile and demo mode all use it.

import type { Checklist } from './checklists';
import { byDate, counts, finalScore, goalsIn, resultOf, type InsightRow } from './insights';
import type { DatePrecision } from './types';

export type BadgeDate = { on: string; precision: DatePrecision };

export type Badge = {
  id: string;
  title: string;
  description: string;
  /** Milestones of one kind share a ladder; only the next one up is shown locked. */
  ladder: 'matches' | 'grounds' | 'countries' | 'goals' | null;
  earned: BadgeDate | null;
  /** How far along a locked milestone is. */
  progress: { current: number; target: number } | null;
};

type Ladder = { id: NonNullable<Badge['ladder']>; tiers: number[]; title: (n: number) => string; description: (n: number) => string };

const LADDERS: Ladder[] = [
  {
    id: 'matches',
    tiers: [1, 10, 25, 50, 100, 250, 500],
    title: (n) => (n === 1 ? 'First match' : `${n} matches`),
    description: (n) => (n === 1 ? 'Logged your first match' : `Went to ${n} matches`),
  },
  {
    id: 'grounds',
    tiers: [5, 10, 25, 50, 92, 100, 200],
    title: (n) => `${n} grounds`,
    description: (n) =>
      n === 92 ? 'Visited 92 grounds, as many as there are clubs in the top four English divisions' : `Visited ${n} different grounds`,
  },
  {
    id: 'countries',
    tiers: [2, 5, 10, 20],
    title: (n) => `${n} countries`,
    description: (n) => `Saw matches in ${n} countries`,
  },
  {
    id: 'goals',
    tiers: [50, 100, 250, 500, 1000],
    title: (n) => `${n} goals`,
    description: (n) => `Saw ${n} goals scored`,
  },
];

type OneOff = { id: string; title: string; description: string };

const ONE_OFFS: OneOff[] = [
  { id: 'goal-fest', title: 'Goal fest', description: 'Saw a match with 7 or more goals' },
  { id: 'goalless', title: 'Goalless', description: 'Sat through a 0–0' },
  { id: 'extra-time', title: 'Extra time', description: 'Saw a match go to extra time' },
  { id: 'shootout', title: 'Shootout', description: 'Saw a penalty shootout' },
  { id: 'abandoned', title: 'Called off', description: 'Was there when a match was abandoned' },
  { id: 'double-header', title: 'Double header', description: 'Went to two matches on the same day' },
  { id: 'regular', title: 'Regular', description: 'Went to the same ground 10 times' },
  { id: 'globetrotter', title: 'Globetrotter', description: 'Saw matches in 3 countries in one year' },
  { id: 'checked-in', title: 'Checked in', description: 'Checked in at a ground with your location' },
  { id: 'league-complete', title: 'Full set', description: 'Visited every ground in a league' },
];

const REGULAR_VISITS = 10;
const GOAL_FEST = 7;
const GLOBETROTTER_COUNTRIES = 3;

/**
 * Every badge, earned or not, in a stable order: ladders, then one-offs.
 * `rows` must already be the rows to show. `checklists` (optional) earns
 * "Full set".
 */
export function computeBadges(rows: readonly InsightRow[], checklists: readonly Checklist[] = []): Badge[] {
  const counted = byDate(rows.filter(counts));
  const earnedOneOff = new Map<string, BadgeDate>();
  const ladderEarned = new Map<string, BadgeDate>();
  const totals = { matches: 0, grounds: 0, countries: 0, goals: 0 };

  const grounds = new Map<string, number>();
  const countries = new Set<string>();
  const countriesByYear = new Map<string, Set<string>>();
  const daysSeen = new Set<string>();

  const earn = (id: string, row: InsightRow) => {
    if (!earnedOneOff.has(id)) earnedOneOff.set(id, { on: row.localDate, precision: row.datePrecision });
  };
  const climb = (ladder: Ladder, before: number, after: number, row: InsightRow) => {
    for (const tier of ladder.tiers) {
      if (before < tier && after >= tier) ladderEarned.set(`${ladder.id}-${tier}`, { on: row.localDate, precision: row.datePrecision });
    }
  };
  const ladder = (id: Ladder['id']) => LADDERS.find((l) => l.id === id)!;

  for (const row of counted) {
    const before = { ...totals };

    totals.matches++;
    const visits = (grounds.get(row.groundId) ?? 0) + 1;
    grounds.set(row.groundId, visits);
    totals.grounds = grounds.size;
    countries.add(row.ground.countryCode);
    totals.countries = countries.size;
    if (row.status !== 'pending') totals.goals += goalsIn(row.score);

    for (const l of LADDERS) climb(l, before[l.id], totals[l.id], row);

    if (visits >= REGULAR_VISITS) earn('regular', row);
    if (row.checkedIn) earn('checked-in', row);
    if (row.status === 'abandoned') earn('abandoned', row);

    const year = row.localDate.slice(0, 4);
    const inYear = countriesByYear.get(year) ?? new Set<string>();
    inYear.add(row.ground.countryCode);
    countriesByYear.set(year, inYear);
    if (inYear.size >= GLOBETROTTER_COUNTRIES) earn('globetrotter', row);

    if (row.datePrecision === 'day') {
      if (daysSeen.has(row.localDate)) earn('double-header', row);
      daysSeen.add(row.localDate);
    }

    if (row.status !== 'played' || !row.score?.rt) continue;
    if (goalsIn(row.score) >= GOAL_FEST) earn('goal-fest', row);
    const final = finalScore(row.score)!;
    if (resultOf(row) === 'draw' && final[0] === 0) earn('goalless', row);
    if (row.score.et) earn('extra-time', row);
    if (row.score.pen) earn('shootout', row);
  }

  const complete = checklists
    .map((c) => c.completedOn)
    .filter((d): d is BadgeDate => d !== null)
    .sort((a, b) => a.on.localeCompare(b.on))[0];
  if (complete) earnedOneOff.set('league-complete', complete);

  const badges: Badge[] = [];
  for (const id of ['matches', 'grounds', 'countries', 'goals'] as const) {
    const l = ladder(id);
    for (const tier of l.tiers) {
      const earned = ladderEarned.get(`${id}-${tier}`) ?? null;
      badges.push({
        id: `${id}-${tier}`,
        title: l.title(tier),
        description: l.description(tier),
        ladder: id,
        earned,
        progress: earned ? null : { current: totals[id], target: tier },
      });
    }
  }
  for (const o of ONE_OFFS) {
    badges.push({ ...o, ladder: null, earned: earnedOneOff.get(o.id) ?? null, progress: null });
  }
  return badges;
}

/** What a page shows: every earned badge, the next locked step of each ladder, and the locked one-offs. */
export function visibleBadges(badges: readonly Badge[]): Badge[] {
  const nextShown = new Set<string>();
  return badges.filter((b) => {
    if (b.earned) return true;
    if (!b.ladder) return true;
    if (nextShown.has(b.ladder)) return false;
    nextShown.add(b.ladder);
    return true;
  });
}

export const earnedBadges = (badges: readonly Badge[]): Badge[] => badges.filter((b) => b.earned);
