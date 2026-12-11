// Lookup, the provider client's failure types, and refreshing pending matches.
// The provider is a fake fetch; the catalog is tests/fixtures/seed.

import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { eq } from 'drizzle-orm';
import { attendances, teams, user } from '@/db/schema';
import { createFootballDataClient } from '@/server/football-data/client';
import { lookupDate, refreshOne, refreshPending } from '@/server/football-data/lookup';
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

type Team = { id: number; name: string };
const SPURS: Team = { id: 73, name: 'Tottenham Hotspur FC' };
const CITY: Team = { id: 65, name: 'Manchester City FC' };
const INTER: Team = { id: 108, name: 'FC Internazionale Milano' };
const MILAN: Team = { id: 98, name: 'AC Milan' };
const UNKNOWN: Team = { id: 555, name: 'Somewhere FC' };

function providerMatch(
  id: number,
  code: string,
  utcDate: string,
  home: Team,
  away: Team,
  status = 'FINISHED',
  fullTime: [number | null, number | null] = [2, 1],
) {
  return {
    id,
    utcDate,
    status,
    competition: { code },
    homeTeam: { ...home, shortName: null },
    awayTeam: { ...away, shortName: null },
    score: { duration: 'REGULAR', fullTime: { home: fullTime[0], away: fullTime[1] } },
  };
}

type Handler = (url: URL, init?: RequestInit) => Promise<Response> | Response;
const requests: URL[] = [];

function clientWith(handler: Handler) {
  return createFootballDataClient({
    baseUrl: 'http://provider.test',
    apiKey: 'test-key',
    timeoutMs: 100,
    fetch: (async (input: string | URL | Request, init?: RequestInit) => {
      const url = new URL(String(input));
      requests.push(url);
      expect(new Headers(init?.headers).get('X-Auth-Token')).toBe('test-key');
      return handler(url, init);
    }) as typeof fetch,
  });
}

const respond = (matches: unknown[]) => clientWith(() => Response.json({ matches }));

describe('lookupDate', () => {
  it('asks for D−1 to D+2 (dateTo exclusive) in the covered leagues only', async () => {
    requests.length = 0;
    await lookupDate(t.db, respond([]), 'u1', '2024-03-09');
    const url = requests[0]!;
    expect(url.pathname).toBe('/v4/matches');
    expect(url.searchParams.get('dateFrom')).toBe('2024-03-08');
    expect(url.searchParams.get('dateTo')).toBe('2024-03-11');
    expect(url.searchParams.get('competitions')?.split(',').sort()).toEqual(['BSA', 'PL', 'SA']);
  });

  it('keeps matches on the local date in the competition’s time zone', async () => {
    // 00:30 UTC on the 10th is 21:30 on the 9th in São Paulo.
    const brazil = providerMatch(1, 'BSA', '2024-03-10T00:30:00Z', UNKNOWN, { id: 556, name: 'Elsewhere EC' });
    const result9 = await lookupDate(t.db, respond([brazil]), 'u1', '2024-03-09');
    expect('candidates' in result9 && result9.candidates.map((c) => c.localDate)).toEqual(['2024-03-09']);
    const result10 = await lookupDate(t.db, respond([brazil]), 'u1', '2024-03-10');
    expect(result10).toEqual({ candidates: [] });
  });

  it('maps teams, suggests the home ground on the date, and sorts by competition and kickoff', async () => {
    const result = await lookupDate(
      t.db,
      respond([
        providerMatch(3, 'SA', '2018-03-01T19:45:00Z', INTER, MILAN, 'TIMED', [null, null]),
        providerMatch(2, 'PL', '2018-03-01T20:00:00Z', SPURS, CITY),
        providerMatch(4, 'PL', '2018-03-01T12:30:00Z', UNKNOWN, SPURS, 'POSTPONED', [null, null]),
      ]),
      'u1',
      '2018-03-01',
    );
    if (!('candidates' in result)) throw new Error('expected candidates');
    expect(result.candidates.map((c) => c.providerMatchId)).toEqual([4, 2, 3]);
    const [unlinked, spurs, derby] = result.candidates;
    expect(spurs).toMatchObject({
      competitionId: 'eng-1',
      status: 'played',
      score: { rt: [2, 1] },
      home: { teamId: 'cu-tottenham', providerName: 'Tottenham Hotspur FC', footballDataTeamId: 73 },
      away: { teamId: 'cu-man-city' },
      suggestedGround: { groundId: 'cu-wembley', groundName: 'Wembley Stadium', groundSource: 'home_ground_history' },
    });
    expect(derby).toMatchObject({ status: 'pending', score: null, suggestedGround: { groundId: 'cu-san-siro' } });
    expect(unlinked).toMatchObject({ home: { teamId: null, providerName: 'Somewhere FC' }, suggestedGround: null });
  });

  it('uses a team the user linked, but not another user’s', async () => {
    await t.db.insert(teams).values({ id: 'own', name: 'Own FC', countryCode: 'GB-ENG', kind: 'club', footballDataTeamId: 777, createdByUserId: 'u2' });
    const match = providerMatch(5, 'PL', '2024-01-01T15:00:00Z', { id: 777, name: 'Own FC' }, CITY);
    const forOwner = await lookupDate(t.db, respond([match]), 'u2', '2024-01-01');
    expect('candidates' in forOwner && forOwner.candidates[0]?.home.teamId).toBe('own');
    const forOther = await lookupDate(t.db, respond([match]), 'u1', '2024-01-01');
    expect('candidates' in forOther && forOther.candidates[0]?.home.teamId).toBeNull();
  });

  it('fails the whole lookup as bad_shape for an unknown status', async () => {
    const result = await lookupDate(t.db, respond([providerMatch(6, 'PL', '2024-01-01T15:00:00Z', SPURS, CITY, 'WHATEVER')]), 'u1', '2024-01-01');
    expect(result).toEqual({ failure: { type: 'bad_shape', message: 'Lookup failed, enter by hand' } });
  });

  it('ignores leagues it didn’t ask for', async () => {
    expect(await lookupDate(t.db, respond([providerMatch(7, 'CL', '2024-01-01T20:00:00Z', SPURS, CITY)]), 'u1', '2024-01-01')).toEqual({ candidates: [] });
  });
});

