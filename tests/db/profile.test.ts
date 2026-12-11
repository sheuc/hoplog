import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { eq } from 'drizzle-orm';
import type { Database } from '@/db/client';
import { user } from '@/db/schema';
import { createAttendance, setHidden } from '@/server/attendances';
import { createTestDb, type TestDb } from '../helpers/db';

const state = vi.hoisted(() => ({ db: undefined as Database | undefined, tags: [] as string[] }));
vi.mock('@/db/client', async (original) => ({
  ...(await original<typeof import('@/db/client')>()),
  getDb: () => state.db,
}));
vi.mock('next/cache', () => ({
  cacheLife: () => undefined,
  cacheTag: (tag: string) => state.tags.push(tag),
}));

const { buildPublicProfile, loadPublicProfile } = await import('@/server/profile');

let t: TestDb;
beforeAll(async () => {
  t = await createTestDb();
  state.db = t.db;
  await t.db.insert(user).values([
    { id: 'pub', name: 'Public Person', email: 'p@example.test', handle: 'public-person', profilePublic: true },
    { id: 'priv', name: 'Private Person', email: 'q@example.test', handle: 'private-person' },
  ]);
  const base = {
    homeTeamId: 'cu-inter',
    awayTeamId: 'cu-milan',
    groundId: 'cu-san-siro',
    groundSource: 'home_ground_history' as const,
    competitionId: 'ita-1',
    status: 'played' as const,
    source: 'manual' as const,
  };
  for (const userId of ['pub', 'priv']) {
    await createAttendance(t.db, userId, { ...base, localDate: '2023-10-22', score: { rt: [2, 1] }, notes: 'a private note' }, '2026-12-11');
  }
  const hidden = await createAttendance(t.db, 'pub', { ...base, localDate: '2024-04-22', score: { rt: [0, 0] } }, '2026-12-11');
  if ('ok' in hidden) await setHidden(t.db, 'pub', hidden.ok.id, true);
});
afterAll(async () => {
  await t.drop();
});

describe('buildPublicProfile', () => {
  it('is null for an unknown handle', async () => {
    expect(await buildPublicProfile(t.db, 'nobody')).toBeNull();
  });

  it('has no profile for a private user, but says who it is', async () => {
    expect(await buildPublicProfile(t.db, 'private-person')).toEqual({ userId: 'priv', profile: null });
  });

  it('shows the public user’s visible matches, never notes or hidden ones', async () => {
    const result = await buildPublicProfile(t.db, 'public-person');
    expect(result?.profile).toMatchObject({
      handle: 'public-person',
      displayName: 'Public Person',
      stats: { matches: 1, grounds: 1, goals: 3 },
      matches: [{ localDate: '2023-10-22', homeTeamName: 'Inter', competitionName: 'Serie A', groundName: 'Stadio Giuseppe Meazza' }],
      grounds: [{ id: 'cu-san-siro', city: 'Milan', countryCode: 'IT', visits: 1 }],
    });
    const text = JSON.stringify(result);
    expect(text).not.toContain('a private note');
    expect(text).not.toContain('2024-04-22');
    expect(text).not.toContain('example.test');
  });
});

describe('loadPublicProfile', () => {
  it('tags the cache with the handle and, once resolved, the user', async () => {
    state.tags = [];
    expect(await loadPublicProfile('public-person')).not.toBeNull();
    expect(state.tags).toEqual(['handle:public-person', 'profile:pub']);

    state.tags = [];
    expect(await loadPublicProfile('private-person')).toBeNull();
    expect(state.tags).toEqual(['handle:private-person', 'profile:priv']);

    state.tags = [];
    expect(await loadPublicProfile('nobody')).toBeNull();
    expect(state.tags).toEqual(['handle:nobody']);
  });

  it('follows the user turning private', async () => {
    await t.db.update(user).set({ profilePublic: false }).where(eq(user.id, 'pub'));
    expect(await loadPublicProfile('public-person')).toBeNull();
  });
});
