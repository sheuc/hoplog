// Ground lists, the spreadsheet import, the visitor map's away grounds and
// the home club's fixtures, against the seeded fixture catalog.

import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { attendances, user } from '@/db/schema';
import type { ProviderMatch } from '@/lib/football-data';
import { createGround } from '@/server/catalog';
import {
  addGround,
  checkFields,
  createCollection,
  deleteCollection,
  listCollections,
  removeGround,
  updateCollection,
} from '@/server/collections';
import type { FetchResult } from '@/server/football-data/client';
import { loadAwayGrounds } from '@/server/home-club';
import { loadProfileRows } from '@/server/insights';
import { deleteImported, importRows, type ImportRow } from '@/server/sheet-import';
import { createTestDb, failureCode, type TestDb } from '../helpers/db';

const fetchTeamMatches = vi.hoisted(() => vi.fn<(id: number, from: string, to: string) => Promise<FetchResult<ProviderMatch[]>>>());
vi.mock('next/cache', () => ({ cacheLife: () => {}, cacheTag: () => {} }));
vi.mock('@/server/football-data/client', () => ({ createFootballDataClient: () => ({ fetchTeamMatches }) }));
const { nextFixtures } = await import('@/server/fixtures');

const TODAY = '2026-12-11';
let t: TestDb;

beforeAll(async () => {
  t = await createTestDb();
  await t.db.insert(user).values([
    { id: 'u1', name: 'One', email: 'one@example.test' },
    { id: 'u2', name: 'Two', email: 'two@example.test' },
    { id: 'u3', name: 'Three', email: 'three@example.test' },
  ]);
});
afterAll(async () => {
  await t.drop();
});

describe('ground lists', () => {
  let listId: string;

  it('checks names and deadlines', () => {
    expect(checkFields('  London   grounds ', null)).toEqual({ name: 'London grounds', deadline: null });
    expect(checkFields('Trip', ' 2027-05-31 ')).toEqual({ name: 'Trip', deadline: '2027-05-31' });
    expect(checkFields('Trip', '')).toEqual({ name: 'Trip', deadline: null });
    expect(checkFields('', null)).toContain('1 to 60');
    expect(checkFields('x'.repeat(61), null)).toContain('1 to 60');
    expect(checkFields('Trip', '31/05/2027')).toContain('as a date');
    expect(checkFields(42, null)).toBe('Bad request.');
  });

  it('makes a list, refusing a name the user already has (case ignored)', async () => {
    const made = await createCollection(t.db, 'u1', { name: 'London', deadline: '2027-01-01' });
    expect(made).toEqual({ ok: expect.any(String) });
    listId = (made as { ok: string }).ok;
    expect(await createCollection(t.db, 'u1', { name: 'LONDON', deadline: null })).toEqual({ error: 'taken' });
    expect(await createCollection(t.db, 'u2', { name: 'London', deadline: null })).toEqual({ ok: expect.any(String) });
  });

  it('adds catalog grounds and the user’s own, never another user’s, in the order added', async () => {
    const own = await createGround(t.db, 'u1', { name: 'Hackney Marshes', latitude: 51.55, longitude: -0.03, countryCode: 'GB-ENG' });
    const theirs = await createGround(t.db, 'u2', { name: 'Their Pitch', latitude: 51.5, longitude: -0.1, countryCode: 'GB-ENG' });
    expect(await addGround(t.db, 'u1', listId, 'cu-wembley')).toBe('ok');
    expect(await addGround(t.db, 'u1', listId, own.id)).toBe('ok');
    expect(await addGround(t.db, 'u1', listId, 'cu-wembley')).toBe('ok'); // again: fine
    expect(await addGround(t.db, 'u1', listId, theirs.id)).toBe('missing-ground');
    expect(await addGround(t.db, 'u1', listId, 'nowhere')).toBe('missing-ground');
    expect(await addGround(t.db, 'u2', listId, 'cu-wembley')).toBe('missing-list');

    const [list] = await listCollections(t.db, 'u1', TODAY);
    expect(list).toMatchObject({ id: listId, name: 'London', deadline: '2027-01-01' });
    expect(list!.grounds.map((g) => g.name)).toEqual(['Wembley Stadium', 'Hackney Marshes']);
  });

  it('renames, removes grounds and deletes only the user’s own lists', async () => {
    expect(await updateCollection(t.db, 'u1', listId, { name: 'Greater London', deadline: null })).toBe('ok');
    expect(await updateCollection(t.db, 'u2', listId, { name: 'Mine', deadline: null })).toBe('missing');
    await createCollection(t.db, 'u1', { name: 'Italy', deadline: null });
    expect(await updateCollection(t.db, 'u1', listId, { name: 'italy', deadline: null })).toBe('taken');

    expect(await removeGround(t.db, 'u2', listId, 'cu-wembley')).toBe(false);
    expect(await removeGround(t.db, 'u1', listId, 'cu-wembley')).toBe(true);
    expect((await listCollections(t.db, 'u1', TODAY))[0]!.grounds).toHaveLength(1);

    expect(await deleteCollection(t.db, 'u2', listId)).toBe(false);
    expect(await deleteCollection(t.db, 'u1', listId)).toBe(true);
    expect((await listCollections(t.db, 'u1', TODAY)).map((l) => l.name)).toEqual(['Italy']);
  });

  it('keeps names to 1–60 characters in the database too', async () => {
    const { collections } = await import('@/db/schema');
    expect(await failureCode(t.db.insert(collections).values({ id: 'x', userId: 'u1', name: '' }))).toBe('23514');
  });
});