describe('failure types', () => {
  const lookup = (handler: Handler) => lookupDate(t.db, clientWith(handler), 'u1', '2024-01-01');
  const typeOf = async (handler: Handler) => {
    const result = await lookup(handler);
    return 'failure' in result ? result.failure.type : 'none';
  };

  it.each([
    [429, 'rate_limited'],
    [403, 'not_available'],
    [400, 'http_error'],
    [500, 'http_error'],
  ])('HTTP %i → %s', async (status, type) => {
    expect(await typeOf(() => new Response('{}', { status }))).toBe(type);
  });

  it('malformed JSON and the wrong shape → bad_shape', async () => {
    expect(await typeOf(() => new Response('{"matches": [ oops'))).toBe('bad_shape');
    expect(await typeOf(() => Response.json({ matches: [{ id: 'x' }] }))).toBe('bad_shape');
  });

  it('no answer within the time limit → timeout', async () => {
    const hang: Handler = (_url, init) =>
      new Promise((_resolve, reject) => init?.signal?.addEventListener('abort', () => reject(init.signal!.reason)));
    expect(await typeOf(hang)).toBe('timeout');
  });

  it('a network error → http_error', async () => {
    expect(
      await typeOf(() => {
        throw new TypeError('fetch failed');
      }),
    ).toBe('http_error');
  });
});

