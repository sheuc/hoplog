// The Server Actions, run against a test database with the session and
// Next's cache functions replaced.

import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { eq } from 'drizzle-orm';
import type { Database } from '@/db/client';
import { teams, user } from '@/db/schema';
import type { SessionUser } from '@/server/require-user';
import { createTestDb, type TestDb } from '../helpers/db';

const state = vi.hoisted(() => ({
  db: undefined as Database | undefined,
  user: null as SessionUser | null,
  tags: [] as string[],
}));

vi.mock('@/db/client', async (original) => ({
  ...(await original<typeof import('@/db/client')>()),
  getDb: () => state.db,
}));
vi.mock('@/server/require-user', async (original) => {
  const actual = await original<typeof import('@/server/require-user')>();
  return {
    ...actual,
    requireUserForApi: async () => {
      if (!state.user) throw new actual.UnauthenticatedError();
      return state.user;
    },
  };
});
vi.mock('next/cache', () => ({
  revalidateTag: (tag: string) => state.tags.push(`revalidate ${tag}`),
  updateTag: (tag: string) => state.tags.push(`update ${tag}`),
}));

const {
  addToCollection,
  addToWishlist,
  createCollection,
  deleteCollection,
  importSheet,
  removeFromCollection,
  undoSheetImport,
  updateCollection,
  deleteAttendance,
  removeFromWishlist,
  setDisplayName,
  setHandle,
  setHidden,
  setHomeClub,
  setHomeLocation,
  setProfilePublic,
} = await import('@/server/actions');
const { loadHomeClub } = await import('@/server/home-club');
const { listCollections } = await import('@/server/collections');
const { loadProfileRows } = await import('@/server/insights');
const { wishlistGroundIds } = await import('@/server/wishlist');
const { createAttendance } = await import('@/server/attendances');

let t: TestDb;
const as = (id: string) => {
  state.user = { id, name: id, handle: null, profilePublic: false };
};

beforeAll(async () => {
  t = await createTestDb();
  state.db = t.db;
  await t.db.insert(user).values([
    { id: 'u1', name: 'One', email: 'one@example.test' },
    { id: 'u2', name: 'Two', email: 'two@example.test', handle: 'taken-handle' },
  ]);
});
afterAll(async () => {
  await t.drop();
});
beforeEach(() => {
  state.tags = [];
  as('u1');
});

async function logMatch(userId: string, localDate: string) {
  const result = await createAttendance(
    t.db,
    userId,
    {
      localDate,
      homeTeamId: 'cu-inter',
      awayTeamId: 'cu-milan',
      groundId: 'cu-san-siro',
      groundSource: 'home_ground_history',
      status: 'played',
      source: 'manual',
    },
    '2026-12-11',
  );
  if (!('ok' in result)) throw new Error('setup failed');
  return result.ok.id;
}

async function userRow(id: string) {
  const [row] = await t.db.select().from(user).where(eq(user.id, id));
  return row!;
}

describe('signed out', () => {
  it('every action asks the user to sign in', async () => {
    state.user = null;
    for (const result of [
      await setHidden('x', true),
      await deleteAttendance('x'),
      await setProfilePublic(true),
      await setHandle('someone'),
      await setDisplayName('Someone'),
    ]) {
      expect(result).toEqual({ error: expect.stringContaining('signed out') });
    }
  });
});

describe('setHidden and deleteAttendance', () => {
  it('hiding clears the profile through updateTag; showing expires it through revalidateTag', async () => {
    const id = await logMatch('u1', '2020-01-01');
    expect(await setHidden(id, true)).toEqual({ ok: true });
    expect(await setHidden(id, false)).toEqual({ ok: true });
    expect(state.tags).toEqual(['update profile:u1', 'revalidate profile:u1']);
  });

  it('can’t touch another user’s match', async () => {
    const id = await logMatch('u2', '2020-01-02');
    expect(await setHidden(id, true)).toEqual({ error: 'That match doesn’t exist.' });
    expect(await deleteAttendance(id)).toEqual({ error: 'That match doesn’t exist.' });
    expect(state.tags).toEqual([]);
  });

  it('deletes and clears the profile now', async () => {
    const id = await logMatch('u1', '2020-01-03');
    expect(await deleteAttendance(id)).toEqual({ ok: true });
    expect(await deleteAttendance(id)).toEqual({ error: 'That match doesn’t exist.' });
    expect(state.tags).toEqual(['update profile:u1']);
  });

  it('rejects arguments of the wrong type', async () => {
    expect(await setHidden(1 as unknown as string, true)).toEqual({ error: 'Bad request.' });
    expect(await setHidden('x', 'yes' as unknown as boolean)).toEqual({ error: 'Bad request.' });
    expect(await deleteAttendance({} as unknown as string)).toEqual({ error: 'Bad request.' });
  });
});

