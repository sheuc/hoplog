// Minimal, polite Wikidata API client for the catalog scripts.
//
// - Identifies itself with WIKIDATA_USER_AGENT if set (Wikimedia asks for a
//   name plus contact details, e.g. "hoplog-catalog/1.0 (you@example.com)").
// - Waits between requests and honours 429 Retry-After.
// - Caches every response under data/wikidata/cache/, so reruns are free.

import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const API = 'https://www.wikidata.org/w/api.php';
const CACHE_DIR = 'data/wikidata/cache';
const MIN_INTERVAL_MS = 4_000;
const MAX_ATTEMPTS = 8;
const LANGUAGES = 'en|es|pt|de|it|fr|nl|tr';

const userAgent = process.env.WIKIDATA_USER_AGENT || 'seed-draft-script/0.1 (Node.js fetch)';
let lastRequestAt = 0;

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

async function getJson(params: Record<string, string>): Promise<unknown> {
  const url = `${API}?${new URLSearchParams({ format: 'json', ...params })}`;
  mkdirSync(CACHE_DIR, { recursive: true });
  const cacheFile = join(CACHE_DIR, `${createHash('sha256').update(url).digest('hex').slice(0, 24)}.json`);
  if (existsSync(cacheFile)) return JSON.parse(readFileSync(cacheFile, 'utf8'));

  for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt++) {
    const wait = lastRequestAt + MIN_INTERVAL_MS - Date.now();
    if (wait > 0) await sleep(wait);
    lastRequestAt = Date.now();

    const response = await fetch(url, { headers: { 'User-Agent': userAgent, Accept: 'application/json' } });
    if (response.ok) {
      const body = await response.json();
      writeFileSync(cacheFile, JSON.stringify(body));
      return body;
    }
    if (response.status === 429 || response.status >= 500) {
      const retryAfter = Number(response.headers.get('retry-after'));
      const delay = Number.isFinite(retryAfter) && retryAfter > 0 ? retryAfter * 1000 : Math.min(15_000 * attempt, 90_000);
      console.warn(`  Wikidata ${response.status}; waiting ${Math.round(delay / 1000)} s (attempt ${attempt})`);
      await sleep(delay);
      continue;
    }
    throw new Error(`Wikidata ${response.status} for ${url}`);
  }
  throw new Error(`Wikidata kept refusing ${url}`);
}

// --- Query service (SPARQL) ------------------------------------------------
// Much stricter limits than the API (1 query a minute during outages), so it
// is only used where the API can't answer, and every result is cached.

const SPARQL = 'https://query.wikidata.org/sparql';
const SPARQL_INTERVAL_MS = 65_000;
let lastSparqlAt = 0;

export async function sparql(query: string): Promise<Record<string, string>[]> {
  const url = `${SPARQL}?${new URLSearchParams({ query, format: 'json' })}`;
  mkdirSync(CACHE_DIR, { recursive: true });
  const cacheFile = join(CACHE_DIR, `sparql-${createHash('sha256').update(url).digest('hex').slice(0, 24)}.json`);
  if (!existsSync(cacheFile)) {
    for (let attempt = 1; ; attempt++) {
      const wait = lastSparqlAt + SPARQL_INTERVAL_MS - Date.now();
      if (wait > 0) await sleep(wait);
      lastSparqlAt = Date.now();
      const response = await fetch(url, { headers: { 'User-Agent': userAgent, Accept: 'application/sparql-results+json' } });
      if (response.ok) {
        writeFileSync(cacheFile, await response.text());
        break;
      }
      if (attempt >= 4 || (response.status !== 429 && response.status < 500)) {
        throw new Error(`Wikidata query service ${response.status}`);
      }
      console.warn(`  Query service ${response.status}; retrying in ~65 s`);
    }
  }
  const body = JSON.parse(readFileSync(cacheFile, 'utf8')) as {
    results: { bindings: Record<string, { value: string }>[] };
  };
  return body.results.bindings.map((b) =>
    Object.fromEntries(Object.entries(b).map(([k, v]) => [k, v.value.replace('http://www.wikidata.org/entity/', '')])),
  );
}

