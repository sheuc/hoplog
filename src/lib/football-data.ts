// football-data.org v4: response shape, status mapping and score mapping.
// See "Provider integration" in the design and docs/decisions/0006.
// Pure: used by the server lookup, the demo builder and tests.

import { z } from 'zod';
import { localDateOf } from './timezone';
import type { AttendanceStatus, Score, ScorePair } from './types';

const nullableGoals = z.number().int().min(0).nullable();
const providerPair = z.object({ home: nullableGoals, away: nullableGoals });

const providerTeam = z.object({
  id: z.number().int().nullable(),
  name: z.string().nullable(),
  shortName: z.string().nullable().optional(),
});

export const providerMatchSchema = z.object({
  id: z.number().int(),
  utcDate: z.iso.datetime(),
  status: z.string(),
  competition: z.object({ code: z.string() }),
  homeTeam: providerTeam,
  awayTeam: providerTeam,
  score: z.object({
    duration: z.enum(['REGULAR', 'EXTRA_TIME', 'PENALTY_SHOOTOUT']).nullable().optional(),
    fullTime: providerPair,
    regularTime: providerPair.optional(),
    extraTime: providerPair.optional(),
    penalties: providerPair.optional(),
  }),
});
export type ProviderMatch = z.infer<typeof providerMatchSchema>;

export const providerMatchListSchema = z.object({ matches: z.array(providerMatchSchema) });

const STATUS_MAP: Readonly<Record<string, AttendanceStatus>> = {
  SCHEDULED: 'pending',
  TIMED: 'pending',
  IN_PLAY: 'pending',
  PAUSED: 'pending',
  EXTRA_TIME: 'pending',
  PENALTY_SHOOTOUT: 'pending',
  // Suspended matches can resume; the user marks them abandoned by hand.
  SUSPENDED: 'pending',
  FINISHED: 'played',
  POSTPONED: 'postponed',
  CANCELLED: 'cancelled',
  AWARDED: 'awarded',
};

/** The site status for a provider status, or null if the status is unknown. */
export function mapStatus(providerStatus: string): AttendanceStatus | null {
  return STATUS_MAP[providerStatus] ?? null;
}

type ProviderScore = ProviderMatch['score'];
type Pair = { home: number | null; away: number | null };

function known(pair: Pair | undefined): ScorePair | null {
  return pair && pair.home !== null && pair.away !== null ? [pair.home, pair.away] : null;
}

const minus = (a: ScorePair, b: ScorePair): ScorePair => [a[0] - b[0], a[1] - b[1]];

/**
 * Splits a provider score into regular time, extra time and shootout.
 * `fullTime` includes extra-time goals and shootout kicks, so regular time is
 * taken from `regularTime` when present and otherwise worked out by
 * subtraction. Returns null (score unknown) when the parts don't add up.
 */
export function mapScore(score: ProviderScore): Score | null {
  const full = known(score.fullTime);
  if (!full) return null;
  const duration = score.duration ?? 'REGULAR';
  const regular = known(score.regularTime);

  if (duration === 'REGULAR') return { rt: regular ?? full };

  const extra = known(score.extraTime);
  if (!extra) return null;

  if (duration === 'EXTRA_TIME') {
    const rt = regular ?? minus(full, extra);
    return rt[0] >= 0 && rt[1] >= 0 ? { rt, et: extra } : null;
  }

  const pen = known(score.penalties);
  if (!pen) return null;
  const rt = regular ?? minus(minus(full, extra), pen);
  return rt[0] >= 0 && rt[1] >= 0 ? { rt, et: extra, pen } : null;
}

export type CandidateBase = {
  providerMatchId: number;
  kickoffUtc: string;
  localDate: string;
  competitionCode: string;
  status: AttendanceStatus;
  score: Score | null;
  home: { providerName: string; footballDataTeamId: number };
  away: { providerName: string; footballDataTeamId: number };
};

/**
 * Everything about a candidate except team and ground resolution, which need
 * the database. Returns null for a match with an unknown status or missing
 * teams; the caller treats that as `bad_shape`.
 */
export function toCandidateBase(match: ProviderMatch, timeZone: string): CandidateBase | null {
  const status = mapStatus(match.status);
  if (!status) return null;
  const { homeTeam, awayTeam } = match;
  if (homeTeam.id === null || awayTeam.id === null || !homeTeam.name || !awayTeam.name) return null;
  return {
    providerMatchId: match.id,
    kickoffUtc: match.utcDate,
    localDate: localDateOf(match.utcDate, timeZone),
    competitionCode: match.competition.code,
    status,
    score: status === 'played' ? mapScore(match.score) : null,
    home: { providerName: homeTeam.name, footballDataTeamId: homeTeam.id },
    away: { providerName: awayTeam.name, footballDataTeamId: awayTeam.id },
  };
}
