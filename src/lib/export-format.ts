// The export file: a backup of one user's log that can be imported again,
// into this database or a fresh one. See "Export and import" in
// docs/designs/match-attendance-tracker.md.
//
// An attendance points at a team or ground either by `catalogId` or by
// `exportId` (one of the user's own, listed in `teams` / `grounds`). A catalog
// reference also carries what's needed to find the entity by name, or to
// recreate it, if the catalog no longer has that ID.

import { z } from 'zod';
import {
  ATTENDANCE_SOURCES,
  ATTENDANCE_STATUSES,
  DATE_PRECISIONS,
  GROUND_SOURCES,
  scoreSchema,
} from './types';
import { COLLECTION_GROUNDS_MAX, COLLECTION_NAME_MAX, COLLECTIONS_MAX } from './collections';
import { isIsoDate } from './timezone';

export const EXPORT_FORMAT = 'match-tracker-export';
export const EXPORT_VERSION = 1;

const id = z.string().min(1).max(100);
const name = z.string().trim().min(1).max(200);
const countryCode = z.string().min(2).max(10);
const latitude = z.number().min(-90).max(90);
const longitude = z.number().min(-180).max(180);
const teamKind = z.enum(['club', 'national']);

const teamDetails = { name, countryCode, kind: teamKind };
const groundDetails = { name, city: z.string().max(100).nullable(), countryCode, latitude, longitude };

export const exportTeamSchema = z.object({ exportId: id, ...teamDetails });
export const exportGroundSchema = z.object({ exportId: id, ...groundDetails });

const teamRefSchema = z.union([z.object({ catalogId: id, ...teamDetails }), z.object({ exportId: id })]);
const groundRefSchema = z.union([z.object({ catalogId: id, ...groundDetails }), z.object({ exportId: id })]);

export const exportAttendanceSchema = z.object({
  localDate: z.string(),
  datePrecision: z.enum(DATE_PRECISIONS),
  kickoffUtc: z.iso.datetime({ offset: true }).nullable(),
  home: teamRefSchema,
  away: teamRefSchema,
  ground: groundRefSchema,
  homeTeamName: name,
  awayTeamName: name,
  groundName: name,
  groundSource: z.enum(GROUND_SOURCES),
  competitionId: id.nullable(),
  stageLabel: z.string().max(80).nullable(),
  status: z.enum(ATTENDANCE_STATUSES),
  score: scoreSchema.nullable(),
  source: z.enum(ATTENDANCE_SOURCES),
  sourceMatchId: z.number().int().positive().nullable(),
  hidden: z.boolean(),
  notes: z.string().max(2000).nullable(),
  // Added after version 1 shipped; optional so older files still import.
  rating: z.number().int().min(1).max(5).nullable().default(null),
  checkedIn: z.boolean().default(false),
  createdAt: z.iso.datetime({ offset: true }),
});

export const exportFileSchema = z.object({
  format: z.literal(EXPORT_FORMAT),
  version: z.literal(EXPORT_VERSION),
  exportedAt: z.iso.datetime({ offset: true }),
  user: z.object({ displayName: z.string(), handle: z.string().nullable() }),
  teams: z.array(exportTeamSchema).max(10_000),
  grounds: z.array(exportGroundSchema).max(10_000),
  attendances: z.array(exportAttendanceSchema).max(20_000),
  /** Grounds on the wishlist. Optional: older files have none. */
  wishlist: z.array(groundRefSchema).max(10_000).default([]),
  /** The user's own ground lists. Optional: older files have none. */
  collections: z
    .array(
      z.object({
        name: z.string().trim().min(1).max(COLLECTION_NAME_MAX),
        deadline: z.string().refine(isIsoDate, 'Not a date').nullable(),
        grounds: z.array(groundRefSchema).max(COLLECTION_GROUNDS_MAX),
      }),
    )
    .max(COLLECTIONS_MAX)
    .default([]),
});

export type ExportFile = z.output<typeof exportFileSchema>;
export type ExportTeam = z.infer<typeof exportTeamSchema>;
export type ExportGround = z.infer<typeof exportGroundSchema>;
export type ExportAttendance = z.infer<typeof exportAttendanceSchema>;
export type TeamRef = z.infer<typeof teamRefSchema>;
export type GroundRef = z.infer<typeof groundRefSchema>;

export type ImportResult = { created: number; skipped: number; failed: { index: number; reason: string }[] };

/** "Last export N days ago", and whether it's overdue. Null `lastExportedAt` means never. */
export function exportReminder(
  lastExportedAt: string | null,
  now: Date,
  reminderDays: number,
): { text: string; overdue: boolean } {
  if (!lastExportedAt) return { text: 'You haven’t exported yet.', overdue: true };
  const days = Math.floor((now.getTime() - new Date(lastExportedAt).getTime()) / 86_400_000);
  const text = days <= 0 ? 'Last export today.' : days === 1 ? 'Last export 1 day ago.' : `Last export ${days} days ago.`;
  return { text, overdue: days > reminderDays };
}
