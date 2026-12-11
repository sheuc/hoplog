// Reads and checks the curated catalog CSVs (data/seed/ or a test folder).
// Checks run before any database write, so a bad row is reported with its
// file and line instead of as a constraint error.

import 'server-only';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { parse } from 'csv-parse/sync';
import { z } from 'zod';

export const CATALOG_FILES = {
  competitions: 'competitions.csv',
  teams: 'teams.csv',
  teamAliases: 'team-aliases.csv',
  grounds: 'grounds.csv',
  groundNames: 'ground-names.csv',
  teamHomeGrounds: 'team-home-grounds.csv',
  competitionTeams: 'competition-teams.csv',
} as const;

const CATALOG_ID = /^(wd-Q[1-9]\d*|cu-[a-z0-9]+(-[a-z0-9]+)*)$/;
const COMPETITION_ID = /^[a-z]{3}-[a-z0-9]+$/;
const COUNTRY_CODE = /^([A-Z]{2}|GB-(ENG|SCT|WLS|NIR))$/;
const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

const blankToNull = (value: unknown) => (value === '' ? null : value);
const optional = <T extends z.ZodType>(schema: T) => z.preprocess(blankToNull, schema.nullable());

const isoDate = z
  .string()
  .regex(ISO_DATE, 'must be YYYY-MM-DD')
  .refine((value) => !Number.isNaN(Date.parse(`${value}T00:00:00Z`)) && new Date(`${value}T00:00:00Z`).toISOString().startsWith(value), 'not a real date');

const timeZone = z.string().refine((zone) => {
  try {
    new Intl.DateTimeFormat('en', { timeZone: zone });
    return zone.includes('/');
  } catch {
    return false;
  }
}, 'not an IANA time zone');

const qid = z.string().regex(/^Q[1-9]\d*$/, 'must look like Q12345');

const competitionRow = z.object({
  id: z.string().regex(COMPETITION_ID, 'must look like eng-1'),
  name: z.string().min(1),
  country_code: z.string().regex(COUNTRY_CODE),
  type: z.enum(['league', 'cup', 'continental', 'international', 'friendly']),
  tier: optional(z.coerce.number().int().min(1).max(20)),
  time_zone: timeZone,
  football_data_code: optional(z.string().regex(/^[A-Z0-9]{2,4}$/)),
  wikidata_qid: optional(qid),
});

const teamRow = z.object({
  id: z.string().regex(CATALOG_ID, 'must be wd-Q… or cu-…'),
  name: z.string().min(1),
  short_name: optional(z.string().min(1)),
  country_code: z.string().regex(COUNTRY_CODE),
  kind: z.enum(['club', 'national']),
  wikidata_qid: optional(qid),
  football_data_team_id: optional(z.coerce.number().int().positive()),
});

const teamAliasRow = z.object({
  team_id: z.string().min(1),
  alias: z.string().min(1),
});

const groundRow = z.object({
  id: z.string().regex(CATALOG_ID, 'must be wd-Q… or cu-…'),
  latitude: z.coerce.number().min(-90).max(90),
  longitude: z.coerce.number().min(-180).max(180),
  city: optional(z.string().min(1)),
  country_code: z.string().regex(COUNTRY_CODE),
  time_zone: timeZone,
  opened_on: optional(isoDate),
  closed_on: optional(isoDate),
  wikidata_qid: optional(qid),
});

const groundNameRow = z.object({
  ground_id: z.string().min(1),
  name: z.string().min(1),
  valid_from: optional(isoDate),
  valid_to: optional(isoDate),
  is_alias: z.enum(['true', 'false']).transform((value) => value === 'true'),
});

const teamHomeGroundRow = z.object({
  team_id: z.string().min(1),
  ground_id: z.string().min(1),
  valid_from: optional(isoDate),
  valid_to: optional(isoDate),
});

const competitionTeamRow = z.object({
  competition_id: z.string().min(1),
  team_id: z.string().min(1),
  season: z.string().regex(/^\d{4}(–\d{2})?$/, 'must look like 2026–27 or 2026'),
});

/** A parsed row plus where it came from, for error messages. */
export type Located<T> = T & { readonly line: number };