describe('handle and public profile', () => {
  it('refuses to go public without a handle', async () => {
    expect(await setProfilePublic(true)).toEqual({ error: expect.stringContaining('Choose a handle') });
    expect((await userRow('u1')).profilePublic).toBe(false);
  });

  it('checks the handle rules and that it’s free', async () => {
    expect(await setHandle('ab')).toEqual({ error: expect.stringContaining('3 to 30') });
    expect(await setHandle('settings')).toEqual({ error: 'That handle is reserved' });
    expect(await setHandle('Taken-Handle')).toEqual({ error: 'That handle is taken.' });
    expect(await setHandle(42 as unknown as string)).toEqual({ error: 'Bad request.' });
  });

  it('sets a handle (lower-cased), then changing it clears both old and new', async () => {
    expect(await setHandle(' First-One ')).toEqual({ ok: true });
    expect((await userRow('u1')).handle).toBe('first-one');
    expect(await setHandle('first-one')).toEqual({ ok: true }); // unchanged: nothing to clear
    expect(await setHandle('second-one')).toEqual({ ok: true });
    expect(state.tags).toEqual([
      'update profile:u1',
      'update handle:first-one',
      'update profile:u1',
      'update handle:first-one',
      'update handle:second-one',
    ]);
  });

  it('goes public and private, clearing the profile each time', async () => {
    expect(await setProfilePublic(true)).toEqual({ ok: true });
    expect((await userRow('u1')).profilePublic).toBe(true);
    expect(await setProfilePublic(false)).toEqual({ ok: true });
    expect((await userRow('u1')).profilePublic).toBe(false);
    expect(state.tags).toEqual([
      'update profile:u1',
      'update handle:second-one',
      'update profile:u1',
      'update handle:second-one',
    ]);
    expect(await setProfilePublic('yes' as unknown as boolean)).toEqual({ error: 'Bad request.' });
  });
});

describe('setDisplayName', () => {
  it('trims and limits the name', async () => {
    expect(await setDisplayName('   ')).toEqual({ error: expect.stringContaining('1 to 60') });
    expect(await setDisplayName('x'.repeat(61))).toEqual({ error: expect.stringContaining('1 to 60') });
    expect(await setDisplayName(null as unknown as string)).toEqual({ error: 'Bad request.' });
    expect(await setDisplayName('  Chester  ')).toEqual({ ok: true });
    expect((await userRow('u1')).name).toBe('Chester');
    expect(state.tags).toEqual(['revalidate profile:u1']);
  });
});

describe('setHomeLocation', () => {
  it('rounds to about 1 km, and clears with nulls', async () => {
    expect(await setHomeLocation(51.507351, -0.127758)).toEqual({ ok: true });
    expect(await userRow('u1')).toMatchObject({ homeLatitude: 51.51, homeLongitude: -0.13 });
    expect(await setHomeLocation(null, null)).toEqual({ ok: true });
    expect(await userRow('u1')).toMatchObject({ homeLatitude: null, homeLongitude: null });
    expect(state.tags).toEqual([]); // private: the public profile doesn't change
  });

  it('refuses half a location, out-of-range values and non-numbers', async () => {
    for (const [lat, lon] of [
      [51, null],
      [91, 0],
      [0, 181],
      [Number.NaN, 0],
      ['51', '0'],
    ] as [number, number][]) {
      expect(await setHomeLocation(lat, lon)).toEqual({ error: expect.stringContaining('latitude') });
    }
  });

  it('needs a session', async () => {
    state.user = null;
    expect(await setHomeLocation(1, 1)).toEqual({ error: expect.stringContaining('signed out') });
  });
});

describe('setHomeClub', () => {
  it('saves the chosen team and a tidied city, and clears them', async () => {
    expect(await loadHomeClub(t.db, 'u1')).toEqual({ team: null, city: null });
    expect(await setHomeClub('cu-tottenham', '  North   London ')).toEqual({ ok: true });
    expect(await loadHomeClub(t.db, 'u1')).toEqual({
      team: { id: 'cu-tottenham', name: 'Tottenham Hotspur', countryCode: 'GB-ENG' },
      city: 'North London',
    });
    expect(state.tags).toEqual([]); // not on the public profile
    expect(await setHomeClub(null, '   ')).toEqual({ ok: true });
    expect(await loadHomeClub(t.db, 'u1')).toEqual({ team: null, city: null });
  });

  it('refuses unknown teams and another user’s own team', async () => {
    await t.db.insert(teams).values({ id: 'u2-own', name: 'Two FC', countryCode: 'GB-ENG', kind: 'club', createdByUserId: 'u2' });
    expect(await setHomeClub('nowhere', '')).toEqual({ error: 'That team doesn’t exist.' });
    expect(await setHomeClub('u2-own', '')).toEqual({ error: 'That team doesn’t exist.' });
    as('u2');
    expect(await setHomeClub('u2-own', '')).toEqual({ ok: true });
  });

  it('refuses a city that is too long or has control characters, and bad arguments', async () => {
    expect(await setHomeClub(null, 'x'.repeat(61))).toEqual({ error: expect.stringContaining('60 characters') });
    expect(await setHomeClub(null, 'Leeds\u0000')).toEqual({ error: expect.stringContaining('60 characters') });
    expect(await setHomeClub(42 as unknown as string, '')).toEqual({ error: 'Bad request.' });
    expect(await setHomeClub(null, null as unknown as string)).toEqual({ error: 'Bad request.' });
    expect(await setHomeClub(null, 'x'.repeat(60))).toEqual({ ok: true });
  });

  it('needs a session', async () => {
    state.user = null;
    expect(await setHomeClub(null, '')).toEqual({ error: expect.stringContaining('signed out') });
  });
});

