import 'server-only';
import { drizzle, type NodePgDatabase } from 'drizzle-orm/node-postgres';
import { Pool } from 'pg';
import * as schema from './schema';

export type Database = NodePgDatabase<typeof schema>;

/** Builds a Drizzle client on a pool. Tests and scripts pass their own pool. */
export function createDb(pool: Pool): Database {
  return drizzle(pool, { schema, casing: 'snake_case' });
}

let shared: { pool: Pool; db: Database } | undefined;

/** The app's database, created on first use from DATABASE_URL. */
export function getDb(): Database {
  if (!shared) {
    const connectionString = process.env.DATABASE_URL;
    if (!connectionString) throw new Error('DATABASE_URL is not set.');
    // Small pool: serverless functions each hold their own.
    const pool = new Pool({ connectionString, max: 3 });
    shared = { pool, db: createDb(pool) };
  }
  return shared.db;
}

/** An open transaction from `db.transaction(...)`. */
export type Transaction = Parameters<Parameters<Database['transaction']>[0]>[0];

/** Anything queries can run on: the database or a transaction. */
export type Queryable = Database | Transaction;