export type Catalog = {
  competitions: Located<z.infer<typeof competitionRow>>[];
  teams: Located<z.infer<typeof teamRow>>[];
  teamAliases: Located<z.infer<typeof teamAliasRow>>[];
  grounds: Located<z.infer<typeof groundRow>>[];
  groundNames: Located<z.infer<typeof groundNameRow>>[];
  teamHomeGrounds: Located<z.infer<typeof teamHomeGroundRow>>[];
  competitionTeams: Located<z.infer<typeof competitionTeamRow>>[];
};

export class CatalogError extends Error {
  constructor(readonly problems: string[]) {
    super(`The catalog has ${problems.length} problem(s):\n  ${problems.join('\n  ')}`);
    this.name = 'CatalogError';
  }
}

function readCsv<T extends z.ZodType>(
  dir: string,
  file: string,
  schema: T,
  problems: string[],
): Located<z.infer<T>>[] {
  const records: Record<string, string>[] = parse(readFileSync(join(dir, file), 'utf8'), {
    columns: true,
    skip_empty_lines: true,
    trim: true,
    bom: true,
  });
  const rows: Located<z.infer<T>>[] = [];
  records.forEach((record, index) => {
    const line = index + 2; // header is line 1
    const result = schema.safeParse(record);
    if (result.success) {
      rows.push({ ...(result.data as object), line } as Located<z.infer<T>>);
    } else {
      for (const issue of result.error.issues) {
        problems.push(`${file}:${line} ${issue.path.join('.')}: ${issue.message}`);
      }
    }
  });
  return rows;
}

type DateRange = { valid_from: string | null; valid_to: string | null };

/** Half-open [from, to) ranges with open ends; ISO dates compare as strings. */
export function rangesOverlap(a: DateRange, b: DateRange): boolean {
  const aFrom = a.valid_from ?? '0000-01-01';
  const aTo = a.valid_to ?? '9999-12-31';
  const bFrom = b.valid_from ?? '0000-01-01';
  const bTo = b.valid_to ?? '9999-12-31';
  return aFrom < bTo && bFrom < aTo;
}

function findOverlaps<T extends DateRange & { line: number }>(
  rows: T[],
  key: (row: T) => string,
  file: string,
  what: string,
  problems: string[],
) {
  const groups = Map.groupBy(rows, key);
  for (const [groupKey, group] of groups) {
    for (let i = 0; i < group.length; i++) {
      for (let j = i + 1; j < group.length; j++) {
        const a = group[i]!;
        const b = group[j]!;
        if (rangesOverlap(a, b)) {
          problems.push(`${file}:${a.line} and line ${b.line}: overlapping ${what} for ${groupKey}`);
        }
      }
    }
  }
}

function checkRange(row: DateRange & { line: number }, file: string, problems: string[]) {
  if (row.valid_from && row.valid_to && row.valid_from >= row.valid_to) {
    problems.push(`${file}:${row.line} valid_from must be before valid_to`);
  }
}

function checkDuplicateIds(rows: { id: string; line: number }[], file: string, problems: string[]) {
  const seen = new Map<string, number>();
  for (const row of rows) {
    const first = seen.get(row.id);
    if (first !== undefined) problems.push(`${file}:${row.line} duplicate id ${row.id} (first on line ${first})`);
    else seen.set(row.id, row.line);
  }
}

function checkQidMatchesId(rows: { id: string; wikidata_qid: string | null; line: number }[], file: string, problems: string[]) {
  for (const row of rows) {
    if (row.id.startsWith('wd-') && row.id !== `wd-${row.wikidata_qid}`) {
      problems.push(`${file}:${row.line} id ${row.id} must match wikidata_qid ${row.wikidata_qid ?? '(empty)'}`);
    }
  }
}

function checkUnique<T extends { line: number }>(rows: T[], value: (row: T) => unknown, file: string, column: string, problems: string[]) {
  const seen = new Map<unknown, number>();
  for (const row of rows) {
    const v = value(row);
    if (v === null || v === undefined) continue;
    const first = seen.get(v);
    if (first !== undefined) problems.push(`${file}:${row.line} duplicate ${column} ${String(v)} (first on line ${first})`);
    else seen.set(v, row.line);
  }
}

