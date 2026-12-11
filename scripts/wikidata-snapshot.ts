// Step 1 of 2 for the catalog: gathers raw data into data/wikidata/snapshot.json
// (git-ignored). Run on a developer machine, then `pnpm seed:draft`.
//
//   pnpm wikidata:snapshot
//
// Sources:
// - Wikidata (CC0): each league's current season item lists its teams
//   (P1923); teams give home venues (P115, with start/end qualifiers);
//   venues give coordinates, opening dates and names.
// - football-data.org (needs FOOTBALL_DATA_API_KEY): current teams and their
//   provider IDs for the 9 covered leagues. Cached in .local-fixtures/, never
//   committed.

import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { normalizeName } from '@/lib/normalize';
import { LEAGUES, type LeagueConfig } from './catalog/leagues';
import { type Entity, getEntities, itemId, label, searchItems, sparql, statements } from './catalog/wikidata';

const PROVIDER_CACHE = '.local-fixtures/provider-teams';
const OUT = 'data/wikidata/snapshot.json';

/** P31 values accepted as "this is a football club". */
const CLUB_TYPES = new Set(['Q476028', 'Q103229495', 'Q15944511', 'Q847017', 'Q4498974']);

type ProviderTeam = { id: number; name: string; shortName: string; tla: string; venue: string | null };

export type SnapshotTeam = {
  qid: string | null;
  provider: ProviderTeam | null;
};

export type SnapshotLeague = {
  config: LeagueConfig;
  seasonQid: string | null;
  teams: SnapshotTeam[];
};

export type Snapshot = {
  generatedAt: string;
  leagues: SnapshotLeague[];
  entities: Record<string, Entity>;
  problems: string[];
};

const problems: string[] = [];

/** League sizes in the 2026–27 (or 2026) season, for the review list. */
const EXPECTED_SIZE: Record<string, number> = { 'arg-1': 30, 'usa-1': 30, 'mex-1': 18, 'bel-1': 16, 'tur-1': 18 };
const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

// --- football-data.org --------------------------------------------------------

async function providerTeams(code: string): Promise<ProviderTeam[]> {
  mkdirSync(PROVIDER_CACHE, { recursive: true });
  const file = join(PROVIDER_CACHE, `${code}.json`);
  if (!existsSync(file)) {
    const key = process.env.FOOTBALL_DATA_API_KEY;
    if (!key) throw new Error('FOOTBALL_DATA_API_KEY is not set (needed once; responses are cached).');
    const base = process.env.FOOTBALL_DATA_BASE_URL || 'https://api.football-data.org';
    const response = await fetch(`${base}/v4/competitions/${code}/teams`, { headers: { 'X-Auth-Token': key } });
    if (!response.ok) throw new Error(`football-data.org ${response.status} for ${code}`);
    writeFileSync(file, JSON.stringify(await response.json()));
    await sleep(7_000); // free tier: 10 requests a minute
  }
  const body = JSON.parse(readFileSync(file, 'utf8')) as { teams: ProviderTeam[] };
  return body.teams.map(({ id, name, shortName, tla, venue }) => ({ id, name, shortName, tla, venue }));
}

// --- Name matching ----------------------------------------------------------------

const NOISE = new Set([
  'fc', 'cf', 'afc', 'sc', 'ac', 'fk', 'sk', 'sv', 'vfb', 'vfl', 'tsg', 'rc', 'cd', 'ca', 'sad', 'de', 'da', 'do',
  'futbol', 'football', 'club', 'calcio', 'ec', 'se', 'cr', 'bc', 'ss', 'us', 'as', 'f', 'c', 'the', 'and', 'kv',
  'krc', 'rsc', 'ssc', 'acf', 'uc', 'ud', 'sd', 'rcd', 'spor', 'kulubu', 'jk', 'bk', 'clube', 'esporte',
  '1', '1899', '1900', '1846', '1901', '1904', '1905', '1907', '1909', '1910', '1913', '04', '05', '96', '98',
]);

function tokens(name: string): Set<string> {
  return new Set(normalizeName(name).split(' ').filter((t) => t && !NOISE.has(t)));
}

function similarity(a: string, b: string): number {
  const ta = tokens(a);
  const tb = tokens(b);
  if (ta.size === 0 || tb.size === 0) return 0;
  let shared = 0;
  for (const t of ta) if (tb.has(t)) shared++;
  // Divide by the larger set: "Espanyol Barcelona" vs "Barcelona" is 0.5, not 1.
  return shared / Math.max(ta.size, tb.size);
}

function entityNames(entity: Entity): string[] {
  const names = Object.values(entity.labels ?? {}).map((l) => l.value);
  for (const list of Object.values(entity.aliases ?? {})) names.push(...list.map((a) => a.value));
  return names;
}

function bestScore(provider: ProviderTeam, entity: Entity): number {
  let best = 0;
  for (const providerName of [provider.name, provider.shortName]) {
    for (const name of entityNames(entity)) best = Math.max(best, similarity(providerName, name));
  }
  return best;
}

function isClub(entity: Entity | undefined): boolean {
  return statements(entity, 'P31').some((s) => CLUB_TYPES.has(itemId(s.mainsnak) ?? ''));
}

// --- Main ---------------------------------------------------------------------------

async function findSeason(league: LeagueConfig): Promise<string | null> {
  const results = await searchItems(league.season, 7);
  const wanted = league.season.replace(/[–-]/g, '-').toLowerCase();
  const exact = results.find((r) => (r.label ?? '').replace(/[–-]/g, '-').toLowerCase() === wanted);
  const pick = exact ?? results.find((r) => /season/i.test(r.description ?? ''));
  if (!pick) problems.push(`${league.id}: no Wikidata item found for "${league.season}"`);
  else if (!exact) problems.push(`${league.id}: season matched loosely: ${pick.id} "${pick.label}"`);
  return pick?.id ?? null;
}