describe('spreadsheet import', () => {
  const row = (overrides: Partial<ImportRow> = {}): ImportRow => ({
    line: 1,
    localDate: '2018-04-14',
    homeTeamId: 'cu-tottenham',
    awayTeamId: 'cu-man-city',
    score: [1, 3],
    competition: null,
    ...overrides,
  });

  it('places each match at the home ground on the date and reports every row', async () => {
    const outcomes = await importRows(
      t.db,
      'u2',
      [
        row({ line: 2, competition: 'premier league' }),
        row({ line: 3 }), // the same match again
        row({ line: 4, localDate: '2018-04-15', homeTeamId: 'cu-man-city', awayTeamId: 'cu-tottenham' }), // a day later, either way round
        row({ line: 5, localDate: '1930-01-01', homeTeamId: 'cu-boca', awayTeamId: 'cu-river' }), // before Boca's recorded ground
        row({ line: 6, homeTeamId: 'nobody' }),
        row({ line: 7, localDate: '2020-01-01', score: null, competition: 'PL' }),
        row({ line: 8, localDate: '2016-01-01', competition: 'Nonsense Cup' }),
      ],
      TODAY,
    );
    expect(outcomes.map((o) => [o.line, o.outcome])).toEqual([
      [2, 'created'],
      [3, 'already-logged'],
      [4, 'possible-duplicate'],
      [5, 'no-ground'],
      [6, 'no-ground'],
      [7, 'created'],
      [8, 'created'],
    ]);

    const rows = await loadProfileRows(t.db, 'u2');
    const byDate = new Map(rows.map((r) => [r.localDate, r]));
    expect(byDate.get('2018-04-14')).toMatchObject({ groundId: 'cu-wembley', competitionId: 'eng-1', score: { rt: [1, 3] }, source: 'manual' });
    expect(byDate.get('2020-01-01')).toMatchObject({ groundId: 'cu-tottenham-hotspur-stadium', competitionId: 'eng-1', score: null });
    expect(byDate.get('2016-01-01')).toMatchObject({ groundId: 'cu-white-hart-lane', competitionId: null });
  });

  it('reports a team the user can’t see as invalid, not as created', async () => {
    const [outcome] = await importRows(t.db, 'u1', [row({ line: 9, localDate: '2019-05-01', awayTeamId: 'not-a-team' })], TODAY);
    expect(outcome).toMatchObject({ line: 9, outcome: 'invalid' });
  });

  it('undoes only the importing user’s matches', async () => {
    const theirs = (await loadProfileRows(t.db, 'u2')).map((r) => r.id);
    expect(await deleteImported(t.db, 'u1', theirs)).toBe(0);
    expect(await deleteImported(t.db, 'u2', theirs.slice(0, 2))).toBe(2);
    expect(await loadProfileRows(t.db, 'u2')).toHaveLength(theirs.length - 2);
    expect(await deleteImported(t.db, 'u2', [])).toBe(0);
  });
});

