// Types and validation shared by the server, the browser stores and demo mode.
// See "API contracts" in docs/designs/match-attendance-tracker.md.

import { z } from 'zod';
import { addDays, isIsoDate } from './timezone';

export const ATTENDANCE_STATUSES = ['pending', 'played', 'abandoned', 'postponed', 'cancelled', 'awarded'] as const;
export type AttendanceStatus = (typeof ATTENDANCE_STATUSES)[number];

/** Statuses that may carry a score. */
export const SCORED_STATUSES: ReadonlySet<AttendanceStatus> = new Set(['played', 'abandoned']);

export const DATE_PRECISIONS = ['day', 'month', 'year'] as const;
export type DatePrecision = (typeof DATE_PRECISIONS)[number];

export const ATTENDANCE_SOURCES = ['lookup', 'manual'] as const;
export const GROUND_SOURCES = ['home_ground_history', 'user'] as const;
export type GroundSource = (typeof GROUND_SOURCES)[number];

const goals = z.number().int().min(0).max(99);
export const scorePairSchema = z.tuple([goals, goals]);
export type ScorePair = z.infer<typeof scorePairSchema>;

/** rt = after 90 minutes; et = goals in extra time only; pen = shootout kicks. */
export const scoreSchema = z
  .object({ rt: scorePairSchema.optional(), et: scorePairSchema.optional(), pen: scorePairSchema.optional() })
  .refine((s) => s.rt || (!s.et && !s.pen), { message: 'Extra time and penalties need a regular-time score' });
export type Score = z.infer<typeof scoreSchema>;

const isoDate = z.string().refine(isIsoDate, 'Must be a date as YYYY-MM-DD');
const id = z.string().min(1).max(100);

const attendanceInputBase = z.object({
  localDate: isoDate,
  datePrecision: z.enum(DATE_PRECISIONS).default('day'),
  kickoffUtc: z.iso.datetime().nullish(),
  homeTeamId: id,
  awayTeamId: id,
  groundId: id,
  groundSource: z.enum(GROUND_SOURCES),
  competitionId: id.nullish(),
  stageLabel: z.string().trim().min(1).max(80).nullish(),
  status: z.enum(ATTENDANCE_STATUSES),
  score: scoreSchema.nullish(),
  source: z.enum(ATTENDANCE_SOURCES),
  sourceMatchId: z.number().int().positive().nullish(),
  notes: z.string().max(2000).nullish(),
  /** The user's 1–5 rating of the match. */
  rating: z.number().int().min(1).max(5).nullish(),
  /** The browser put the user near the ground when logging. Self-attested. */
  checkedIn: z.boolean().optional(),
  confirmNearDuplicate: z.boolean().optional(),
});

/**
 * Validation for a new attendance. `today` is the server's UTC date; a match
 * can be at most one day after it (time zones ahead of UTC).
 */
export function attendanceInputSchema(today: string) {
  return attendanceInputBase.superRefine((input, ctx) => {
    if (input.homeTeamId === input.awayTeamId) {
      ctx.addIssue({ code: 'custom', path: ['awayTeamId'], message: 'A team can’t play itself' });
    }
    if (input.score && !SCORED_STATUSES.has(input.status)) {
      ctx.addIssue({ code: 'custom', path: ['score'], message: 'Only played or abandoned matches have a score' });
    }
    if (input.localDate > addDays(today, 1)) {
      ctx.addIssue({ code: 'custom', path: ['localDate'], message: 'The date is in the future' });
    }
    const [, month, day] = input.localDate.split('-');
    if (input.datePrecision === 'month' && day !== '01') {
      ctx.addIssue({ code: 'custom', path: ['localDate'], message: 'An approximate month is stored as the 1st' });
    }
    if (input.datePrecision === 'year' && (day !== '01' || month !== '01')) {
      ctx.addIssue({ code: 'custom', path: ['localDate'], message: 'An approximate year is stored as 1 January' });
    }
    if (input.checkedIn && input.datePrecision !== 'day') {
      ctx.addIssue({ code: 'custom', path: ['checkedIn'], message: 'Only a match with an exact date can be checked in' });
    }
    if (input.source === 'lookup' && !input.sourceMatchId) {
      ctx.addIssue({ code: 'custom', path: ['sourceMatchId'], message: 'A looked-up match needs its provider ID' });
    }
  });
}
export type AttendanceInput = z.input<typeof attendanceInputBase>;
export type ValidAttendanceInput = z.output<typeof attendanceInputBase>;

