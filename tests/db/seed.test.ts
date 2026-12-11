import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { eq } from 'drizzle-orm';
import { groundNames, teams, user } from '@/db/schema';
import { applyCatalog } from '@/db/seed/apply';
import { loadCatalog } from '@/db/seed/catalog';
import { createTestDb, type TestDb } from '../helpers/db';

const FIXTURE = 'tests/fixtures/seed';

let t: TestDb;
beforeAll(async () => {
  t = await createTestDb(); // already seeded once from FIXTURE
});
afterAll(async () => {
  await t.drop();
});

describe('seeding', () => {
  it('is repeatable: a second run changes nothing', async () => {
    const before = await t.db.select().from(groundNames).orderBy(groundNames.id);
    await applyCatalog(t.db, loadCatalog(FIXTURE));
    const after = await t.db.select().from(groundNames).orderBy(groundNames.id);
    expect(after).toEqual(before);
  });

  it('stores normalized names for search', async () => {
    const [row] = await t.db.select().from(groundNames).where(eq(groundNames.name, 'Estadio Alberto J. Armando'));
    expect(row?.normalizedName).toBe('estadio alberto j armando');
  });

  it('keeps a provider link made in the app when the CSV has none', async () => {
    await t.db.update(teams).set({ footballDataTeamId: 6000 }).where(eq(teams.id, 'cu-boca'));
    await applyCatalog(t.db, loadCatalog(FIXTURE));
    const [boca] = await t.db.select().from(teams).where(eq(teams.id, 'cu-boca'));
    expect(boca?.footballDataTeamId).toBe(6000);
  });

  it('never touches teams a user created', async () => {
    await t.db.insert(user).values({ id: 'user-1', name: 'Test', email: 'test@example.com' });
    await t.db.insert(teams).values({
      id: '7f1c2d4e-0000-4000-8000-000000000001',
      name: 'Dulwich Hamlet',
      countryCode: 'GB-ENG',
      kind: 'club',
      createdByUserId: 'user-1',
    });
    await applyCatalog(t.db, loadCatalog(FIXTURE));
    const rows = await t.db.select().from(teams).where(eq(teams.name, 'Dulwich Hamlet'));
    expect(rows).toHaveLength(1);
  });
});
