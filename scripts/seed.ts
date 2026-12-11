// Seeds the catalog from curated CSVs.
//
//   pnpm db:seed                          # data/seed/
//   pnpm db:seed --catalog tests/fixtures/seed
//
// The --test flag (test user for end-to-end tests) arrives with sign-in in
// build step 4.

import { parseArgs } from 'node:util';
import { Pool } from 'pg';
import { createDb } from '@/db/client';
import { applyCatalog } from '@/db/seed/apply';
import { CatalogError, loadCatalog } from '@/db/seed/catalog';

const { values } = parseArgs({
  options: { catalog: { type: 'string', default: 'data/seed' } },
});

const connectionString = process.env.DATABASE_URL_UNPOOLED ?? process.env.DATABASE_URL;
if (!connectionString) {
  console.error('DATABASE_URL_UNPOOLED or DATABASE_URL must be set.');
  process.exit(1);
}

const pool = new Pool({ connectionString, max: 1 });
try {
  const catalog = loadCatalog(values.catalog);
  const counts = await applyCatalog(createDb(pool), catalog);
  console.log(`Seeded from ${values.catalog}:`, counts);
} catch (error) {
  console.error(error instanceof CatalogError ? error.message : error);
  process.exitCode = 1;
} finally {
  await pool.end();
}
