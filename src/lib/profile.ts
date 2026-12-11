// What a profile shows, worked out from logged matches. Pure: the server's
// public profile and demo mode both use it. Never carries notes, email or
// kickoff times.

import { computeStats, type Stats } from './stats';
import type { Attendance, AttendanceStatus, DatePrecision, Score } from './types';

export type ProfileMatch = {
  id: string;
  localDate: string;
  datePrecision: DatePrecision;
  homeTeamName: string;
  awayTeamName: string;
  status: AttendanceStatus;
  score: Score | null;
  competitionName: string | null;
  stageLabel: string | null;
  groundId: string;
  groundName: string;
};

export type ProfileGround = {
  id: string;
  /** The copied name from the most recent visit. */
  name: string;
  city: string | null;
  countryCode: string;
  latitude: number;
  longitude: number;
  visits: number;
  firstVisit: string;
  firstVisitPrecision: DatePrecision;
};

export type ProfileSummary = {
  stats: Stats;
  /** Newest first. */
  matches: ProfileMatch[];
  /** Most visited first, then by first visit. */
  grounds: ProfileGround[];
};

export type PublicProfile = ProfileSummary & { handle: string; displayName: string };

/** A logged match with what the profile needs about its ground and competition. */
export type ProfileRow = Pick<
  Attendance,
  | 'id'
  | 'localDate'
  | 'datePrecision'
  | 'homeTeamName'
  | 'awayTeamName'
  | 'status'
  | 'score'
  | 'stageLabel'
  | 'groundId'
  | 'groundName'
  | 'hidden'
  | 'createdAt'
> & {
  competitionName: string | null;
  ground: { city: string | null; countryCode: string; latitude: number; longitude: number };
};

const COUNTS_AS_VISIT: ReadonlySet<AttendanceStatus> = new Set(['played', 'abandoned', 'pending']);

export function summarizeProfile(rows: readonly ProfileRow[], view: 'private' | 'public'): ProfileSummary {
  const shown = rows
    .filter((r) => view === 'private' || !r.hidden)
    .toSorted((a, b) => a.localDate.localeCompare(b.localDate) || a.createdAt.localeCompare(b.createdAt));

  const grounds = new Map<string, ProfileGround>();
  for (const r of shown) {
    if (!COUNTS_AS_VISIT.has(r.status)) continue;
    const seen = grounds.get(r.groundId);
    if (seen) {
      seen.visits += 1;
      seen.name = r.groundName; // oldest first, so the latest visit's name wins
    } else {
      grounds.set(r.groundId, {
        id: r.groundId,
        name: r.groundName,
        ...r.ground,
        visits: 1,
        firstVisit: r.localDate,
        firstVisitPrecision: r.datePrecision,
      });
    }
  }

  return {
    stats: computeStats(shown, { view }),
    matches: shown
      .map((r) => ({
        id: r.id,
        localDate: r.localDate,
        datePrecision: r.datePrecision,
        homeTeamName: r.homeTeamName,
        awayTeamName: r.awayTeamName,
        status: r.status,
        score: r.score,
        competitionName: r.competitionName,
        stageLabel: r.stageLabel,
        groundId: r.groundId,
        groundName: r.groundName,
      }))
      .reverse(),
    grounds: [...grounds.values()].sort((a, b) => b.visits - a.visits || a.firstVisit.localeCompare(b.firstVisit)),
  };
}