/** PATCH body: any part of AttendanceInput. Hidden is changed by a Server Action instead. */
export const attendancePatchSchema = attendanceInputBase.omit({ confirmNearDuplicate: true }).partial().strict();
export type AttendancePatch = z.input<typeof attendancePatchSchema>;

/** A validation problem as the API returns it. */
export type Issue = { path: (string | number)[]; message: string };

export function toIssues(error: z.ZodError): Issue[] {
  return error.issues.map((issue) => ({
    path: issue.path.filter((p): p is string | number => typeof p !== 'symbol'),
    message: issue.message,
  }));
}

/** ISO 3166-1 alpha-2, or ISO 3166-2 for UK nations (GB-ENG). */
const countryCode = z
  .string()
  .trim()
  .toUpperCase()
  .regex(/^[A-Z]{2}(-[A-Z0-9]{1,3})?$/, 'Use a country code such as GB-ENG, ES or BR');
const entityName = z.string().trim().min(2).max(100);

export const newTeamSchema = z.object({
  name: entityName,
  countryCode,
  kind: z.enum(['club', 'national']).default('club'),
});
export type NewTeam = z.input<typeof newTeamSchema>;

export const newGroundSchema = z.object({
  name: entityName,
  latitude: z.number().min(-90).max(90),
  longitude: z.number().min(-180).max(180),
  city: z.string().trim().min(1).max(100).nullish(),
  countryCode,
});
export type NewGround = z.input<typeof newGroundSchema>;

export const linkTeamSchema = z.object({
  footballDataTeamId: z.number().int().positive(),
  teamId: id,
});

/** A stored attendance as the API returns it. */
export type Attendance = {
  id: string;
  localDate: string;
  datePrecision: DatePrecision;
  kickoffUtc: string | null;
  homeTeamId: string;
  awayTeamId: string;
  groundId: string;
  homeTeamName: string;
  awayTeamName: string;
  groundName: string;
  groundSource: GroundSource;
  competitionId: string | null;
  stageLabel: string | null;
  status: AttendanceStatus;
  score: Score | null;
  source: 'lookup' | 'manual';
  sourceMatchId: number | null;
  hidden: boolean;
  notes: string | null;
  rating: number | null;
  checkedIn: boolean;
  createdAt: string;
  updatedAt: string;
};

export type CandidateTeam = {
  teamId: string | null;
  providerName: string;
  footballDataTeamId: number;
};

/** A match found by a lookup, before it is logged. */
export type Candidate = {
  providerMatchId: number;
  kickoffUtc: string;
  localDate: string;
  competitionId: string;
  status: AttendanceStatus;
  score: Score | null;
  home: CandidateTeam;
  away: CandidateTeam;
  suggestedGround: { groundId: string; groundName: string; groundSource: GroundSource } | null;
};

export const LOOKUP_FAILURES = ['timeout', 'rate_limited', 'not_available', 'http_error', 'bad_shape', 'offline'] as const;
export type LookupFailureType = (typeof LOOKUP_FAILURES)[number];
export type LookupFailure = { type: LookupFailureType; message: string };

export const LOOKUP_FAILURE_MESSAGES: Record<LookupFailureType, string> = {
  timeout: 'Lookup timed out, enter the match by hand',
  rate_limited: 'Too many lookups, try again in a minute or enter by hand',
  not_available: 'Automatic lookup isn’t available for this date, enter by hand',
  http_error: 'Lookup failed, enter by hand',
  bad_shape: 'Lookup failed, enter by hand',
  offline: 'No connection, enter by hand',
};

export type LookupResult = { candidates: Candidate[] } | { failure: LookupFailure };
