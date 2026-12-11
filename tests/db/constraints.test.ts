// Every database rule from the Data model, tried against a real Postgres.

import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { attendances, groundNames, teamHomeGrounds, user } from '@/db/schema';
import { createTestDb, failureCode, type TestDb } from '../helpers/db';

const UNIQUE = '23505';
const CHECK = '23514';
const EXCLUSION = '23P01';

let t: TestDb;
let counter = 0;
const nextId = (prefix: string) => `${prefix}-${++counter}`;

beforeAll(async () => {
  t = await createTestDb();
  await t.db.insert(user).values({ id: 'user-1', name: 'Test', email: 'test@example.com' });
});
afterAll(async () => {
  await t.drop();
});

type AttendanceInsert = typeof attendances.$inferInsert;

function attendance(overrides: Partial<AttendanceInsert> = {}): AttendanceInsert {
  return {
    id: nextId('att'),
    userId: 'user-1',
    homeTeamId: 'cu-boca',
    awayTeamId: 'cu-river',
    groundId: 'cu-bombonera',
    homeTeamName: 'Boca Juniors',
    awayTeamName: 'River Plate',
    groundName: 'Estadio Alberto J. Armando',
    localDate: `2015-05-${String((counter % 28) + 1).padStart(2, '0')}`,
    status: 'played',
    source: 'manual',
    groundSource: 'user',
    ...overrides,
  };
}

const insert = (row: AttendanceInsert) => t.db.insert(attendances).values(row);

describe('home ground history', () => {
  it('refuses two home grounds for one team at the same time', async () => {
    const code = await failureCode(
      t.db.insert(teamHomeGrounds).values({
        id: nextId('home'),
        teamId: 'cu-tottenham',
        groundId: 'cu-wembley',
        validFrom: '2018-01-01',
        validTo: '2020-01-01', // overlaps the Tottenham Hotspur Stadium from 2019-04-03
      }),
    );
    expect(code).toBe(EXCLUSION);
  });

  it('allows ranges that touch, because they are half-open', async () => {
    await t.db.insert(teamHomeGrounds).values({
      id: nextId('home'),
      teamId: 'cu-boca',
      groundId: 'cu-monumental',
      validFrom: '1938-01-01',
      validTo: '1940-05-25', // Boca's Bombonera row starts on this day
    });
  });

  it('allows two clubs to share a ground', async () => {
    // Inter and Milan both have open-ended San Siro rows in the fixture.
    const rows = await t.db.select().from(teamHomeGrounds);
    expect(rows.filter((r) => r.groundId === 'cu-san-siro')).toHaveLength(2);
  });

  it('refuses a range that ends before it starts', async () => {
    const code = await failureCode(
      t.db.insert(teamHomeGrounds).values({
        id: nextId('home'),
        teamId: 'cu-river',
        groundId: 'cu-bombonera',
        validFrom: '1930-01-01',
        validTo: '1930-01-01',
      }),
    );
    expect(code).toBe(CHECK);
  });
});

describe('ground names', () => {
  it('refuses two official names at the same time', async () => {
    const code = await failureCode(
      t.db.insert(groundNames).values({
        id: nextId('name'),
        groundId: 'cu-city-of-manchester-stadium',
        name: 'Eastlands',
        normalizedName: 'eastlands',
        validFrom: '2010-01-01',
      }),
    );
    expect(code).toBe(EXCLUSION);
  });

  it('allows aliases to overlap', async () => {
    await t.db.insert(groundNames).values({
      id: nextId('name'),
      groundId: 'cu-city-of-manchester-stadium',
      name: 'Eastlands',
      normalizedName: 'eastlands',
      isAlias: true,
    });
  });
});

describe('attendances', () => {
  it('accepts a played match with an unknown score', async () => {
    await insert(attendance({ status: 'played' }));
  });

  it('accepts a shootout result', async () => {
    await insert(attendance({ homeRt: 1, awayRt: 1, homeEt: 0, awayEt: 0, homePen: 4, awayPen: 2 }));
  });

  it('refuses a match against itself', async () => {
    expect(await failureCode(insert(attendance({ awayTeamId: 'cu-boca' })))).toBe(CHECK);
  });

  it('refuses a negative score', async () => {
    expect(await failureCode(insert(attendance({ homeRt: -1, awayRt: 0 })))).toBe(CHECK);
  });

  it('refuses half a score pair', async () => {
    expect(await failureCode(insert(attendance({ homeRt: 2 })))).toBe(CHECK);
  });

  it.each(['pending', 'postponed', 'cancelled', 'awarded'] as const)('refuses a score on a %s match', async (status) => {
    expect(await failureCode(insert(attendance({ status, homeRt: 1, awayRt: 0 })))).toBe(CHECK);
  });

  it('accepts a score on an abandoned match', async () => {
    await insert(attendance({ status: 'abandoned', homeRt: 1, awayRt: 0 }));
  });

  it('refuses extra time without a regular-time score', async () => {
    expect(await failureCode(insert(attendance({ homeEt: 1, awayEt: 0 })))).toBe(CHECK);
  });

  it('refuses the same match twice on the same day', async () => {
    const row = attendance({ localDate: '2019-12-08' });
    await insert(row);
    expect(await failureCode(insert({ ...row, id: nextId('att') }))).toBe(UNIQUE);
  });

  it('lets another user log the same match', async () => {
    await t.db.insert(user).values({ id: 'user-2', name: 'Other', email: 'other@example.com' });
    await insert(attendance({ localDate: '2019-12-08', userId: 'user-2' }));
  });

  it('lets two approximate dates in the same month coexist', async () => {
    await insert(attendance({ localDate: '2001-03-01', datePrecision: 'month' }));
    await insert(attendance({ localDate: '2001-03-01', datePrecision: 'month' }));
  });

  it('refuses an approximate month that is not the first of the month', async () => {
    expect(await failureCode(insert(attendance({ localDate: '2001-03-15', datePrecision: 'month' })))).toBe(CHECK);
  });

  it('refuses an approximate year that is not 1 January', async () => {
    expect(await failureCode(insert(attendance({ localDate: '2001-03-01', datePrecision: 'year' })))).toBe(CHECK);
  });
});

describe('user', () => {
  it('refuses a public profile without a handle', async () => {
    const code = await failureCode(
      t.db.insert(user).values({ id: 'user-3', name: 'X', email: 'x@example.com', profilePublic: true }),
    );
    expect(code).toBe(CHECK);
  });

  it('refuses a handle with capitals or spaces', async () => {
    const code = await failureCode(
      t.db.insert(user).values({ id: 'user-4', name: 'X', email: 'y@example.com', handle: 'Bad Handle' }),
    );
    expect(code).toBe(CHECK);
  });
});
