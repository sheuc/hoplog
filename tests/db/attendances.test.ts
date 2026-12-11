// The attendances service: duplicates, isolation between users, copied names.

import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { eq } from 'drizzle-orm';
import { groundNames, teams, user } from '@/db/schema';
import type { AttendanceInput } from '@/lib/types';
import {
  createAttendance,
  deleteAttendance,
  getAttendance,
  listAttendances,
  listFacets,
  setHidden,
  updateAttendance,
  updateNamesFromCatalog,
} from '@/server/attendances';
import { createGround, createTeam } from '@/server/catalog';
import { createTestDb, type TestDb } from '../helpers/db';

const TODAY = '2026-12-11';
const ALICE = 'alice';
const BOB = 'bob';

let t: TestDb;
beforeAll(async () => {
  t = await createTestDb();
  await t.db.insert(user).values([
    { id: ALICE, name: 'Alice', email: 'alice@example.test' },
    { id: BOB, name: 'Bob', email: 'bob@example.test' },
  ]);
});
afterAll(async () => {
  await t.drop();
});

function match(overrides: Partial<AttendanceInput> = {}): AttendanceInput {
  return {
    localDate: '2018-04-14',
    homeTeamId: 'cu-tottenham',
    awayTeamId: 'cu-man-city',
    groundId: 'cu-wembley',
    groundSource: 'home_ground_history',
    competitionId: 'eng-1',
    status: 'played',
    score: { rt: [1, 3] },
    source: 'manual',
    ...overrides,
  };
}

async function created(userId: string, input: AttendanceInput) {
  const result = await createAttendance(t.db, userId, input, TODAY);
  if (!('ok' in result)) throw new Error(`expected ok, got ${JSON.stringify(result)}`);
  return result.ok;
}

describe('create', () => {
  it('copies the team names and the ground name on the match date', async () => {
    const a = await created(ALICE, match({ localDate: '2010-05-05', homeTeamId: 'cu-man-city', awayTeamId: 'cu-tottenham', groundId: 'cu-city-of-manchester-stadium' }));
    expect(a).toMatchObject({
      homeTeamName: 'Manchester City',
      awayTeamName: 'Tottenham Hotspur',
      groundName: 'City of Manchester Stadium', // renamed Etihad Stadium in 2011
      score: { rt: [1, 3] },
      hidden: false,
    });
  });

  it('stores extra time and shootout kicks separately', async () => {
    const a = await created(ALICE, match({ localDate: '2019-01-01', score: { rt: [1, 1], et: [1, 0], pen: [4, 3] } }));
    expect(a.score).toEqual({ rt: [1, 1], et: [1, 0], pen: [4, 3] });
  });

  it('refuses the same match twice and names the existing one', async () => {
    const first = await created(ALICE, match({ localDate: '2018-02-01' }));
    const again = await createAttendance(t.db, ALICE, match({ localDate: '2018-02-01', confirmNearDuplicate: true }), TODAY);
    expect(again).toEqual({ alreadyLogged: first.id });
  });

  it('asks before saving the same two teams a day either side, unless confirmed', async () => {
    const first = await created(ALICE, match({ localDate: '2018-03-10' }));
    const near = await createAttendance(t.db, ALICE, match({ localDate: '2018-03-11' }), TODAY);
    expect('nearDuplicate' in near && near.nearDuplicate.map((a) => a.id)).toEqual([first.id]);

    const swapped = await createAttendance(
      t.db,
      ALICE,
      match({ localDate: '2018-03-09', homeTeamId: 'cu-man-city', awayTeamId: 'cu-tottenham' }),
      TODAY,
    );
    expect('nearDuplicate' in swapped).toBe(true);

    const confirmed = await createAttendance(t.db, ALICE, match({ localDate: '2018-03-11', confirmNearDuplicate: true }), TODAY);
    expect('ok' in confirmed).toBe(true);
  });

  it('lets approximate dates repeat', async () => {
    const month = match({ localDate: '2005-04-01', datePrecision: 'month', score: null });
    await created(ALICE, month);
    expect('ok' in (await createAttendance(t.db, ALICE, month, TODAY))).toBe(true);
  });

  it('lets another user log the same match', async () => {
    await created(BOB, match({ localDate: '2018-02-01' }));
  });

  it('rejects unknown teams, grounds and competitions', async () => {
    const result = await createAttendance(
      t.db,
      ALICE,
      match({ homeTeamId: 'nope', groundId: 'nowhere', competitionId: 'xx-9' }),
      TODAY,
    );
    expect('invalid' in result && result.invalid.map((i) => i.path[0])).toEqual(['homeTeamId', 'groundId', 'competitionId']);
  });

  it('rejects input that breaks the shared validation rules', async () => {
    const result = await createAttendance(t.db, ALICE, match({ status: 'postponed', score: { rt: [0, 0] } }), TODAY);
    expect('invalid' in result && result.invalid[0]?.path).toEqual(['score']);
    const future = await createAttendance(t.db, ALICE, match({ localDate: '2026-12-13' }), TODAY);
    expect('invalid' in future).toBe(true);
  });
});

