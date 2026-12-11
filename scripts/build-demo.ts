// Builds src/demo/candidates.json: the demo's lookup results, made by running
// the real lookup steps over the hand-written demo fixtures against a fresh
// database seeded from data/seed, so the IDs match catalog.json.
//
//   pnpm demo:build      # needs Postgres (TEST_DATABASE_URL, as for the tests)
//
// CI rebuilds it and fails if the committed file differs.

import { randomUUID } from 'node:crypto';
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { migrate } from 'drizzle-orm/node-postgres/migrator';
import { Client, Pool } from 'pg';
import { createDb } from '@/db/client';
import { applyCatalog } from '@/db/seed/apply';
import { loadCatalog } from '@/db/seed/catalog';
import type { Candidate } from '@/lib/types';
import { createFootballDataClient } from '@/server/football-data/client';
import { lookupDate } from '@/server/football-data/lookup';
import { handleMockRequest, type MockData } from './mock/football-data-mock';

const FIXTURES = 'tests/fixtures/football-data/demo';
const OUTPUT = 'src/demo/candidates.json';

const adminUrl = process.env.TEST_DATABASE_URL ?? 'postgres://postgres:postgres@localhost:5432/postgres';
const database = `demo_build_${randomUUID().replaceAll('-', '').slice(0, 12)}`;
const urlFor = (name: string) => Object.assign(new URL(adminUrl), { pathname: `/${name}` }).toString();

async function admin(sql: string) {
  const client = new Client({ connectionString: adminUrl });
  await client.connect();
  try {
    await client.query(sql);
  } finally {
    await client.end();
  }
}

const files = readdirSync(FIXTURES)
  .filter((f) => /^\d{4}-\d{2}-\d{2}\.json$/.test(f))
  .sort();
const dates = files.map((f) => f.slice(0, 10));
const data: MockData = {
  matches: files.flatMap((f) => (JSON.parse(readFileSync(`${FIXTURES}/${f}`, 'utf8')) as MockData).matches),
  updates: [],
};

// The provider is the mock's handler, called in-process.
const client = createFootballDataClient({
  baseUrl: 'http://demo.invalid',
  fetch: (async (input: string | URL | Request) => {
    const reply = handleMockRequest(new URL(String(input)), data);
    return new Response(reply.body, { status: reply.status, headers: { 'content-type': 'application/json' } });
  }) as typeof fetch,
});

await admin(`CREATE DATABASE ${database}`);
const pool = new Pool({ connectionString: urlFor(database), max: 1 });
try {
  const db = createDb(pool);
  await migrate(db, { migrationsFolder: 'drizzle' });
  await applyCatalog(db, loadCatalog('data/seed'));

  const candidates: Record<string, Candidate[]> = {};
  for (const date of dates) {
    const result = await lookupDate(db, client, 'demo-builder', date);
    if ('failure' in result) throw new Error(`Lookup for ${date} failed: ${result.failure.type}`);
    candidates[date] = result.candidates;
  }
  writeFileSync(OUTPUT, `${JSON.stringify({ version: 1, dates, candidates }, null, 2)}\n`);
  console.log(`Wrote ${OUTPUT}: ${dates.map((d) => `${d} (${candidates[d]!.length})`).join(', ')}.`);
} finally {
  await pool.end();
  await admin(`DROP DATABASE IF EXISTS ${database} WITH (FORCE)`);
}
