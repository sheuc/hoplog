// What a profile shows, worked out from logged matches. Pure: the server's
// public profile, the signed-in stats page and demo mode all use it. Never
// carries notes, email or kickoff times, and in the public view never a home
// location.

import { computeBadges, type Badge } from './badges';
import { computeChecklists, type Checklist, type ChecklistDef } from './checklists';
import type { LatLng } from './geo';
import { computeInsights, type InsightRow, type Insights } from './insights';
import { computeStats, type Stats } from './stats';
import type { AttendanceStatus, DatePrecision, Score } from './types';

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
  rating: number | null;
  checkedIn: boolean;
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
  insights: Insights;
  /** Every badge, earned or not; pages pick with visibleBadges. */
  badges: Badge[];
  checklists: Checklist[];
};

export type PublicProfile = ProfileSummary & { handle: string; displayName: string };

/** A logged match with what the profile needs about its ground and competition. */
export type ProfileRow = InsightRow & { stageLabel: string | null; hidden: boolean; createdAt: string };

export type SummaryOptions = {
  /** League checklists to tick off. */
  checklists?: readonly ChecklistDef[];
  /** Adds distance stats. Ignored in the public view: a home location is never shown. */
  home?: LatLng | null;
};

const COUNTS_AS_VISIT: ReadonlySet<AttendanceStatus> = new Set(['played', 'abandoned', 'pending']);

export function summarizeProfile(
  rows: readonly ProfileRow[],
  view: 'private' | 'public',
  options: SummaryOptions = {},
): ProfileSummary {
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

  const checklists = computeChecklists(options.checklists ?? [], shown);
  return {
    stats: computeStats(shown, { view }),
    insights: computeInsights(shown, { home: view === 'private' ? options.home : null }),
    badges: computeBadges(shown, checklists),
    checklists,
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
        rating: r.rating,
        checkedIn: r.checkedIn,
      }))
      .reverse(),
    grounds: [...grounds.values()].sort((a, b) => b.visits - a.visits || a.firstVisit.localeCompare(b.firstVisit)),
  };
}
