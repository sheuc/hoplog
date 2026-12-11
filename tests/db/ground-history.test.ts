// Release criterion 3: correct grounds over time.

import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { eq } from 'drizzle-orm';
import { attendances, teamHomeGrounds, user } from '@/db/schema';
import { groundNameOn, homeGroundOn } from '@/server/catalog';
import { createTestDb, type TestDb } from '../helpers/db';

let t: TestDb;
beforeAll(async () => {
  t = await createTestDb();
});
afterAll(async () => {
  await t.drop();
});

describe('home ground on a date', () => {
  it.each([
    ['2016-11-26', 'cu-white-hart-lane'],
    ['2017-05-14', 'cu-white-hart-lane'],
    ['2017-05-15', 'cu-wembley'], // ranges are half-open: the move date belongs to the new ground
    ['2018-03-01', 'cu-wembley'], // criterion 3: Spurs at (new) Wembley
    ['2019-04-02', 'cu-wembley'],
    ['2019-04-03', 'cu-tottenham-hotspur-stadium'],
    ['2026-12-11', 'cu-tottenham-hotspur-stadium'],
  ])('Tottenham on %s → %s', async (date, ground) => {
    expect(await homeGroundOn(t.db, 'cu-tottenham', date)).toBe(ground);
  });

  it('suggests the same ground for two clubs that share it', async () => {
    expect(await homeGroundOn(t.db, 'cu-inter', '2024-01-01')).toBe('cu-san-siro');
    expect(await homeGroundOn(t.db, 'cu-milan', '2024-01-01')).toBe('cu-san-siro');
  });

  it('returns null before any recorded home ground', async () => {
    expect(await homeGroundOn(t.db, 'cu-man-city', '1990-01-01')).toBeNull();
  });
});

describe('ground name on a date', () => {
  it.each([
    ['cu-city-of-manchester-stadium', '2010-05-01', 'City of Manchester Stadium'],
    ['cu-city-of-manchester-stadium', '2011-07-08', 'Etihad Stadium'],
    ['cu-city-of-manchester-stadium', '2025-05-01', 'Etihad Stadium'],
    ['cu-san-siro', '1979-01-01', 'Stadio San Siro'],
    ['cu-san-siro', '2024-01-01', 'Stadio Giuseppe Meazza'],
    ['cu-bombonera', '2015-05-03', 'Estadio Alberto J. Armando'], // aliases are never the official name
  ])('%s on %s → %s', async (ground, date, name) => {
    expect(await groundNameOn(t.db, ground, date)).toBe(name);
  });
});

describe('changing a home ground', () => {
  it('changes no logged match', async () => {
    await t.db.insert(user).values({ id: 'user-1', name: 'Test', email: 'test@example.com' });
    await t.db.insert(attendances).values({
      id: 'att-1',
      userId: 'user-1',
      homeTeamId: 'cu-tottenham',
      awayTeamId: 'cu-man-city',
      groundId: 'cu-wembley',
      homeTeamName: 'Tottenham Hotspur',
      awayTeamName: 'Manchester City',
      groundName: 'Wembley Stadium',
      localDate: '2018-04-14',
      status: 'played',
      homeRt: 1,
      awayRt: 3,
      source: 'manual',
      groundSource: 'home_ground_history',
    });

    // Rewrite history: pretend Spurs never left White Hart Lane.
    await t.db.delete(teamHomeGrounds).where(eq(teamHomeGrounds.teamId, 'cu-tottenham'));
    await t.db
      .insert(teamHomeGrounds)
      .values({ id: 'rewrite', teamId: 'cu-tottenham', groundId: 'cu-white-hart-lane' });

    const [row] = await t.db.select().from(attendances).where(eq(attendances.id, 'att-1'));
    expect(row?.groundId).toBe('cu-wembley');
    expect(row?.groundName).toBe('Wembley Stadium');
  });
});
