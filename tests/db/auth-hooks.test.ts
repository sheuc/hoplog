// The Better Auth hooks that keep everyone off the approved list out.

import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import type { Database } from '@/db/client';
import { user } from '@/db/schema';
import { createTestDb, type TestDb } from '../helpers/db';

const state = vi.hoisted(() => ({ db: undefined as Database | undefined }));
vi.mock('@/db/client', async (original) => ({
  ...(await original<typeof import('@/db/client')>()),
  getDb: () => state.db,
}));

let t: TestDb;
beforeAll(async () => {
  t = await createTestDb();
  state.db = t.db;
  vi.stubEnv('ALLOWED_GITHUB_IDS', '111');
  vi.stubEnv('E2E_TEST_AUTH', '');
  await t.db.insert(user).values([
    { id: 'approved', name: 'A', email: 'a@example.test', githubId: '111' },
    { id: 'removed', name: 'R', email: 'r@example.test', githubId: '222' },
  ]);
});
afterAll(async () => {
  vi.unstubAllEnvs();
  await t.drop();
});

type Hook = (row: Record<string, unknown>, context: null) => Promise<unknown>;

async function hooks() {
  const { getAuth } = await import('@/server/auth');
  const auth = getAuth();
  expect(getAuth()).toBe(auth); // created once
  const options = auth.options as unknown as {
    emailAndPassword: { enabled: boolean };
    databaseHooks: {
      user: { create: { before: Hook }; update: { before: Hook } };
      session: { create: { before: Hook } };
    };
    socialProviders: { github: { mapProfileToUser: (profile: Record<string, unknown>) => Record<string, unknown> } };
  };
  return options;
}

describe('approved list', () => {
  it('lets an approved GitHub account be created and refuses anyone else', async () => {
    const { databaseHooks } = await hooks();
    expect(await databaseHooks.user.create.before({ githubId: '111' }, null)).toBeUndefined();
    expect(await databaseHooks.user.create.before({ githubId: '222' }, null)).toBe(false);
    expect(await databaseHooks.user.create.before({ email: 'no-github@example.test' }, null)).toBe(false);
  });

  it('refuses a session for an account whose ID was removed from the list', async () => {
    const { databaseHooks } = await hooks();
    expect(await databaseHooks.session.create.before({ userId: 'approved' }, null)).toBeUndefined();
    expect(await databaseHooks.session.create.before({ userId: 'removed' }, null)).toBe(false);
    expect(await databaseHooks.session.create.before({ userId: 'nobody' }, null)).toBe(false);
  });

  it('keeps password sign-in off unless E2E_TEST_AUTH=1', async () => {
    expect((await hooks()).emailAndPassword.enabled).toBe(false);
  });

  it('passes the GitHub ID from the profile through Better Auth to the check', async () => {
    // Better Auth drops provider fields marked `input: false`; this runs its
    // real parsing, which the hook tests above skip.
    const { parseAdditionalUserInputFromProviderProfile } = await import('better-auth/db');
    const options = await hooks();
    const mapped = options.socialProviders.github.mapProfileToUser({ id: 111, login: 'someone' });
    const parsed = parseAdditionalUserInputFromProviderProfile(
      options as unknown as Parameters<typeof parseAdditionalUserInputFromProviderProfile>[0],
      mapped,
      'create',
    );
    expect(parsed).toMatchObject({ githubId: '111' });
    expect(await options.databaseHooks.user.create.before({ email: 'a@example.test', ...parsed }, null)).toBeUndefined();
  });

  it('refuses any later change to the GitHub ID', async () => {
    const { databaseHooks } = await hooks();
    expect(await databaseHooks.user.update.before({ githubId: '111' }, null)).toBe(false);
    expect(await databaseHooks.user.update.before({ name: 'New name' }, null)).toBeUndefined();
  });
});