// --- Entity shapes (only the parts we read) --------------------------------

export type WdTime = { time: string; precision: number };
type Snak = { snaktype: string; datavalue?: { value: unknown } };
export type Statement = {
  mainsnak: Snak;
  rank: 'preferred' | 'normal' | 'deprecated';
  qualifiers?: Record<string, Snak[]>;
};
export type Entity = {
  id: string;
  labels?: Record<string, { value: string }>;
  aliases?: Record<string, { value: string }[]>;
  descriptions?: Record<string, { value: string }>;
  claims?: Record<string, Statement[]>;
  missing?: string;
};

export async function getEntities(ids: string[]): Promise<Map<string, Entity>> {
  const unique = [...new Set(ids)];
  const out = new Map<string, Entity>();
  for (let i = 0; i < unique.length; i += 50) {
    const batch = unique.slice(i, i + 50).sort();
    const body = (await getJson({
      action: 'wbgetentities',
      ids: batch.join('|'),
      props: 'labels|aliases|descriptions|claims',
      languages: LANGUAGES,
    })) as { entities: Record<string, Entity> };
    for (const [id, entity] of Object.entries(body.entities)) if (!entity.missing) out.set(id, entity);
  }
  return out;
}

export async function searchItems(query: string, limit = 5): Promise<{ id: string; label?: string; description?: string }[]> {
  const body = (await getJson({
    action: 'wbsearchentities',
    search: query,
    language: 'en',
    uselang: 'en',
    type: 'item',
    limit: String(limit),
  })) as { search?: { id: string; label?: string; description?: string }[] };
  return body.search ?? [];
}

// --- Reading helpers --------------------------------------------------------

export function label(entity: Entity | undefined, preferred = 'en'): string | undefined {
  if (!entity?.labels) return undefined;
  return entity.labels[preferred]?.value ?? Object.values(entity.labels)[0]?.value;
}

/** Statements for a property, best rank first, deprecated dropped. */
export function statements(entity: Entity | undefined, property: string): Statement[] {
  const all = entity?.claims?.[property] ?? [];
  const order = { preferred: 0, normal: 1, deprecated: 2 };
  return all.filter((s) => s.rank !== 'deprecated').sort((a, b) => order[a.rank] - order[b.rank]);
}

export function itemId(snak: Snak | undefined): string | undefined {
  const value = snak?.datavalue?.value as { id?: string } | undefined;
  return value?.id;
}

export function timeValue(snak: Snak | undefined): WdTime | undefined {
  const value = snak?.datavalue?.value as WdTime | undefined;
  return value?.time ? value : undefined;
}

export function stringValue(snak: Snak | undefined): string | undefined {
  const value = snak?.datavalue?.value;
  if (typeof value === 'string') return value;
  const text = (value as { text?: string } | undefined)?.text; // monolingual text
  return text;
}

export function coordinates(entity: Entity | undefined): { latitude: number; longitude: number } | undefined {
  const value = statements(entity, 'P625')[0]?.mainsnak.datavalue?.value as
    | { latitude: number; longitude: number }
    | undefined;
  return value ? { latitude: value.latitude, longitude: value.longitude } : undefined;
}

/**
 * A Wikidata time as YYYY-MM-DD. Year-only (precision 9) and month-only (10)
 * values become the first day of the period; `precise` says whether it was a day.
 */
export function toIsoDate(time: WdTime | undefined): { date: string; precise: boolean } | undefined {
  if (!time) return undefined;
  const match = /^([+-])(\d{4,})-(\d{2})-(\d{2})/.exec(time.time);
  if (!match || match[1] === '-') return undefined;
  const year = match[2]!.slice(-4);
  const month = time.precision >= 10 && match[3] !== '00' ? match[3]! : '01';
  const day = time.precision >= 11 && match[4] !== '00' ? match[4]! : '01';
  return { date: `${year}-${month}-${day}`, precise: time.precision >= 11 };
}

export function qualifierTime(statement: Statement, property: string) {
  return toIsoDate(timeValue(statement.qualifiers?.[property]?.[0]));
}