describe('teams and grounds a user created', () => {
  it('can be used by their creator only', async () => {
    const team = await createTeam(t.db, BOB, { name: 'Sunday League XI', countryCode: 'gb-eng' });
    expect(team.countryCode).toBe('GB-ENG');
    const ground = await createGround(t.db, BOB, {
      name: 'Hackney Marshes',
      latitude: 51.5586,
      longitude: -0.0275,
      countryCode: 'GB-ENG',
    });

    const bobs = await createAttendance(t.db, BOB, match({ localDate: '2024-09-01', homeTeamId: team.id, groundId: ground.id, groundSource: 'user' }), TODAY);
    expect('ok' in bobs && bobs.ok.groundName).toBe('Hackney Marshes');

    const alices = await createAttendance(t.db, ALICE, match({ localDate: '2024-09-01', homeTeamId: team.id, groundId: ground.id }), TODAY);
    expect('invalid' in alices && alices.invalid.map((i) => i.path[0])).toEqual(['homeTeamId', 'groundId']);
  });
});

describe('one user can’t reach another’s data', () => {
  it('get, update, hide and delete all see nothing', async () => {
    const a = await created(ALICE, match({ localDate: '2017-01-01' }));
    expect(await getAttendance(t.db, BOB, a.id)).toBeNull();
    expect(await updateAttendance(t.db, BOB, a.id, { notes: 'mine now' }, TODAY)).toEqual({ notFound: true });
    expect(await setHidden(t.db, BOB, a.id, true)).toBe(false);
    expect(await deleteAttendance(t.db, BOB, a.id)).toBe(false);
    expect(await updateNamesFromCatalog(t.db, BOB, a.id)).toBeNull();
    expect((await listAttendances(t.db, BOB)).some((x) => x.id === a.id)).toBe(false);
    expect(await getAttendance(t.db, ALICE, a.id)).toMatchObject({ hidden: false, notes: null });
  });
});

describe('update', () => {
  it('re-validates the whole match and copies only changed names', async () => {
    const a = await created(ALICE, match({ localDate: '2016-08-01', groundId: 'cu-white-hart-lane' }));
    await t.db.update(teams).set({ name: 'Spurs FC' }).where(eq(teams.id, 'cu-tottenham'));
    try {
      const scored = await updateAttendance(t.db, ALICE, a.id, { score: { rt: [2, 0] }, notes: ' great ' }, TODAY);
      expect('ok' in scored && scored.ok).toMatchObject({ score: { rt: [2, 0] }, notes: 'great', homeTeamName: 'Tottenham Hotspur' });

      const moved = await updateAttendance(t.db, ALICE, a.id, { groundId: 'cu-wembley', groundSource: 'user' }, TODAY);
      expect('ok' in moved && moved.ok.groundName).toBe('Wembley Stadium');

      const bad = await updateAttendance(t.db, ALICE, a.id, { status: 'cancelled' }, TODAY);
      expect('invalid' in bad).toBe(true); // a cancelled match can't keep its score

      const cleared = await updateAttendance(t.db, ALICE, a.id, { status: 'cancelled', score: null }, TODAY);
      expect('ok' in cleared && cleared.ok.score).toBeNull();
    } finally {
      await t.db.update(teams).set({ name: 'Tottenham Hotspur' }).where(eq(teams.id, 'cu-tottenham'));
    }
  });

  it('refuses a change that makes it a duplicate', async () => {
    const a = await created(ALICE, match({ localDate: '2015-01-10' }));
    const b = await created(ALICE, match({ localDate: '2015-02-10' }));
    expect(await updateAttendance(t.db, ALICE, b.id, { localDate: '2015-01-10' }, TODAY)).toEqual({ alreadyLogged: a.id });
  });

  it('rejects fields it doesn’t know, including hidden', async () => {
    const a = await created(ALICE, match({ localDate: '2015-03-10' }));
    expect('invalid' in (await updateAttendance(t.db, ALICE, a.id, { hidden: true }, TODAY))).toBe(true);
  });
});

