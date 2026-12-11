// League checklists from the seeded fixture catalog, the profile rows, the
// wishlist, and the rating and check-in columns.

import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { sql } from 'drizzle-orm';
import { attendances, user, wishlistGrounds } from '@/db/schema';
import type { AttendanceInput } from '@/lib/types';
import { createAttendance, updateAttendance } from '@/server/attendances';
import { createGround } from '@/server/catalog';
import { loadChecklistDefs, loadHome, loadProfileRows } from '@/server/insights';
import { addToWishlist, listWishlist, removeFromWishlist, wishlistGroundIds } from '@/server/wishlist';
import { createTestDb, failureCode, type TestDb } from '../helpers/db';

const TODAY = '2026-12-11';
let t: TestDb;

const match = (overrides: Partial<AttendanceInput> = {}): AttendanceInput => ({
  localDate: '2026-12-10',
  homeTeamId: 'cu-inter',
  awayTeamId: 'cu-milan',
  groundId: 'cu-san-siro',
  groundSource: 'user',
  status: 'played',
  score: { rt: [2, 1] },
  source: 'manual',
  ...overrides,
});

beforeAll(async () => {
  t = await createTestDb();
  await t.db.insert(user).values([
    { id: 'u1', name: 'One', email: 'one@example.test', homeLatitude: 51.51, homeLongitude: -0.13 },
    { id: 'u2', name: 'Two', email: 'two@example.test' },
  ]);
});
afterAll(async () => {
  await t.drop();
});

describe('loadChecklistDefs', () => {
  it('lists each league’s current grounds, with shared grounds on one line and today’s names', async () => {
    const defs = await loadChecklistDefs(t.db, TODAY);
    expect(defs.map((d) => d.competitionId)).toEqual(['arg-1', 'eng-1', 'ita-1']);
    const serieA = defs.find((d) => d.competitionId === 'ita-1')!;
    expect(serieA).toMatchObject({ name: 'Serie A', countryCode: 'IT', season: '2026–27', teamsWithoutGround: [] });
    expect(serieA.grounds).toEqual([{ groundId: 'cu-san-siro', name: 'Stadio Giuseppe Meazza', teams: ['AC Milan', 'Inter'] }]);
    const premier = defs.find((d) => d.competitionId === 'eng-1')!;
    expect(premier.grounds.map((g) => g.name)).toEqual(['Etihad Stadium', 'Tottenham Hotspur Stadium']);
  });

  it('uses the home grounds and names of the date it is given', async () => {
    const premier = (await loadChecklistDefs(t.db, '2018-03-01')).find((d) => d.competitionId === 'eng-1')!;
    expect(premier.grounds.map((g) => g.name)).toEqual(['Etihad Stadium', 'Wembley Stadium']);
    const before = (await loadChecklistDefs(t.db, '2002-01-01')).find((d) => d.competitionId === 'eng-1')!;
    expect(before.teamsWithoutGround).toEqual(['Manchester City']); // its ground opened in 2003
  });
});

