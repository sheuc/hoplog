// Teams and grounds created by users, and linking provider teams.

import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { eq } from 'drizzle-orm';
import { grounds, teams, user } from '@/db/schema';
import { createGround, createTeam, linkProviderTeam, myEntities, teamVisible } from '@/server/catalog';
import { createTestDb, type TestDb } from '../helpers/db';

let t: TestDb;
beforeAll(async () => {
  t = await createTestDb();
  await t.db.insert(user).values([
    { id: 'u1', name: 'One', email: 'one@example.test' },
    { id: 'u2', name: 'Two', email: 'two@example.test' },
  ]);
});
afterAll(async () => {
  await t.drop();
});

describe('createGround', () => {
  it('works out the time zone from the coordinates', async () => {
    const ground = await createGround(t.db, 'u1', {
      name: 'Estádio da Luz',
      latitude: 38.7527,
      longitude: -9.1847,
      city: 'Lisbon',
      countryCode: 'PT',
    });
    expect(ground).toMatchObject({ timeZone: 'Europe/Lisbon', search: ['estadio da luz'] });
    const [row] = await t.db.select().from(grounds).where(eq(grounds.id, ground.id));
    expect(row?.createdByUserId).toBe('u1');
  });

  it('rejects coordinates off the globe', async () => {
    await expect(
      createGround(t.db, 'u1', { name: 'Nowhere', latitude: 91, longitude: 0, countryCode: 'GB' }),
    ).rejects.toThrow();
  });
});

describe('myEntities', () => {
  it('returns only the user’s own, in catalog.json shape', async () => {
    await createTeam(t.db, 'u2', { name: 'Clapton CFC', countryCode: 'GB-ENG' });
    const mine = await myEntities(t.db, 'u1', '2026-12-11');
    expect(mine.teams).toEqual([]);
    expect(mine.grounds.map((g) => g.name)).toEqual(['Estádio da Luz']);
    const theirs = await myEntities(t.db, 'u2', '2026-12-11');
    expect(theirs.teams).toMatchObject([{ name: 'Clapton CFC', search: ['clapton cfc'], footballDataTeamId: null }]);
  });

  it('teamVisible sees catalog teams and the user’s own only', async () => {
    const [own] = (await myEntities(t.db, 'u2', '2026-12-11')).teams;
    expect(await teamVisible(t.db, 'u1', 'cu-boca')).toBe(true);
    expect(await teamVisible(t.db, 'u2', own!.id)).toBe(true);
    expect(await teamVisible(t.db, 'u1', own!.id)).toBe(false);
  });
});

describe('linkProviderTeam', () => {
  it('links an unlinked team once', async () => {
    const result = await linkProviderTeam(t.db, 'u1', 1234, 'cu-boca');
    expect('ok' in result && result.ok.footballDataTeamId).toBe(1234);
    expect('ok' in (await linkProviderTeam(t.db, 'u1', 1234, 'cu-boca'))).toBe(true); // same link again is fine
  });

  it('refuses a provider ID that belongs to another team', async () => {
    const result = await linkProviderTeam(t.db, 'u1', 73, 'cu-river'); // 73 is Tottenham
    expect('conflict' in result && result.conflict).toContain('Tottenham Hotspur');
    const [river] = await t.db.select().from(teams).where(eq(teams.id, 'cu-river'));
    expect(river?.footballDataTeamId).toBeNull();
  });

  it('refuses to replace a team’s existing provider ID', async () => {
    expect('conflict' in (await linkProviderTeam(t.db, 'u1', 9999, 'cu-tottenham'))).toBe(true);
  });

  it('can’t link another user’s team', async () => {
    const [own] = (await myEntities(t.db, 'u2', '2026-12-11')).teams;
    expect(await linkProviderTeam(t.db, 'u1', 4321, own!.id)).toEqual({ notFound: true });
  });
});