describe('update names', () => {
  it('copies the current team names and the ground name on the match date', async () => {
    const a = await created(ALICE, match({ localDate: '2011-08-01', homeTeamId: 'cu-man-city', awayTeamId: 'cu-tottenham', groundId: 'cu-city-of-manchester-stadium' }));
    expect(a.groundName).toBe('Etihad Stadium');
    await t.db.update(teams).set({ name: 'Man City FC' }).where(eq(teams.id, 'cu-man-city'));
    await t.db.update(groundNames).set({ name: 'Etihad' }).where(eq(groundNames.name, 'Etihad Stadium'));
    try {
      expect(await getAttendance(t.db, ALICE, a.id)).toMatchObject({ homeTeamName: 'Manchester City', groundName: 'Etihad Stadium' });
      const updated = await updateNamesFromCatalog(t.db, ALICE, a.id);
      expect(updated).toMatchObject({ homeTeamName: 'Man City FC', awayTeamName: 'Tottenham Hotspur', groundName: 'Etihad' });
    } finally {
      await t.db.update(teams).set({ name: 'Manchester City' }).where(eq(teams.id, 'cu-man-city'));
      await t.db.update(groundNames).set({ name: 'Etihad Stadium' }).where(eq(groundNames.name, 'Etihad'));
    }
  });
});

describe('list, hide and delete', () => {
  it('filters by year and competition, newest first', async () => {
    await created(BOB, match({ localDate: '2023-05-01', competitionId: 'eng-1' }));
    await created(BOB, match({ localDate: '2023-09-01', homeTeamId: 'cu-inter', awayTeamId: 'cu-milan', groundId: 'cu-san-siro', competitionId: 'ita-1' }));
    await created(BOB, match({ localDate: '2022-05-01', competitionId: null }));

    const in2023 = await listAttendances(t.db, BOB, { year: 2023 });
    expect(in2023.map((a) => a.localDate)).toEqual(['2023-09-01', '2023-05-01']);
    const serieA = await listAttendances(t.db, BOB, { competitionId: 'ita-1' });
    expect(serieA.map((a) => a.homeTeamName)).toEqual(['Inter']);

    const facets = await listFacets(t.db, BOB);
    expect(facets.years.slice(0, 3)).toEqual([2024, 2023, 2022]);
    expect(facets.competitions.map((c) => c.id)).toEqual(['eng-1', 'ita-1']);
  });

  it('hides, shows and deletes', async () => {
    const a = await created(ALICE, match({ localDate: '2014-04-04' }));
    expect(await setHidden(t.db, ALICE, a.id, true)).toBe(true);
    expect((await getAttendance(t.db, ALICE, a.id))?.hidden).toBe(true);
    expect(await setHidden(t.db, ALICE, a.id, false)).toBe(true);
    expect(await deleteAttendance(t.db, ALICE, a.id)).toBe(true);
    expect(await getAttendance(t.db, ALICE, a.id)).toBeNull();
    expect(await deleteAttendance(t.db, ALICE, a.id)).toBe(false);
  });
});
