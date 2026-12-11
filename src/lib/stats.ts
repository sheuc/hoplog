// Stats, worked out when shown and never stored. Used by the server, the
// public profile and demo mode. See "Stats" in the design.

import type { AttendanceStatus, Score } from './types';

export type StatsRow = {
  status: AttendanceStatus;
  groundId: string;
  hidden: boolean;
  score: Score | null;
};

export type Stats = {
  /** Matches that count: played, abandoned and pending. */
  matches: number;
  /** Distinct grounds among those matches. */
  grounds: number;
  /** Regular time plus extra time; shootout kicks are never goals. */
  goals: number;
  /** Logged before the result was known. */
  pending: number;
  /** Played or abandoned, but the score wasn't entered. */
  unknownScore: number;
};

const COUNTS_AS_MATCH: ReadonlySet<AttendanceStatus> = new Set(['played', 'abandoned', 'pending']);

export function computeStats(rows: readonly StatsRow[], options: { view: 'private' | 'public' }): Stats {
  const grounds = new Set<string>();
  const stats: Stats = { matches: 0, grounds: 0, goals: 0, pending: 0, unknownScore: 0 };

  for (const row of rows) {
    if (options.view === 'public' && row.hidden) continue;
    if (!COUNTS_AS_MATCH.has(row.status)) continue;

    stats.matches++;
    grounds.add(row.groundId);

    if (row.status === 'pending') {
      stats.pending++;
    } else if (!row.score?.rt) {
      stats.unknownScore++;
    } else {
      const { rt, et } = row.score;
      stats.goals += rt[0] + rt[1] + (et ? et[0] + et[1] : 0);
    }
  }

  stats.grounds = grounds.size;
  return stats;
}
