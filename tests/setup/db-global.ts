// Runs once before the database tests: builds `template_test` with every
// migration applied and the small test catalog seeded.

import { migrate } from 'drizzle-orm/node-postgres/migrator';
import { Pool } from 'pg';
import { createDb } from '@/db/client';
import { applyCatalog } from '@/db/seed/apply';
import { loadCatalog } from '@/db/seed/catalog';
import { TEMPLATE_DB, urlFor, withAdmin } from '../helpers/db';

export default async function setup() {
  await withAdmin(async (c) => {
    await c.query(`DROP DATABASE IF EXISTS ${TEMPLATE_DB} WITH (FORCE)`);
    await c.query(`CREATE DATABASE ${TEMPLATE_DB}`);
  });

  const pool = new Pool({ connectionString: urlFor(TEMPLATE_DB), max: 1 });
  try {
    const db = createDb(pool);
    await migrate(db, { migrationsFolder: 'drizzle' });
    await applyCatalog(db, loadCatalog('tests/fixtures/seed'));
  } finally {
    // Postgres can't clone a template while anything is connected to it.
    await pool.end();
  }
}