describe('refreshing', () => {
  const NOW = new Date('2024-05-01T20:00:00Z');
  let n = 0;
  async function logged(overrides: Partial<typeof attendances.$inferInsert>) {
    const id = `a${++n}`;
    await t.db.insert(attendances).values({
      id,
      userId: 'u1',
      homeTeamId: 'cu-tottenham',
      awayTeamId: 'cu-man-city',
      groundId: 'cu-tottenham-hotspur-stadium',
      homeTeamName: 'Spurs (as logged)',
      awayTeamName: 'City (as logged)',
      groundName: 'Ground (as logged)',
      localDate: `2024-04-${String(n).padStart(2, '0')}`,
      kickoffUtc: new Date('2024-05-01T12:00:00Z'),
      status: 'pending',
      source: 'lookup',
      sourceMatchId: 1000 + n,
      groundSource: 'home_ground_history',
      hidden: true,
      ...overrides,
    });
    return id;
  }
  const row = async (id: string) => (await t.db.select().from(attendances).where(eq(attendances.id, id)))[0]!;

  it('updates only pending, looked-up matches more than 3 hours after kickoff', async () => {
    const due = await logged({});
    const tooRecent = await logged({ kickoffUtc: new Date('2024-05-01T18:00:00Z') });
    const manual = await logged({ source: 'manual', sourceMatchId: null });
    const played = await logged({ status: 'played', homeRt: 0, awayRt: 0 });
    const stillOn = await logged({});
    const otherUser = await logged({ userId: 'u2' });

    requests.length = 0;
    const client = clientWith((url) => {
      const ids = url.searchParams.get('ids')!.split(',').map(Number);
      return Response.json({
        matches: ids.map((id) =>
          id === 1000 + Number(stillOn.slice(1))
            ? providerMatch(id, 'PL', '2024-05-01T12:00:00Z', SPURS, CITY, 'PAUSED', [1, 1])
            : providerMatch(id, 'PL', '2024-05-01T12:00:00Z', SPURS, CITY, 'FINISHED', [3, 1]),
        ),
      });
    });
    expect(await refreshPending(t.db, client, 'u1', NOW)).toEqual({ updated: 1, stillPending: 1 });
    expect(requests).toHaveLength(1);

    expect(await row(due)).toMatchObject({
      status: 'played',
      homeRt: 3,
      awayRt: 1,
      // Never changed by a refresh:
      homeTeamName: 'Spurs (as logged)',
      groundId: 'cu-tottenham-hotspur-stadium',
      groundName: 'Ground (as logged)',
      hidden: true,
    });
    for (const untouched of [tooRecent, manual, stillOn, otherUser]) expect((await row(untouched)).status).toBe('pending');
    expect((await row(played)).homeRt).toBe(0);
  });

  it('makes no request when nothing is due, and passes failures on', async () => {
    requests.length = 0;
    expect(await refreshPending(t.db, respond([]), 'u2', new Date('2024-05-01T12:30:00Z'))).toEqual({ updated: 0, stillPending: 0 });
    expect(requests).toHaveLength(0);
    const failed = await refreshPending(t.db, clientWith(() => new Response('', { status: 429 })), 'u1', NOW);
    expect('failure' in failed && failed.failure.type).toBe('rate_limited');
  });

  it('refreshes one match from source, but never turns played into awarded', async () => {
    const id = await logged({ status: 'played', homeRt: 1, awayRt: 0 });
    const awarded = clientWith((url) =>
      Response.json(providerMatch(Number(url.pathname.split('/').at(-1)), 'PL', '2024-05-01T12:00:00Z', SPURS, CITY, 'AWARDED', [3, 0])),
    );
    expect(await refreshOne(t.db, awarded, 'u1', id)).toMatchObject({ ok: { status: 'played', score: { rt: [1, 0] } } });

    const corrected = clientWith((url) =>
      Response.json(providerMatch(Number(url.pathname.split('/').at(-1)), 'PL', '2024-05-01T12:00:00Z', SPURS, CITY, 'FINISHED', [2, 0])),
    );
    expect(await refreshOne(t.db, corrected, 'u1', id)).toMatchObject({ ok: { status: 'played', score: { rt: [2, 0] }, homeTeamName: 'Spurs (as logged)' } });
  });

  it('refuses matches that weren’t looked up, and other users’ matches', async () => {
    const manual = await logged({ source: 'manual', sourceMatchId: null });
    expect(await refreshOne(t.db, respond([]), 'u1', manual)).toEqual({ notFromLookup: true });
    expect(await refreshOne(t.db, respond([]), 'u2', manual)).toEqual({ notFound: true });
    const id = await logged({});
    const broken = clientWith(() => Response.json(providerMatch(1, 'PL', '2024-05-01T12:00:00Z', SPURS, CITY, 'ODD')));
    expect(await refreshOne(t.db, broken, 'u1', id)).toMatchObject({ failure: { type: 'bad_shape' } });
    const down = clientWith(() => new Response('', { status: 500 }));
    expect(await refreshOne(t.db, down, 'u1', id)).toMatchObject({ failure: { type: 'http_error' } });
  });
});
