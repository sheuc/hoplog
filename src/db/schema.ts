// Database schema. See "Data model" in docs/designs/match-attendance-tracker.md.
//
// Columns are camelCase here and snake_case in Postgres (`casing: 'snake_case'`
// in the client and drizzle.config.ts). Dates are `date` columns read as
// strings (YYYY-MM-DD); ranges are half-open [validFrom, validTo), where a null
// validFrom means "since it opened (or unknown)" and a null validTo means
// "still current".
//
// The two EXCLUDE constraints (no overlapping official names per ground, no
// overlapping home grounds per team) can't be expressed in Drizzle; they live
// in the hand-written migration drizzle/0001_constraints.sql.

import { sql } from 'drizzle-orm';
import {
  type AnyPgColumn,
  boolean,
  check,
  date,
  doublePrecision,
  index,
  integer,
  pgEnum,
  pgTable,
  primaryKey,
  smallint,
  text,
  timestamp,
  uniqueIndex,
} from 'drizzle-orm/pg-core';

const createdAt = () => timestamp({ withTimezone: true }).notNull().defaultNow();
const updatedAt = () =>
  timestamp({ withTimezone: true })
    .notNull()
    .defaultNow()
    .$onUpdate(() => new Date());
const day = () => date({ mode: 'string' });

// ---------------------------------------------------------------------------
// Better Auth tables (user, session, account, verification). Field names match
// Better Auth's core schema; the four extra user fields are ours.
// ---------------------------------------------------------------------------