describe('rating and check-in', () => {
  it('stores a rating and a check-in, and a later edit keeps the check-in', async () => {
    const created = await createAttendance(t.db, 'u1', match({ rating: 4, checkedIn: true }), TODAY);
    if (!('ok' in created)) throw new Error(JSON.stringify(created));
    expect(created.ok).toMatchObject({ rating: 4, checkedIn: true });
    const updated = await updateAttendance(t.db, 'u1', created.ok.id, { rating: null, notes: 'x' }, TODAY);
    if (!('ok' in updated)) throw new Error(JSON.stringify(updated));
    expect(updated.ok).toMatchObject({ rating: null, checkedIn: true });
  });

  it('refuses a check-in on an approximate date, and a rating outside 1–5', async () => {
    const approximate = await createAttendance(t.db, 'u1', match({ localDate: '2020-01-01', datePrecision: 'year', checkedIn: true }), TODAY);
    expect(approximate).toMatchObject({ invalid: [{ path: ['checkedIn'] }] });
    const tooHigh = await createAttendance(t.db, 'u1', match({ localDate: '2020-02-02', rating: 6 }), TODAY);
    expect(tooHigh).toMatchObject({ invalid: [{ path: ['rating'] }] });
  });

  it('is enforced by the database too', async () => {
    const insert = (values: Partial<typeof attendances.$inferInsert>) =>
      t.db.insert(attendances).values({
        id: crypto.randomUUID(),
        userId: 'u2',
        homeTeamId: 'cu-boca',
        awayTeamId: 'cu-river',
        groundId: 'cu-bombonera',
        homeTeamName: 'Boca',
        awayTeamName: 'River',
        groundName: 'La Bombonera',
        localDate: '2019-01-01',
        status: 'played',
        source: 'manual',
        groundSource: 'user',
        ...values,
      });
    expect(await failureCode(insert({ rating: 0 }))).toBe('23514');
    expect(await failureCode(insert({ datePrecision: 'year', checkedIn: true }))).toBe('23514');
  });

  it('refuses half a home location', async () => {
    expect(await failureCode(t.db.update(user).set({ homeLatitude: 10, homeLongitude: null }).where(sql`id = 'u2'`))).toBe('23514');
  });
});

describe('loadProfileRows and loadHome', () => {
  it('returns the user’s rows with ground details, and only theirs', async () => {
    const rows = await loadProfileRows(t.db, 'u1');
    expect(rows.length).toBeGreaterThan(0);
    expect(rows[0]).toMatchObject({ competitionName: null, ground: { countryCode: 'IT', city: 'Milan' } });
    expect(await loadProfileRows(t.db, 'u2')).toEqual([]);
  });

  it('reads the home location, or null', async () => {
    expect(await loadHome(t.db, 'u1')).toEqual({ latitude: 51.51, longitude: -0.13 });
    expect(await loadHome(t.db, 'u2')).toBeNull();
  });
});

describe('wishlist', () => {
  it('adds catalog grounds and the user’s own, once each, oldest first', async () => {
    expect(await addToWishlist(t.db, 'u1', 'cu-bombonera')).toBe(true);
    expect(await addToWishlist(t.db, 'u1', 'cu-city-of-manchester-stadium')).toBe(true);
    expect(await addToWishlist(t.db, 'u1', 'cu-bombonera')).toBe(true);
    const list = await listWishlist(t.db, 'u1', TODAY);
    expect(list.map((w) => w.name)).toEqual(['Estadio Alberto J. Armando', 'Etihad Stadium']);
    expect(list[0]).toMatchObject({ city: 'Buenos Aires', countryCode: 'AR' });
  });

  it('refuses unknown grounds and other users’ own grounds', async () => {
    const theirs = await createGround(t.db, 'u2', { name: 'Back Garden', latitude: 1, longitude: 1, countryCode: 'GB-ENG' });
    expect(await addToWishlist(t.db, 'u1', theirs.id)).toBe(false);
    expect(await addToWishlist(t.db, 'u1', 'no-such-ground')).toBe(false);
  });

  it('keeps each user’s list separate, and removes', async () => {
    expect(await listWishlist(t.db, 'u2', TODAY)).toEqual([]);
    expect(await removeFromWishlist(t.db, 'u2', 'cu-bombonera')).toBe(false);
    expect(await removeFromWishlist(t.db, 'u1', 'cu-bombonera')).toBe(true);
    expect(await wishlistGroundIds(t.db, 'u1')).toEqual(['cu-city-of-manchester-stadium']);
  });

  it('goes when the user is deleted', async () => {
    await addToWishlist(t.db, 'u2', 'cu-wembley');
    await t.db.delete(user).where(sql`id = 'u2'`);
    const rows = await t.db.select().from(wishlistGrounds).where(sql`user_id = 'u2'`);
    expect(rows).toEqual([]);
  });
});
