// Step 2 of 2 for the catalog: turns data/wikidata/snapshot.json into draft
// CSVs in data/seed/ plus data/seed/CURATION.md, the list of things a human
// should check. The author curates the CSVs by hand afterwards; re-running this
// script overwrites them, so run it only to start over.
//
//   pnpm seed:draft

import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import tzLookup from '@photostructure/tz-lookup';
import { CatalogError, loadCatalog, rangesOverlap } from '@/db/seed/catalog';
import { normalizeName } from '@/lib/normalize';
import {
  coordinates,
  type Entity,
  itemId,
  label,
  qualifierTime,
  type Statement,
  statements,
  stringValue,
  timeValue,
  toIsoDate,
} from './catalog/wikidata';
import type { Snapshot } from './wikidata-snapshot';

const SNAPSHOT = 'data/wikidata/snapshot.json';
const OUT_DIR = 'data/seed';

const snapshot = JSON.parse(readFileSync(SNAPSHOT, 'utf8')) as Snapshot;
const entities = new Map(Object.entries(snapshot.entities));
const entity = (qid: string | undefined) => (qid ? entities.get(qid) : undefined);

/** CURATION.md sections: heading → bullet lines. */
const review = new Map<string, string[]>();
const flag = (section: string, line: string) => {
  const list = review.get(section) ?? [];
  list.push(line);
  review.set(section, list);
};

// --- Helpers --------------------------------------------------------------------

const WELSH_PLACES = ['cardiff', 'swansea', 'wrexham', 'newport'];

function countryCode(e: Entity | undefined, fallback: string, placeName = ''): string {
  const country = entity(itemId(statements(e, 'P17')[0]?.mainsnak));
  const iso = stringValue(statements(country, 'P297')[0]?.mainsnak);
  if (!iso) return fallback;
  if (iso === 'GB') {
    return WELSH_PLACES.some((p) => normalizeName(placeName).includes(p)) ? 'GB-WLS' : fallback.startsWith('GB-') ? fallback : 'GB-ENG';
  }
  return iso;
}

/** "Arsenal F.C." → "Arsenal"; "Valencia CF" → "Valencia"; "FC Porto" stays. */
function cleanTeamName(name: string): string {
  return name.replace(/\s+(A\.?F\.?C\.?|F\.?C\.?|C\.?F\.?)$/u, '').trim();
}

function slug(name: string): string {
  return `cu-${normalizeName(name).replace(/ /g, '-')}`;
}