export const user = pgTable(
  'user',
  {
    id: text().primaryKey(),
    name: text().notNull(),
    email: text().notNull().unique(),
    emailVerified: boolean().notNull().default(false),
    image: text(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
    // Extra fields.
    githubId: text().unique(),
    handle: text().unique(),
    profilePublic: boolean().notNull().default(false),
    lastExportedAt: timestamp({ withTimezone: true }),
    /** Private, rounded to 2 decimal places (about 1 km). Only for distance stats. */
    homeLatitude: doublePrecision(),
    homeLongitude: doublePrecision(),
    /** Chosen by the user in settings; never worked out from their log. */
    homeTeamId: text().references((): AnyPgColumn => teams.id, { onDelete: 'set null' }),
    homeCity: text(),
  },
  (t) => [
    check('user_handle_format', sql`${t.handle} IS NULL OR ${t.handle} ~ '^[a-z0-9-]{3,30}$'`),
    check('user_public_needs_handle', sql`NOT ${t.profilePublic} OR ${t.handle} IS NOT NULL`),
    check(
      'user_home_location',
      sql`(${t.homeLatitude} IS NULL) = (${t.homeLongitude} IS NULL)
        AND coalesce(${t.homeLatitude} BETWEEN -90 AND 90, true)
        AND coalesce(${t.homeLongitude} BETWEEN -180 AND 180, true)`,
    ),
    check('user_home_city', sql`${t.homeCity} IS NULL OR char_length(${t.homeCity}) BETWEEN 1 AND 60`),
  ],
);

export const session = pgTable(
  'session',
  {
    id: text().primaryKey(),
    expiresAt: timestamp({ withTimezone: true }).notNull(),
    token: text().notNull().unique(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
    ipAddress: text(),
    userAgent: text(),
    userId: text()
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
  },
  (t) => [index().on(t.userId)],
);

export const account = pgTable(
  'account',
  {
    id: text().primaryKey(),
    accountId: text().notNull(),
    providerId: text().notNull(),
    userId: text()
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    accessToken: text(),
    refreshToken: text(),
    idToken: text(),
    accessTokenExpiresAt: timestamp({ withTimezone: true }),
    refreshTokenExpiresAt: timestamp({ withTimezone: true }),
    scope: text(),
    password: text(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [index().on(t.userId)],
);

export const verification = pgTable(
  'verification',
  {
    id: text().primaryKey(),
    identifier: text().notNull(),
    value: text().notNull(),
    expiresAt: timestamp({ withTimezone: true }).notNull(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [index().on(t.identifier)],
);

// ---------------------------------------------------------------------------
// Catalog
// ---------------------------------------------------------------------------

export const competitionType = pgEnum('competition_type', [
  'league',
  'cup',
  'continental',
  'international',
  'friendly',
]);

export const competitions = pgTable('competitions', {
  id: text().primaryKey(),
  name: text().notNull(),
  countryCode: text().notNull(),
  type: competitionType().notNull(),
  tier: smallint(),
  /** IANA zone used to work out a match's local date during lookup. */
  timeZone: text().notNull(),
  footballDataCode: text().unique(),
  wikidataQid: text().unique(),
});

export const teamKind = pgEnum('team_kind', ['club', 'national']);

export const teams = pgTable('teams', {
  id: text().primaryKey(),
  name: text().notNull(),
  shortName: text(),
  countryCode: text().notNull(),
  kind: teamKind().notNull(),
  wikidataQid: text().unique(),
  /** The only place a provider team ID is stored. */
  footballDataTeamId: integer().unique(),
  /** Null for catalog teams; set for teams a user created. */
  createdByUserId: text().references(() => user.id, { onDelete: 'cascade' }),
  createdAt: createdAt(),
});

/** A ground is a physical stadium: renames keep it, rebuilds make a new one. */
export const grounds = pgTable(
  'grounds',
  {
    id: text().primaryKey(),
    latitude: doublePrecision().notNull(),
    longitude: doublePrecision().notNull(),
    city: text(),
    countryCode: text().notNull(),
    timeZone: text().notNull(),
    openedOn: day(),
    closedOn: day(),
    wikidataQid: text().unique(),
    createdByUserId: text().references(() => user.id, { onDelete: 'cascade' }),
    createdAt: createdAt(),
  },
  (t) => [
    check('grounds_latitude', sql`${t.latitude} BETWEEN -90 AND 90`),
    check('grounds_longitude', sql`${t.longitude} BETWEEN -180 AND 180`),
    check(
      'grounds_open_before_close',
      sql`${t.openedOn} IS NULL OR ${t.closedOn} IS NULL OR ${t.openedOn} < ${t.closedOn}`,
    ),
  ],
);

export const groundNames = pgTable(
  'ground_names',
  {
    id: text().primaryKey(),
    groundId: text()
      .notNull()
      .references(() => grounds.id, { onDelete: 'cascade' }),
    name: text().notNull(),
    normalizedName: text().notNull(),
    validFrom: day(),
    validTo: day(),
    /** A nickname such as "La Bombonera". Aliases may overlap; official names may not. */
    isAlias: boolean().notNull().default(false),
  },
  (t) => [
    index().on(t.groundId),
    index().on(t.normalizedName),
    check(
      'ground_names_range',
      sql`${t.validFrom} IS NULL OR ${t.validTo} IS NULL OR ${t.validFrom} < ${t.validTo}`,
    ),
  ],
);

/**
 * A league's current teams, for the ground checklists. Replaced wholesale on
 * each seed from data/seed/competition-teams.csv.
 */
export const competitionTeams = pgTable(
  'competition_teams',
  {
    competitionId: text()
      .notNull()
      .references(() => competitions.id, { onDelete: 'cascade' }),
    teamId: text()
      .notNull()
      .references(() => teams.id, { onDelete: 'cascade' }),
    /** The season the list is for, as a label: "2026–27" or "2026". */
    season: text().notNull(),
  },
  (t) => [primaryKey({ columns: [t.competitionId, t.teamId] })],
);

/** Only suggests a ground; a logged match always stores its own. */
export const teamHomeGrounds = pgTable(
  'team_home_grounds',
  {
    id: text().primaryKey(),
    teamId: text()
      .notNull()
      .references(() => teams.id, { onDelete: 'cascade' }),
    groundId: text()
      .notNull()
      .references(() => grounds.id, { onDelete: 'restrict' }),
    validFrom: day(),
    validTo: day(),
  },
  (t) => [
    index().on(t.teamId),
    check(
      'team_home_grounds_range',
      sql`${t.validFrom} IS NULL OR ${t.validTo} IS NULL OR ${t.validFrom} < ${t.validTo}`,
    ),
  ],
);

// ---------------------------------------------------------------------------
// Attendances
// ---------------------------------------------------------------------------

export const datePrecision = pgEnum('date_precision', ['day', 'month', 'year']);

/** `awarded` means never played; a match played and then awarded stays `played`. */
export const attendanceStatus = pgEnum('attendance_status', [
  'pending',
  'played',
  'abandoned',
  'postponed',
  'cancelled',
  'awarded',
]);

export const attendanceSource = pgEnum('attendance_source', ['lookup', 'manual']);

export const groundSource = pgEnum('ground_source', ['home_ground_history', 'user']);

export const attendances = pgTable(
  'attendances',
  {
    id: text().primaryKey(),
    userId: text()
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    homeTeamId: text()
      .notNull()
      .references(() => teams.id, { onDelete: 'restrict' }),
    awayTeamId: text()
      .notNull()
      .references(() => teams.id, { onDelete: 'restrict' }),
    groundId: text()
      .notNull()
      .references(() => grounds.id, { onDelete: 'restrict' }),
    // Names as they were when logged; pages show these.
    homeTeamName: text().notNull(),
    awayTeamName: text().notNull(),
    groundName: text().notNull(),
    competitionId: text().references(() => competitions.id, { onDelete: 'restrict' }),
    stageLabel: text(),
    /** For an approximate date, the first day of the month or year. */
    localDate: day().notNull(),
    datePrecision: datePrecision().notNull().default('day'),
    kickoffUtc: timestamp({ withTimezone: true }),
    status: attendanceStatus().notNull(),
    // Score after 90 minutes (for `abandoned`, the score when it stopped).
    homeRt: smallint(),
    awayRt: smallint(),
    // Goals scored in extra time only.
    homeEt: smallint(),
    awayEt: smallint(),
    // Shootout kicks scored. Never counted as goals.
    homePen: smallint(),
    awayPen: smallint(),
    source: attendanceSource().notNull(),
    sourceMatchId: integer(),
    groundSource: groundSource().notNull(),
    hidden: boolean().notNull().default(false),
    /** Never shown publicly. */
    notes: text(),
    /** The user's 1–5 rating of the match. */
    rating: smallint(),
    /** The browser reported a position near the ground when the match was logged. Self-attested. */
    checkedIn: boolean().notNull().default(false),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    uniqueIndex('attendances_one_per_day')
      .on(t.userId, t.localDate, t.homeTeamId, t.awayTeamId)
      .where(sql`${t.datePrecision} = 'day'`),
    index().on(t.userId, t.localDate),
    check('attendances_distinct_teams', sql`${t.homeTeamId} <> ${t.awayTeamId}`),
    check(
      'attendances_scores_non_negative',
      sql`coalesce(${t.homeRt}, 0) >= 0 AND coalesce(${t.awayRt}, 0) >= 0
        AND coalesce(${t.homeEt}, 0) >= 0 AND coalesce(${t.awayEt}, 0) >= 0
        AND coalesce(${t.homePen}, 0) >= 0 AND coalesce(${t.awayPen}, 0) >= 0`,
    ),
    check(
      'attendances_score_pairs',
      sql`(${t.homeRt} IS NULL) = (${t.awayRt} IS NULL)
        AND (${t.homeEt} IS NULL) = (${t.awayEt} IS NULL)
        AND (${t.homePen} IS NULL) = (${t.awayPen} IS NULL)`,
    ),
    check(
      'attendances_scores_need_play',
      sql`${t.status} IN ('played', 'abandoned')
        OR (${t.homeRt} IS NULL AND ${t.homeEt} IS NULL AND ${t.homePen} IS NULL)`,
    ),
    check(
      'attendances_extra_scores_need_regular',
      sql`${t.homeRt} IS NOT NULL OR (${t.homeEt} IS NULL AND ${t.homePen} IS NULL)`,
    ),
    check('attendances_rating', sql`${t.rating} IS NULL OR ${t.rating} BETWEEN 1 AND 5`),
    check('attendances_check_in_needs_day', sql`NOT ${t.checkedIn} OR ${t.datePrecision} = 'day'`),
    check(
      'attendances_approximate_date_start',
      sql`(${t.datePrecision} <> 'month' OR extract(day FROM ${t.localDate}) = 1)
        AND (${t.datePrecision} <> 'year'
          OR (extract(day FROM ${t.localDate}) = 1 AND extract(month FROM ${t.localDate}) = 1))`,
    ),
  ],
);

// ---------------------------------------------------------------------------
// Wishlist
// ---------------------------------------------------------------------------

/** Grounds the user wants to visit. Private. A ground stays listed after a visit; pages tick it off. */
export const wishlistGrounds = pgTable(
  'wishlist_grounds',
  {
    userId: text()
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    groundId: text()
      .notNull()
      .references(() => grounds.id, { onDelete: 'cascade' }),
    createdAt: createdAt(),
  },
  (t) => [primaryKey({ columns: [t.userId, t.groundId] })],
);

// ---------------------------------------------------------------------------
// Collections
// ---------------------------------------------------------------------------

/** The user's own named ground lists, such as "London grounds". Private. */
export const collections = pgTable(
  'collections',
  {
    id: text().primaryKey(),
    userId: text()
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    name: text().notNull(),
    /** Optional: the date the user wants the list done by. */
    deadline: day(),
    createdAt: createdAt(),
  },
  (t) => [
    index('collections_user').on(t.userId),
    uniqueIndex('collections_user_name').on(t.userId, sql`lower(${t.name})`),
    check('collections_name_length', sql`char_length(${t.name}) BETWEEN 1 AND 60`),
  ],
);

export const collectionGrounds = pgTable(
  'collection_grounds',
  {
    collectionId: text()
      .notNull()
      .references(() => collections.id, { onDelete: 'cascade' }),
    groundId: text()
      .notNull()
      .references(() => grounds.id, { onDelete: 'cascade' }),
    createdAt: createdAt(),
  },
  (t) => [primaryKey({ columns: [t.collectionId, t.groundId] })],
);