async function main() {
  const entities = new Map<string, Entity>();
  const remember = (map: Map<string, Entity>) => map.forEach((e, id) => entities.set(id, e));

  console.log('Finding current seasons…');
  const seasonQids = new Map<string, string | null>();
  for (const league of LEAGUES) seasonQids.set(league.id, await findSeason(league));
  const seasons = await getEntities([...seasonQids.values()].filter((q): q is string => !!q));

  const participants = new Map<string, string[]>();
  for (const league of LEAGUES) {
    const qid = seasonQids.get(league.id);
    const season = qid ? seasons.get(qid) : undefined;
    const ids = statements(season, 'P1923').map((s) => itemId(s.mainsnak)).filter((x): x is string => !!x);
    if (qid && ids.length === 0) problems.push(`${league.id}: season ${qid} lists no participants (P1923)`);
    participants.set(league.id, ids);
  }

  console.log('Fetching teams…');
  remember(await getEntities([...participants.values()].flat()));

  const leagues: SnapshotLeague[] = [];
  for (const league of LEAGUES) {
    const wdTeams = (participants.get(league.id) ?? []).filter((q) => entities.has(q));
    const teams: SnapshotTeam[] = [];

    if (!league.footballDataCode) {
      let qids = wdTeams;
      if (qids.length === 0) {
        // No season list: clubs whose league statement has no end date.
        // Relegated clubs whose statement was never closed slip in, so these
        // leagues always need a manual check against the real table.
        console.log(`Querying current members of ${league.id} (slow: 1 query a minute)…`);
        const rows = await sparql(`
          SELECT DISTINCT ?club WHERE {
            ?club p:P118 ?st . ?st ps:P118 wd:${league.wikidataQid} .
            FILTER NOT EXISTS { ?st pq:P582 ?end }
            FILTER NOT EXISTS { ?club wdt:P576 ?dissolved }
            ?club wdt:P31/wdt:P279* wd:Q476028 .
          }`);
        qids = rows.map((r) => r.club).filter((q): q is string => !!q);
        remember(await getEntities(qids));
        problems.push(`${league.id}: ${qids.length} clubs from open league statements (expected about ${EXPECTED_SIZE[league.id] ?? '?'}); check against the real table`);
      }
      for (const qid of qids) teams.push({ qid, provider: null });
      leagues.push({ config: league, seasonQid: seasonQids.get(league.id) ?? null, teams });
      continue;
    }

    console.log(`Matching ${league.id} with football-data.org…`);
    const unclaimed = new Set(wdTeams);
    const providers = await providerTeams(league.footballDataCode);
    // Assign globally, best pairs first, so "RCD Espanyol de Barcelona" can't
    // take FC Barcelona just because it was listed first.
    const pairs = providers
      .flatMap((p) => wdTeams.map((qid) => ({ p, qid, score: bestScore(p, entities.get(qid)!) })))
      .filter((x) => x.score >= 0.5)
      .sort((a, b) => b.score - a.score);
    const assigned = new Map<number, string>();
    for (const { p, qid } of pairs) {
      if (assigned.has(p.id) || !unclaimed.has(qid)) continue;
      assigned.set(p.id, qid);
      unclaimed.delete(qid);
    }
    for (const provider of providers) {
      const qid = assigned.get(provider.id);
      if (qid) {
        teams.push({ qid, provider });
        continue;
      }
      // Not among the season's participants: search Wikidata by name.
      const candidates = (await searchItems(provider.name, 5)).map((r) => r.id);
      const found = await getEntities(candidates);
      remember(found);
      const match = candidates.find((q) => isClub(found.get(q)) && bestScore(provider, found.get(q)!) >= 0.5);
      if (match) problems.push(`${league.id}: matched by name search, check the QID: ${provider.name} → ${match} "${label(found.get(match))}"`);
      else problems.push(`${league.id}: no Wikidata club for provider team ${provider.name} (${provider.id})`);
      teams.push({ qid: match ?? null, provider });
    }
    for (const qid of unclaimed) {
      problems.push(`${league.id}: season lists ${label(entities.get(qid))} (${qid}) but football-data.org doesn't`);
    }
    leagues.push({ config: league, seasonQid: seasonQids.get(league.id) ?? null, teams });
  }

  console.log('Fetching venues…');
  const teamQids = leagues.flatMap((l) => l.teams.map((t) => t.qid)).filter((q): q is string => !!q);
  const venueQids = teamQids.flatMap((q) => statements(entities.get(q), 'P115').map((s) => itemId(s.mainsnak)));
  remember(await getEntities(venueQids.filter((q): q is string => !!q)));

  console.log('Fetching places and countries…');
  const placeQids = new Set<string>();
  for (const q of [...teamQids, ...venueQids]) {
    const entity = q ? entities.get(q) : undefined;
    for (const p of ['P131', 'P17']) {
      const id = itemId(statements(entity, p)[0]?.mainsnak);
      if (id && !entities.has(id)) placeQids.add(id);
    }
  }
  remember(await getEntities([...placeQids]));

  const snapshot: Snapshot = {
    generatedAt: new Date().toISOString(),
    leagues,
    entities: Object.fromEntries(entities),
    problems,
  };
  mkdirSync('data/wikidata', { recursive: true });
  writeFileSync(OUT, JSON.stringify(snapshot));
  console.log(`Wrote ${OUT}: ${teamQids.length} teams, ${entities.size} entities, ${problems.length} problems.`);
  for (const p of problems) console.log(`  - ${p}`);
}

await main();
