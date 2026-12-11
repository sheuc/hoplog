// Seeds the catalog from curated CSVs.
//
//   pnpm db:seed                               # data/seed/
//   pnpm db:seed --catalog tests/fixtures/seed
//   pnpm db:seed:test                          # data/seed/ plus the e2e test user
//
// The test user can only sign in while E2E_TEST_AUTH=1 and not on Vercel.

import { parseArgs } from 'node:util';
import { hashPassword } from 'better-auth/crypto';
import { Pool } from 'pg';
import { createDb, type Database } from '@/db/client';
import { eq } from 'drizzle-orm';
import { account, attendances, collections, grounds, teams, user, wishlistGrounds } from '@/db/schema';
import { applyCatalog } from '@/db/seed/apply';
import { CatalogError, loadCatalog } from '@/db/seed/catalog';

const E2E_USER = { id: 'e2e-user', email: 'e2e@example.test', name: 'E2E User', handle: 'e2e-user' };

const { values } = parseArgs({
  options: {
    catalog: { type: 'string', default: 'data/seed' },
    test: { type: 'boolean', default: false },
  },
});

const connectionString = process.env.DATABASE_URL_UNPOOLED ?? process.env.DATABASE_URL;
if (!connectionString) {
  console.error('DATABASE_URL_UNPOOLED or DATABASE_URL must be set.');
  process.exit(1);
}
if (values.test && process.env.VERCEL) {
  console.error('Refusing to create the test user on Vercel.');
  process.exit(1);
}

async function seedTestUser(db: Database) {
  // Must match tests/e2e/credentials.ts.
  const password = process.env.E2E_TEST_PASSWORD || 'e2e-password-not-a-secret';
  const hash = await hashPassword(password);
  await db
    .insert(user)
    .values({ ...E2E_USER, emailVerified: true })
    .onConflictDoUpdate({
      target: user.id,
      set: {
        email: E2E_USER.email,
        name: E2E_USER.name,
        handle: E2E_USER.handle,
        profilePublic: false,
        homeLatitude: null,
        homeLongitude: null,
        homeTeamId: null,
        homeCity: null,
      },
    });
  // Start every end-to-end run from an empty log.
  await db.delete(attendances).where(eq(attendances.userId, E2E_USER.id));
  await db.delete(wishlistGrounds).where(eq(wishlistGrounds.userId, E2E_USER.id));
  await db.delete(collections).where(eq(collections.userId, E2E_USER.id));
  await db.delete(teams).where(eq(teams.createdByUserId, E2E_USER.id));
  await db.delete(grounds).where(eq(grounds.createdByUserId, E2E_USER.id));
  await db
    .insert(account)
    .values({ id: 'e2e-account', accountId: E2E_USER.id, providerId: 'credential', userId: E2E_USER.id, password: hash })
    .onConflictDoUpdate({ target: account.id, set: { password: hash } });
}

const pool = new Pool({ connectionString, max: 1 });
try {
  const db = createDb(pool);
  const counts = await applyCatalog(db, loadCatalog(values.catalog));
  console.log(`Seeded from ${values.catalog}:`, counts);
  if (values.test) {
    await seedTestUser(db);
    console.log(`Created test user ${E2E_USER.email} with an empty log.`);
  }
} catch (error) {
  console.error(error instanceof CatalogError ? error.message : error);
  process.exitCode = 1;
} finally {
  await pool.end();
}
