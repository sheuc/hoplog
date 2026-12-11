// Writes data/seed/competition-teams.csv: each league's current teams, from
// the Wikidata snapshot's participant lists. Separate from seed:draft so it can
// be re-run without overwriting hand edits to the other CSVs. The league
// ground checklists on /stats are built from this file.

import { readFileSync, writeFileSync } from 'node:fs';
import { parse } from 'csv-parse/sync';
import { normalizeName } from '@/lib/normalize';
import { LEAGUES } from './catalog/leagues';
import type { Snapshot } from './wikidata-snapshot';

const SNAPSHOT = 'data/wikidata/snapshot.json';
const OUT = 'data/seed/competition-teams.csv';

const snapshot = JSON.parse(readFileSync(SNAPSHOT, 'utf8')) as Snapshot;
const teams: { id: string; name: string; football_data_team_id: string }[] = parse(
  readFileSync('data/seed/teams.csv', 'utf8'),
  { columns: true, skip_empty_lines: true, bom: true },
);
const byId = new Set(teams.map((t) => t.id));
const byProvider = new Map(teams.filter((t) => t.football_data_team_id).map((t) => [Number(t.football_data_team_id), t.id]));
const byName = new Map(teams.map((t) => [normalizeName(t.name), t.id]));

/** "2026–27 Premier League" → "2026–27"; "2026 Major League Soccer season" → "2026". */
export function seasonOf(label: string): string {
  return /\d{4}(–\d{2})?/.exec(label)?.[0] ?? label;
}

const rows: string[][] = [];
const missing: string[] = [];
for (const league of snapshot.leagues) {
  const config = LEAGUES.find((l) => l.id === league.config.id);
  const season = seasonOf(config?.season ?? league.config.season);
  const seen = new Set<string>();
  for (const t of league.teams) {
    const entity = t.qid ? snapshot.entities[t.qid] : undefined;
    const name = entity?.labels?.en?.value ?? t.provider?.name ?? '';
    const candidates = [
      t.qid ? `wd-${t.qid}` : null,
      t.provider ? byProvider.get(t.provider.id) : null,
      `cu-${normalizeName(name).replace(/ /g, '-')}`,
      byName.get(normalizeName(name)),
    ];
    const id = candidates.find((c): c is string => !!c && byId.has(c));
    if (!id) {
      missing.push(`${league.config.id}: ${name || t.qid}`);
      continue;
    }
    if (seen.has(id)) continue;
    seen.add(id);
    rows.push([league.config.id, id, season]);
  }
}

rows.sort((a, b) => a[0]!.localeCompare(b[0]!) || a[1]!.localeCompare(b[1]!));
writeFileSync(OUT, ['competition_id,team_id,season', ...rows.map((r) => r.join(','))].join('\n') + '\n');
console.log(`Wrote ${OUT}: ${rows.length} rows.`);
if (missing.length > 0) console.log(`Not in teams.csv (left out):\n  ${missing.join('\n  ')}`);