function csv(rows: (string | number | boolean | null | undefined)[][]): string {
  const cell = (v: string | number | boolean | null | undefined) => {
    const s = v === null || v === undefined ? '' : String(v);
    return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  return rows.map((r) => r.map(cell).join(',')).join('\n') + '\n';
}

type Range = { validFrom: string | null; validTo: string | null };
const overlap = (a: Range, b: Range) =>
  rangesOverlap({ valid_from: a.validFrom, valid_to: a.validTo }, { valid_from: b.validFrom, valid_to: b.validTo });

// --- Build rows -------------------------------------------------------------------

type TeamRow = { id: string; name: string; shortName: string | null; countryCode: string; qid: string | null; providerId: number | null };
type GroundRow = { id: string; latitude: number; longitude: number; city: string | null; countryCode: string; timeZone: string; openedOn: string | null; closedOn: string | null; qid: string };
type NameRow = { groundId: string; name: string; validFrom: string | null; validTo: string | null; isAlias: boolean };
type HomeRow = { teamId: string; groundId: string; validFrom: string | null; validTo: string | null };

const teams = new Map<string, TeamRow>();
const aliases = new Map<string, Set<string>>();
const grounds = new Map<string, GroundRow>();
const names: NameRow[] = [];
const homes: HomeRow[] = [];

function addAlias(teamId: string, alias: string | undefined, teamName: string) {
  if (!alias || normalizeName(alias) === normalizeName(teamName) || alias.length < 2) return;
  const set = aliases.get(teamId) ?? new Set();
  if (![...set].some((a) => normalizeName(a) === normalizeName(alias))) set.add(alias);
  aliases.set(teamId, set);
}

function buildGround(qid: string, teamCountry: string): GroundRow | undefined {
  if (grounds.has(`wd-${qid}`)) return grounds.get(`wd-${qid}`);
  const venue = entity(qid);
  const name = label(venue);
  const coords = coordinates(venue);
  if (!venue || !name || !coords) {
    flag('Grounds left out (no coordinates or no name)', `${name ?? qid} (${qid})`);
    return undefined;
  }
  const city = label(entity(itemId(statements(venue, 'P131')[0]?.mainsnak))) ?? null;
  const opened = toIsoDate(timeValue(statements(venue, 'P1619')[0]?.mainsnak))?.date ?? null;
  let closed =
    toIsoDate(timeValue(statements(venue, 'P3999')[0]?.mainsnak))?.date ??
    toIsoDate(timeValue(statements(venue, 'P576')[0]?.mainsnak))?.date ??
    null;
  if (opened && closed && opened >= closed) closed = null;

  const row: GroundRow = {
    id: `wd-${qid}`,
    latitude: Math.round(coords.latitude * 1e5) / 1e5,
    longitude: Math.round(coords.longitude * 1e5) / 1e5,
    city,
    countryCode: countryCode(venue, teamCountry, city ?? name),
    timeZone: tzLookup(coords.latitude, coords.longitude),
    openedOn: opened,
    closedOn: closed,
    qid,
  };
  grounds.set(row.id, row);
  buildGroundNames(row.id, venue, name);
  return row;
}

function buildGroundNames(groundId: string, venue: Entity, currentLabel: string) {
  // Dated official names (P1448 with start/end qualifiers) describe renames.
  const dated = statements(venue, 'P1448')
    .map((s) => ({
      name: stringValue(s.mainsnak),
      validFrom: qualifierTime(s, 'P580')?.date ?? null,
      validTo: qualifierTime(s, 'P582')?.date ?? null,
    }))
    .filter((n): n is { name: string; validFrom: string | null; validTo: string | null } => !!n.name && (!!n.validFrom || !!n.validTo));

  const usable =
    dated.length >= 2 &&
    dated.every((a, i) => dated.every((b, j) => i === j || !overlap(a, b))) &&
    dated.every((n) => !n.validFrom || !n.validTo || n.validFrom < n.validTo);

  const official = usable ? dated : [{ name: currentLabel, validFrom: null, validTo: null }];
  if (dated.length >= 2 && !usable) flag('Ground renames to check by hand (dated names overlap)', `${currentLabel} (${groundId})`);
  for (const n of official) names.push({ groundId, ...n, isAlias: false });

  const officialNorm = new Set(official.map((n) => normalizeName(n.name)));
  const extra = new Set<string>();
  for (const a of venue.aliases?.en ?? []) extra.add(a.value);
  for (const s of [...statements(venue, 'P1449'), ...statements(venue, 'P1448')]) {
    const v = stringValue(s.mainsnak);
    if (v) extra.add(v);
  }
  if (usable) extra.add(currentLabel);
  const seen = new Set(officialNorm);
  for (const alias of extra) {
    const norm = normalizeName(alias);
    if (!norm || seen.has(norm)) continue;
    seen.add(norm);
    names.push({ groundId, name: alias, validFrom: null, validTo: null, isAlias: true });
  }
}

function buildHomeGrounds(team: TeamRow, teamEntity: Entity | undefined, providerVenue: string | null) {
  type Candidate = { qid: string; validFrom: string | null; validTo: string | null; precise: boolean; preferred: boolean };
  const candidates: Candidate[] = statements(teamEntity, 'P115')
    .map((s: Statement) => {
      const from = qualifierTime(s, 'P580');
      const to = qualifierTime(s, 'P582');
      return {
        qid: itemId(s.mainsnak) ?? '',
        validFrom: from?.date ?? null,
        validTo: to?.date ?? null,
        precise: (from ? from.precise : true) && (to ? to.precise : true),
        preferred: s.rank === 'preferred',
      };
    })
    .filter((c) => c.qid && buildGround(c.qid, team.countryCode));

  if (candidates.length === 0) {
    flag('Teams with no home ground (add by hand)', `${team.name} (${team.id})${providerVenue ? ` — provider says "${providerVenue}"` : ''}`);
    return;
  }

  // Among undated entries, keep at most one: the preferred one, else the one
  // matching the provider's venue name, else the only one.
  const undated = candidates.filter((c) => !c.validFrom && !c.validTo);
  let keep = candidates.filter((c) => c.validFrom || c.validTo);
  if (undated.length > 0) {
    const byProvider = providerVenue
      ? undated.find((c) => grounds.get(`wd-${c.qid}`) && names.some((n) => n.groundId === `wd-${c.qid}` && normalizeName(n.name) === normalizeName(providerVenue)))
      : undefined;
    const chosen = undated.find((c) => c.preferred) ?? byProvider ?? (undated.length === 1 ? undated[0] : undefined);
    if (chosen) {
      // An undated entry next to dated ones is the current home: it starts when the last dated one ended.
      const lastEnd = keep.map((c) => c.validTo).filter((d): d is string => !!d).sort().at(-1) ?? null;
      keep.push({ ...chosen, validFrom: keep.length > 0 ? lastEnd : null });
    }
    const dropped = undated.filter((c) => c !== chosen);
    if (dropped.length > 0) {
      flag(
        'Teams with undated home grounds left out (add dates by hand)',
        `${team.name}: ${dropped.map((d) => label(entity(d.qid)) ?? d.qid).join(', ')}`,
      );
    }
  }

  keep = keep.sort((a, b) => (a.validFrom ?? '').localeCompare(b.validFrom ?? ''));
  for (let i = 0; i + 1 < keep.length; i++) {
    const a = keep[i]!;
    const b = keep[i + 1]!;
    if (overlap(a, b)) {
      a.validTo = b.validFrom;
      flag('Home-ground ranges trimmed to remove an overlap', `${team.name}: ${label(entity(a.qid))} now ends ${b.validFrom ?? '(open)'}`);
    }
  }
  for (const c of keep) {
    if (c.validFrom && c.validTo && c.validFrom >= c.validTo) {
      flag('Home-ground ranges dropped (empty after trimming)', `${team.name}: ${label(entity(c.qid))}`);
      continue;
    }
    if (!c.precise) flag('Home-ground dates known only to the year or month', `${team.name}: ${label(entity(c.qid))} ${c.validFrom ?? '…'} to ${c.validTo ?? 'now'}`);
    homes.push({ teamId: team.id, groundId: `wd-${c.qid}`, validFrom: c.validFrom, validTo: c.validTo });
  }
}

for (const p of snapshot.problems) flag('Snapshot problems', p);

for (const league of snapshot.leagues) {
  if (league.teams.length === 0) flag('Leagues with no teams (fill in by hand)', `${league.config.name} (${league.config.id})`);
  for (const t of league.teams) {
    const teamEntity = entity(t.qid ?? undefined);
    const rawName = label(teamEntity) ?? t.provider?.name ?? '';
    const name = cleanTeamName(rawName);
    const id = t.qid ? `wd-${t.qid}` : slug(name);
    if (teams.has(id)) continue;
    const row: TeamRow = {
      id,
      name,
      shortName: t.provider?.shortName && t.provider.shortName !== name ? t.provider.shortName : null,
      countryCode: countryCode(teamEntity, league.config.countryCode, name),
      qid: t.qid,
      providerId: t.provider?.id ?? null,
    };
    teams.set(id, row);
    for (const a of [rawName, t.provider?.name, t.provider?.shortName, t.provider?.tla, ...(teamEntity?.aliases?.en ?? []).map((x) => x.value)]) {
      addAlias(id, a, name);
    }
    buildHomeGrounds(row, teamEntity, t.provider?.venue ?? null);
  }
}

// --- Write --------------------------------------------------------------------------

mkdirSync(OUT_DIR, { recursive: true });
const byId = <T extends { id: string }>(a: T, b: T) => a.id.localeCompare(b.id);

writeFileSync(
  join(OUT_DIR, 'competitions.csv'),
  csv([
    ['id', 'name', 'country_code', 'type', 'tier', 'time_zone', 'football_data_code', 'wikidata_qid'],
    ...snapshot.leagues.map(({ config: c }) => [c.id, c.name, c.countryCode, 'league', c.tier, c.timeZone, c.footballDataCode, c.wikidataQid]),
  ]),
);
writeFileSync(
  join(OUT_DIR, 'teams.csv'),
  csv([
    ['id', 'name', 'short_name', 'country_code', 'kind', 'wikidata_qid', 'football_data_team_id'],
    ...[...teams.values()].sort(byId).map((t) => [t.id, t.name, t.shortName, t.countryCode, 'club', t.qid, t.providerId]),
  ]),
);
writeFileSync(
  join(OUT_DIR, 'team-aliases.csv'),
  csv([['team_id', 'alias'], ...[...aliases].sort(([a], [b]) => a.localeCompare(b)).flatMap(([id, set]) => [...set].sort().map((a) => [id, a]))]),
);
writeFileSync(
  join(OUT_DIR, 'grounds.csv'),
  csv([
    ['id', 'latitude', 'longitude', 'city', 'country_code', 'time_zone', 'opened_on', 'closed_on', 'wikidata_qid'],
    ...[...grounds.values()].sort(byId).map((g) => [g.id, g.latitude, g.longitude, g.city, g.countryCode, g.timeZone, g.openedOn, g.closedOn, g.qid]),
  ]),
);
writeFileSync(
  join(OUT_DIR, 'ground-names.csv'),
  csv([
    ['ground_id', 'name', 'valid_from', 'valid_to', 'is_alias'],
    ...names
      .sort((a, b) => a.groundId.localeCompare(b.groundId) || Number(a.isAlias) - Number(b.isAlias) || (a.validFrom ?? '').localeCompare(b.validFrom ?? ''))
      .map((n) => [n.groundId, n.name, n.validFrom, n.validTo, n.isAlias]),
  ]),
);
writeFileSync(
  join(OUT_DIR, 'team-home-grounds.csv'),
  csv([
    ['team_id', 'ground_id', 'valid_from', 'valid_to'],
    ...homes
      .sort((a, b) => a.teamId.localeCompare(b.teamId) || (a.validFrom ?? '').localeCompare(b.validFrom ?? ''))
      .map((h) => [h.teamId, h.groundId, h.validFrom, h.validTo]),
  ]),
);

// Validate with the same rules the seed uses.
try {
  loadCatalog(OUT_DIR);
} catch (error) {
  if (!(error instanceof CatalogError)) throw error;
  for (const p of error.problems) flag('Seed validation errors (must fix before seeding)', p);
}

const sections = [...review].map(([heading, lines]) => `## ${heading} (${lines.length})\n\n${lines.map((l) => `- [ ] ${l}`).join('\n')}\n`);
writeFileSync(
  join(OUT_DIR, 'CURATION.md'),
  `# Catalog review list\n\nGenerated by \`pnpm seed:draft\` from the Wikidata snapshot of ${snapshot.generatedAt.slice(0, 10)}.\n` +
    `Tick items off as you fix the CSVs. Everything else in the CSVs still deserves a skim: Wikidata's home-ground history is often incomplete.\n\n` +
    `Totals: ${teams.size} teams, ${grounds.size} grounds, ${names.length} ground names, ${homes.length} home-ground ranges.\n\n` +
    sections.join('\n'),
);
console.log(`Wrote ${OUT_DIR}: ${teams.size} teams, ${grounds.size} grounds, ${homes.length} home-ground ranges.`);
for (const [heading, lines] of review) console.log(`  ${heading}: ${lines.length}`);