describe('wishlist actions', () => {
  it('adds and removes for the session’s user only', async () => {
    expect(await addToWishlist('cu-wembley')).toEqual({ ok: true });
    expect(await addToWishlist('nowhere')).toEqual({ error: 'That ground doesn’t exist.' });
    expect(await addToWishlist(42 as unknown as string)).toEqual({ error: 'Bad request.' });
    expect(await wishlistGroundIds(t.db, 'u1')).toEqual(['cu-wembley']);
    as('u2');
    expect(await removeFromWishlist('cu-wembley')).toEqual({ ok: true });
    expect(await wishlistGroundIds(t.db, 'u1')).toEqual(['cu-wembley']);
    as('u1');
    expect(await removeFromWishlist('cu-wembley')).toEqual({ ok: true });
    expect(await wishlistGroundIds(t.db, 'u1')).toEqual([]);
  });
});

describe('ground list actions', () => {
  it('make, fill, edit and delete a list, with readable errors', async () => {
    expect(await createCollection('Capital grounds', '2027-06-30')).toEqual({ ok: true });
    expect(await createCollection('capital grounds', null)).toEqual({ error: 'You already have a list with that name.' });
    expect(await createCollection('', null)).toEqual({ error: expect.stringContaining('1 to 60') });
    expect(await createCollection('Trip', 'soon')).toEqual({ error: 'Enter the deadline as a date.' });
    const [list] = await listCollections(t.db, 'u1', '2026-12-11');

    expect(await addToCollection(list!.id, 'cu-wembley')).toEqual({ ok: true });
    expect(await addToCollection(list!.id, 'nowhere')).toEqual({ error: 'That ground doesn’t exist.' });
    expect(await addToCollection('not-a-list', 'cu-wembley')).toEqual({ error: 'That list doesn’t exist.' });
    expect(await addToCollection(42 as unknown as string, 'cu-wembley')).toEqual({ error: 'Bad request.' });
    expect(await updateCollection(list!.id, 'Big grounds', null)).toEqual({ ok: true });
    expect(await removeFromCollection(list!.id, 'cu-wembley')).toEqual({ ok: true });
    expect((await listCollections(t.db, 'u1', '2026-12-11'))[0]).toMatchObject({ name: 'Big grounds', deadline: null, grounds: [] });

    as('u2');
    expect(await deleteCollection(list!.id)).toEqual({ error: 'That list doesn’t exist.' });
    expect(await updateCollection(list!.id, 'Mine now', null)).toEqual({ error: 'That list doesn’t exist.' });
    as('u1');
    expect(await deleteCollection(list!.id)).toEqual({ ok: true });
    expect(state.tags).toEqual([]); // private: the public profile doesn't change
  });

  it('need a session', async () => {
    state.user = null;
    expect(await createCollection('Trip', null)).toEqual({ error: expect.stringContaining('signed out') });
  });
});

describe('spreadsheet import actions', () => {
  const row = { line: 2, localDate: '2018-04-14', homeTeamId: 'cu-tottenham', awayTeamId: 'cu-man-city', score: [1, 3] as [number, number], competition: 'Premier League' };

  it('imports, reports each row, and undoes only what it made', async () => {
    as('u2');
    const result = await importSheet([row, { ...row, line: 3 }]);
    expect(result).toEqual({
      ok: true,
      outcomes: [
        { line: 2, outcome: 'created', id: expect.any(String) },
        { line: 3, outcome: 'already-logged', reason: 'Already in your log.' },
      ],
    });
    expect(state.tags).toEqual(['revalidate profile:u2']);
    const id = (result as { outcomes: { id?: string }[] }).outcomes[0]!.id!;
    expect(await undoSheetImport([id])).toEqual({ ok: true });
    expect((await loadProfileRows(t.db, 'u2')).map((r) => r.id)).not.toContain(id);
    expect(state.tags).toContain('update profile:u2');
  });

  it('refuses bad rows and too many', async () => {
    expect(await importSheet([])).toEqual({ error: 'Bad request.' });
    expect(await importSheet([{ ...row, localDate: '14/04/2018' }])).toEqual({ error: 'Bad request.' });
    expect(await importSheet(Array.from({ length: 501 }, (_, i) => ({ ...row, line: i + 1 })))).toEqual({ error: 'Bad request.' });
    expect(await undoSheetImport('x' as unknown as string[])).toEqual({ error: 'Bad request.' });
    expect(state.tags).toEqual([]);
  });

  it('need a session', async () => {
    state.user = null;
    expect(await importSheet([row])).toEqual({ error: expect.stringContaining('signed out') });
    expect(await undoSheetImport([])).toEqual({ error: expect.stringContaining('signed out') });
  });
});