describe('loadAwayGrounds', () => {
  it('gives the visiting team’s home ground on the match date', async () => {
    await t.db.insert(attendances).values([
      visit('v1', '2016-01-01'),
      visit('v2', '2018-01-01'),
      visit('v3', '2020-01-01'),
    ]);
    const rows = (await loadProfileRows(t.db, 'u3')).filter((r) => r.homeTeamId === 'cu-man-city');
    const groundOf = await loadAwayGrounds(t.db, rows, 'cu-man-city');
    expect(groundOf('cu-tottenham', '2016-01-01')).toEqual({ latitude: 51.6033, longitude: -0.0657 }); // White Hart Lane
    expect(groundOf('cu-tottenham', '2018-01-01')).toEqual({ latitude: 51.556, longitude: -0.2796 }); // Wembley
    expect(groundOf('cu-tottenham', '2019-04-03')).toEqual({ latitude: 51.6043, longitude: -0.0664 }); // the new stadium, from its first day
    expect(groundOf('cu-boca', '2018-01-01')).toBeNull(); // not a visitor here
  });

  it('needs no query when the club has no home matches', async () => {
    const groundOf = await loadAwayGrounds(t.db, [], 'cu-man-city');
    expect(groundOf('cu-tottenham', '2018-01-01')).toBeNull();
  });
});

function visit(id: string, localDate: string) {
  return {
    id,
    userId: 'u3',
    localDate,
    homeTeamId: 'cu-man-city',
    awayTeamId: 'cu-tottenham',
    homeTeamName: 'Manchester City',
    awayTeamName: 'Tottenham Hotspur',
    groundId: 'cu-city-of-manchester-stadium',
    groundName: 'City of Manchester Stadium',
    groundSource: 'home_ground_history' as const,
    status: 'played' as const,
    source: 'manual' as const,
  };
}

describe('nextFixtures', () => {
  const NOW = new Date('2026-12-11T12:00:00Z');
  const match = (id: number, utcDate: string, home: number, away: number, status = 'TIMED', code = 'PL'): ProviderMatch => ({
    id,
    utcDate,
    status,
    competition: { code },
    homeTeam: { id: home, name: `Provider ${home}` },
    awayTeam: { id: away, name: `Provider ${away}` },
    score: { fullTime: { home: null, away: null } },
  });

  it('lists upcoming matches soonest first, with our team names and the competition’s local time', async () => {
    fetchTeamMatches.mockResolvedValueOnce({
      ok: [
        match(3, '2026-12-28T20:00:00Z', 65, 73, 'SCHEDULED', 'CL'),
        match(1, '2026-12-13T15:00:00Z', 73, 65),
        match(2, '2026-12-10T15:00:00Z', 73, 65, 'FINISHED'),
        match(4, '2026-12-20T17:30:00Z', 999, 73),
      ],
    });
    const result = await nextFixtures(t.db, 'cu-tottenham', NOW);
    expect(fetchTeamMatches).toHaveBeenLastCalledWith(73, '2026-12-11', '2027-02-09');
    expect(result).toEqual({
      fixtures: [
        { id: 1, kickoffUtc: '2026-12-13T15:00:00Z', kickoff: 'Sun 13 Dec, 15:00', localDate: '2026-12-13', competition: 'Premier League', homeName: 'Tottenham Hotspur', awayName: 'Manchester City', atHome: true },
        { id: 4, kickoffUtc: '2026-12-20T17:30:00Z', kickoff: 'Sun 20 Dec, 17:30', localDate: '2026-12-20', competition: 'Premier League', homeName: 'Provider 999', awayName: 'Tottenham Hotspur', atHome: false },
        { id: 3, kickoffUtc: '2026-12-28T20:00:00Z', kickoff: 'Mon 28 Dec, 20:00', localDate: '2026-12-28', competition: 'CL', homeName: 'Manchester City', awayName: 'Tottenham Hotspur', atHome: false },
      ],
    });
  });

  it('says when a club has no provider ID, or the provider fails', async () => {
    expect(await nextFixtures(t.db, 'cu-boca', NOW)).toEqual({ unavailable: true });
    fetchTeamMatches.mockResolvedValueOnce({ failure: { type: 'rate_limited', message: 'Too many' } });
    expect(await nextFixtures(t.db, 'cu-tottenham', NOW)).toEqual({ failed: true });
    fetchTeamMatches.mockResolvedValueOnce({ ok: [] });
    expect(await nextFixtures(t.db, 'cu-tottenham', NOW)).toEqual({ fixtures: [] });
  });
});
