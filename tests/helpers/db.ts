// Each database test file gets its own database, cloned from `template_test`
// (migrated and seeded once by tests/setup/db-global.ts).

import { randomUUID } from 'node:crypto';
import { Client, Pool } from 'pg';
import { createDb, type Database } from '@/db/client';

export const TEMPLATE_DB = 'template_test';

export function adminUrl(): string {
  return process.env.TEST_DATABASE_URL ?? 'postgres://postgres:postgres@localhost:5432/postgres';
}

export function urlFor(database: string): string {
  const url = new URL(adminUrl());
  url.pathname = `/${database}`;
  return url.toString();
}

export async function withAdmin<T>(run: (client: Client) => Promise<T>): Promise<T> {
  const client = new Client({ connectionString: adminUrl() });
  await client.connect();
  try {
    return await run(client);
  } finally {
    await client.end();
  }
}

export type TestDb = { db: Database; pool: Pool; drop: () => Promise<void> };

export async function createTestDb(): Promise<TestDb> {
  const name = `t_${randomUUID().replaceAll('-', '').slice(0, 16)}`;
  await withAdmin((c) => c.query(`CREATE DATABASE ${name} TEMPLATE ${TEMPLATE_DB}`));
  const pool = new Pool({ connectionString: urlFor(name), max: 2 });
  return {
    db: createDb(pool),
    pool,
    drop: async () => {
      await pool.end();
      await withAdmin((c) => c.query(`DROP DATABASE IF EXISTS ${name} WITH (FORCE)`));
    },
  };
}

/** Postgres error code (e.g. 23505 unique, 23514 check, 23P01 exclusion). */
export function pgErrorCode(error: unknown): string | undefined {
  let current: unknown = error;
  while (current && typeof current === 'object') {
    const code = (current as { code?: unknown }).code;
    if (typeof code === 'string' && /^[0-9A-Z]{5}$/.test(code)) return code;
    current = (current as { cause?: unknown }).cause;
  }
  return undefined;
}

/** Runs `query` and returns the Postgres error code it fails with. */
export async function failureCode(query: Promise<unknown>): Promise<string | undefined> {
  try {
    await query;
  } catch (error) {
    return pgErrorCode(error) ?? 'unknown-error';
  }
  return undefined;
}