/** Every rule that can be checked without a database. */
export function validateCatalog(catalog: Catalog): string[] {
  const problems: string[] = [];
  const f = CATALOG_FILES;

  checkDuplicateIds(catalog.competitions, f.competitions, problems);
  checkDuplicateIds(catalog.teams, f.teams, problems);
  checkDuplicateIds(catalog.grounds, f.grounds, problems);
  checkQidMatchesId(catalog.teams, f.teams, problems);
  checkQidMatchesId(catalog.grounds, f.grounds, problems);
  checkUnique(catalog.competitions, (r) => r.football_data_code, f.competitions, 'football_data_code', problems);
  checkUnique(catalog.teams, (r) => r.football_data_team_id, f.teams, 'football_data_team_id', problems);
  checkUnique(catalog.teams, (r) => r.wikidata_qid, f.teams, 'wikidata_qid', problems);
  checkUnique(catalog.grounds, (r) => r.wikidata_qid, f.grounds, 'wikidata_qid', problems);

  const teamIds = new Set(catalog.teams.map((t) => t.id));
  const groundIds = new Set(catalog.grounds.map((g) => g.id));

  for (const ground of catalog.grounds) {
    if (ground.opened_on && ground.closed_on && ground.opened_on >= ground.closed_on) {
      problems.push(`${f.grounds}:${ground.line} opened_on must be before closed_on`);
    }
  }
  for (const alias of catalog.teamAliases) {
    if (!teamIds.has(alias.team_id)) problems.push(`${f.teamAliases}:${alias.line} unknown team ${alias.team_id}`);
  }
  for (const name of catalog.groundNames) {
    if (!groundIds.has(name.ground_id)) problems.push(`${f.groundNames}:${name.line} unknown ground ${name.ground_id}`);
    checkRange(name, f.groundNames, problems);
  }
  for (const home of catalog.teamHomeGrounds) {
    if (!teamIds.has(home.team_id)) problems.push(`${f.teamHomeGrounds}:${home.line} unknown team ${home.team_id}`);
    if (!groundIds.has(home.ground_id)) problems.push(`${f.teamHomeGrounds}:${home.line} unknown ground ${home.ground_id}`);
    checkRange(home, f.teamHomeGrounds, problems);
  }

  const competitionIds = new Set(catalog.competitions.map((c) => c.id));
  const members = new Set<string>();
  for (const member of catalog.competitionTeams) {
    if (!competitionIds.has(member.competition_id)) {
      problems.push(`${f.competitionTeams}:${member.line} unknown competition ${member.competition_id}`);
    }
    if (!teamIds.has(member.team_id)) problems.push(`${f.competitionTeams}:${member.line} unknown team ${member.team_id}`);
    const key = `${member.competition_id}|${member.team_id}`;
    if (members.has(key)) problems.push(`${f.competitionTeams}:${member.line} duplicate team ${member.team_id} in ${member.competition_id}`);
    members.add(key);
  }

  const groundsWithOfficialName = new Set(catalog.groundNames.filter((n) => !n.is_alias).map((n) => n.ground_id));
  for (const ground of catalog.grounds) {
    if (!groundsWithOfficialName.has(ground.id)) {
      problems.push(`${f.grounds}:${ground.line} ground ${ground.id} has no official (non-alias) name`);
    }
  }

  findOverlaps(
    catalog.groundNames.filter((n) => !n.is_alias),
    (n) => n.ground_id,
    f.groundNames,
    'official names',
    problems,
  );
  findOverlaps(catalog.teamHomeGrounds, (h) => h.team_id, f.teamHomeGrounds, 'home grounds', problems);

  return problems;
}

/** Reads every catalog file in `dir` and throws CatalogError listing all problems. */
export function loadCatalog(dir: string): Catalog {
  const problems: string[] = [];
  const f = CATALOG_FILES;
  const catalog: Catalog = {
    competitions: readCsv(dir, f.competitions, competitionRow, problems),
    teams: readCsv(dir, f.teams, teamRow, problems),
    teamAliases: readCsv(dir, f.teamAliases, teamAliasRow, problems),
    grounds: readCsv(dir, f.grounds, groundRow, problems),
    groundNames: readCsv(dir, f.groundNames, groundNameRow, problems),
    teamHomeGrounds: readCsv(dir, f.teamHomeGrounds, teamHomeGroundRow, problems),
    competitionTeams: readCsv(dir, f.competitionTeams, competitionTeamRow, problems),
  };
  problems.push(...validateCatalog(catalog));
  if (problems.length > 0) throw new CatalogError(problems);
  return catalog;
}
