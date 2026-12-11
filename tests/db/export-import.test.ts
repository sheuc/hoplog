// Export and import: a round trip through a freshly seeded database gives the
// same log and stats; importing again creates nothing; references the
// catalog no longer has are found by name or recreated.

import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { eq } from 'drizzle-orm';
import { grounds, teams, user } from '@/db/schema';
import type { ExportFile } from '@/lib/export-format';
import { computeStats } from '@/lib/stats';
import type { Attendance, AttendanceInput } from '@/lib/types';
import { createAttendance, listAttendances } from '@/server/attendances';
import { createGround, createTeam } from '@/server/catalog';
import { buildExport, importExport, metresBetween } from '@/server/export-import';
import { addGround, createCollection, listCollections } from '@/server/collections';
import { addToWishlist, listWishlist } from '@/server/wishlist';
import { createTestDb, type TestDb } from '../helpers/db';

const TODAY = '2026-12-11';
const NOW = new Date('2026-12-11T12:00:00Z');
const ALICE = 'alice';
const BOB = 'bob';

let source: TestDb;
let file: ExportFile;

async function log(db: TestDb, userId: string, input: AttendanceInput): Promise<Attendance> {
  const result = await createAttendance(db.db, userId, { ...input, confirmNearDuplicate: true }, TODAY);
  if (!('ok' in result)) throw new Error(`expected ok, got ${JSON.stringify(result)}`);
  return result.ok;
}

/** What should survive a round trip: everything but IDs and update times. */
function comparable(list: Attendance[]) {
  return list
    .map((a) => ({
      localDate: a.localDate,
      datePrecision: a.datePrecision,
      kickoffUtc: a.kickoffUtc,
      homeTeamName: a.homeTeamName,
      awayTeamName: a.awayTeamName,
      groundName: a.groundName,
      groundSource: a.groundSource,
      competitionId: a.competitionId,
      stageLabel: a.stageLabel,
      status: a.status,
      score: a.score,
      source: a.source,
      sourceMatchId: a.sourceMatchId,
      hidden: a.hidden,
      notes: a.notes,
      rating: a.rating,
      checkedIn: a.checkedIn,
      createdAt: a.createdAt,
    }))
    .sort((x, y) => x.localDate.localeCompare(y.localDate) || x.homeTeamName.localeCompare(y.homeTeamName));
}

let ownTeamId: string;
let ownGroundId: string;

beforeAll(async () => {
  source = await createTestDb();
  await source.db.insert(user).values([
    { id: ALICE, name: 'Alice', email: 'alice@example.test', handle: 'alice' },
    { id: BOB, name: 'Bob', email: 'bob@example.test' },
  ]);
  ownTeamId = (await createTeam(source.db, ALICE, { name: 'Sunday Rovers', countryCode: 'GB-ENG' })).id;
  ownGroundId = (
    await createGround(source.db, ALICE, {
      name: 'Hackney Marshes Pitch 7',
      latitude: 51.5536,
      longitude: -0.0275,
      city: 'London',
      countryCode: 'GB-ENG',
    })
  ).id;

  await log(source, ALICE, {
    localDate: '2018-04-14',
    homeTeamId: 'cu-tottenham',
    awayTeamId: 'cu-man-city',
    groundId: 'cu-wembley',
    groundSource: 'home_ground_history',
    competitionId: 'eng-1',
    status: 'played',
    score: { rt: [1, 3] },
    source: 'lookup',
    sourceMatchId: 4242,
    kickoffUtc: '2018-04-14T16:30:00.000Z',
    notes: 'Private note',
    rating: 5,
    checkedIn: true,
  });
  const cupNight = await log(source, ALICE, {
    localDate: '2019-01-01',
    homeTeamId: 'cu-inter',
    awayTeamId: 'cu-milan',
    groundId: 'cu-san-siro',
    groundSource: 'user',
    status: 'played',
    score: { rt: [1, 1], et: [1, 0], pen: [4, 3] },
    stageLabel: 'Final',
    source: 'manual',
  });
  await log(source, ALICE, {
    localDate: '2023-10-01',
    datePrecision: 'month',
    homeTeamId: ownTeamId,
    awayTeamId: 'cu-boca',
    groundId: ownGroundId,
    groundSource: 'user',
    status: 'played',
    source: 'manual',
  });
  await log(source, BOB, {
    localDate: '2020-02-02',
    homeTeamId: 'cu-boca',
    awayTeamId: 'cu-river',
    groundId: 'cu-wembley',
    groundSource: 'user',
    status: 'played',
    source: 'manual',
  });
  const { setHidden } = await import('@/server/attendances');
  await setHidden(source.db, ALICE, cupNight.id, true);
  await addToWishlist(source.db, ALICE, 'cu-bombonera');
  await addToWishlist(source.db, ALICE, ownGroundId);
  const list = await createCollection(source.db, ALICE, { name: 'Away days', deadline: '2027-05-31' });
  if (!('ok' in list)) throw new Error('expected a list');
  await addGround(source.db, ALICE, list.ok, 'cu-bombonera');
  await addGround(source.db, ALICE, list.ok, ownGroundId);
  await createCollection(source.db, ALICE, { name: 'Empty', deadline: null });

  file = await buildExport(source.db, ALICE, NOW);
});

afterAll(async () => {
  await source.drop();
});

describe('export', () => {
  it('holds only this user’s log, with own entities by exportId and catalog ones by catalogId', () => {
    expect(file).toMatchObject({
      format: 'match-tracker-export',
      version: 1,
      exportedAt: NOW.toISOString(),
      user: { displayName: 'Alice', handle: 'alice' },
    });
    expect(file.attendances).toHaveLength(3);
    expect(file.teams).toEqual([{ exportId: ownTeamId, name: 'Sunday Rovers', countryCode: 'GB-ENG', kind: 'club' }]);
    expect(file.grounds).toEqual([
      expect.objectContaining({ exportId: ownGroundId, name: 'Hackney Marshes Pitch 7', city: 'London' }),
    ]);
    const own = file.attendances.find((a) => a.datePrecision === 'month')!;
    expect(own.home).toEqual({ exportId: ownTeamId });
    expect(own.away).toEqual({ catalogId: 'cu-boca', name: 'Boca Juniors', countryCode: 'AR', kind: 'club' });
    expect(own.ground).toEqual({ exportId: ownGroundId });
    // Notes and hidden are the owner's own data, so they're in the backup.
    expect(file.attendances.find((a) => a.notes === 'Private note')).toBeDefined();
    expect(file.attendances.find((a) => a.hidden)).toBeDefined();
    expect(JSON.stringify(file)).not.toContain('River Plate');
  });

  it('records when the user last exported', async () => {
    const [row] = await source.db.select({ at: user.lastExportedAt }).from(user).where(eq(user.id, ALICE));
    expect(row?.at?.toISOString()).toBe(NOW.toISOString());
  });
});

describe('import', () => {
  it('into a freshly seeded database gives the same log and stats; again creates nothing', async () => {
    const fresh = await createTestDb(); // the template is migrated and seeded: a reset database
    try {
      await fresh.db.insert(user).values({ id: 'alice-2', name: 'Alice', email: 'alice@example.test' });
      expect(await importExport(fresh.db, 'alice-2', file, TODAY)).toEqual({
        ok: { created: 3, skipped: 0, failed: [] },
      });

      const before = await listAttendances(source.db, ALICE, {});
      const after = await listAttendances(fresh.db, 'alice-2', {});
      expect(comparable(after)).toEqual(comparable(before));
      for (const view of ['private', 'public'] as const) {
        expect(computeStats(after, { view })).toEqual(computeStats(before, { view }));
      }

      expect(after.find((a) => a.rating === 5)).toMatchObject({ checkedIn: true });
      expect((await listWishlist(fresh.db, 'alice-2', TODAY)).map((w) => w.name).sort()).toEqual([
        'Estadio Alberto J. Armando',
        'Hackney Marshes Pitch 7',
      ]);

      const lists = await listCollections(fresh.db, 'alice-2', TODAY);
      // One transaction gives every ground the same added time, so compare them sorted.
      expect(lists.map((l) => [l.name, l.deadline, l.grounds.map((g) => g.name).sort()])).toEqual([
        ['Away days', '2027-05-31', ['Estadio Alberto J. Armando', 'Hackney Marshes Pitch 7']],
        ['Empty', null, []],
      ]);

      expect(await importExport(fresh.db, 'alice-2', file, TODAY)).toEqual({
        ok: { created: 0, skipped: 3, failed: [] },
      });
      expect(await listWishlist(fresh.db, 'alice-2', TODAY)).toHaveLength(2);
      // Lists merge by name rather than doubling up.
      expect((await listCollections(fresh.db, 'alice-2', TODAY)).map((l) => [l.name, l.grounds.length])).toEqual([
        ['Away days', 2],
        ['Empty', 0],
      ]);
      const ownTeams = await fresh.db.select().from(teams).where(eq(teams.createdByUserId, 'alice-2'));
      const ownGrounds = await fresh.db.select().from(grounds).where(eq(grounds.createdByUserId, 'alice-2'));
      expect(ownTeams).toHaveLength(1);
      expect(ownGrounds).toHaveLength(1);
    } finally {
      await fresh.drop();
    }
  });

  it('exports ratings, check-ins, the wishlist and ground lists', () => {
    expect(file.attendances.find((a) => a.localDate === '2018-04-14')).toMatchObject({ rating: 5, checkedIn: true });
    expect(file.wishlist).toEqual([expect.objectContaining({ catalogId: 'cu-bombonera' }), { exportId: ownGroundId }]);
    expect(file.collections).toEqual([
      { name: 'Away days', deadline: '2027-05-31', grounds: [expect.objectContaining({ catalogId: 'cu-bombonera' }), { exportId: ownGroundId }] },
      { name: 'Empty', deadline: null, grounds: [] },
    ]);
  });

  it('accepts a file from before ratings, check-ins and the wishlist', async () => {
    const fresh = await createTestDb();
    try {
      await fresh.db.insert(user).values({ id: 'old', name: 'Old', email: 'old@example.test' });
      const older = {
        ...file,
        wishlist: undefined,
        collections: undefined,
        attendances: file.attendances.map((a) => {
          const rest: Partial<typeof a> = { ...a };
          delete rest.rating;
          delete rest.checkedIn;
          return rest;
        }),
      };
      expect(await importExport(fresh.db, 'old', JSON.parse(JSON.stringify(older)), TODAY)).toEqual({
        ok: { created: 3, skipped: 0, failed: [] },
      });
      const imported = await listAttendances(fresh.db, 'old', {});
      expect(imported.every((a) => a.rating === null && !a.checkedIn)).toBe(true);
      expect(await listWishlist(fresh.db, 'old', TODAY)).toEqual([]);
      expect(await listCollections(fresh.db, 'old', TODAY)).toEqual([]);
    } finally {
      await fresh.drop();
    }
  });

  it('back into the same account skips everything and duplicates no team or ground', async () => {
    expect(await importExport(source.db, ALICE, file, TODAY)).toEqual({ ok: { created: 0, skipped: 3, failed: [] } });
    expect(await source.db.select().from(teams).where(eq(teams.createdByUserId, ALICE))).toHaveLength(1);
    expect(await source.db.select().from(grounds).where(eq(grounds.createdByUserId, ALICE))).toHaveLength(1);
  });

  it('treats an own ground with the same name within 100 m as the same ground', async () => {
    const moved: ExportFile = {
      ...file,
      grounds: file.grounds.map((g) => ({ ...g, latitude: g.latitude + 0.0005 })), // about 55 m north
      attendances: file.attendances.map((a) => ({ ...a, localDate: a.datePrecision === 'month' ? '2022-05-01' : a.localDate })),
    };
    const result = await importExport(source.db, ALICE, moved, TODAY);
    expect(result).toEqual({ ok: { created: 1, skipped: 2, failed: [] } });
    expect(await source.db.select().from(grounds).where(eq(grounds.createdByUserId, ALICE))).toHaveLength(1);

    const far: ExportFile = {
      ...moved,
      grounds: file.grounds.map((g) => ({ ...g, latitude: g.latitude + 0.01 })), // about 1.1 km
      attendances: moved.attendances.map((a) => ({ ...a, localDate: a.datePrecision === 'month' ? '2021-05-01' : a.localDate })),
    };
    expect(await importExport(source.db, ALICE, far, TODAY)).toEqual({ ok: { created: 1, skipped: 2, failed: [] } });
    expect(await source.db.select().from(grounds).where(eq(grounds.createdByUserId, ALICE))).toHaveLength(2);
  });

  it('finds a catalog team by name and country when its ID is gone, else makes a user copy', async () => {
    const fresh = await createTestDb();
    try {
      await fresh.db.insert(user).values({ id: 'carol', name: 'Carol', email: 'carol@example.test' });
      const renamed: ExportFile = {
        ...file,
        attendances: [
          {
            ...file.attendances.find((a) => a.competitionId === 'eng-1')!,
            home: { catalogId: 'old-id-spurs', name: 'Spurs', countryCode: 'GB-ENG', kind: 'club' },
            away: { catalogId: 'old-id-gone', name: 'Northfield Town', countryCode: 'GB-ENG', kind: 'club' },
            ground: {
              catalogId: 'old-id-ground',
              name: 'Wembley Stadium',
              city: 'London',
              countryCode: 'GB-ENG',
              latitude: 51.556,
              longitude: -0.2796,
            },
          },
        ],
      };
      expect(await importExport(fresh.db, 'carol', renamed, TODAY)).toEqual({ ok: { created: 1, skipped: 0, failed: [] } });
      const [a] = await listAttendances(fresh.db, 'carol', {});
      expect(a?.homeTeamId).toBe('cu-tottenham'); // matched on the short name
      expect(a?.groundId).toBe('cu-wembley');
      const copies = await fresh.db.select().from(teams).where(eq(teams.createdByUserId, 'carol'));
      expect(copies.map((t) => t.name)).toEqual(['Northfield Town']);
      expect(a?.awayTeamId).toBe(copies[0]?.id);
    } finally {
      await fresh.drop();
    }
  });

  it('reports rows it can’t import by index, and still imports the rest', async () => {
    const fresh = await createTestDb();
    try {
      await fresh.db.insert(user).values({ id: 'dan', name: 'Dan', email: 'dan@example.test' });
      const [first, second, third] = file.attendances;
      const mixed: ExportFile = {
        ...file,
        attendances: [
          { ...first!, competitionId: 'no-such-league' },
          { ...second!, localDate: '2099-01-01' },
          { ...third!, home: { exportId: 'not-in-file' } },
          { ...first!, home: { catalogId: 'cu-inter', name: 'Inter', countryCode: 'IT', kind: 'club' }, away: { catalogId: 'cu-inter', name: 'Inter', countryCode: 'IT', kind: 'club' } },
          second!,
        ],
      };
      const result = await importExport(fresh.db, 'dan', mixed, TODAY);
      expect(result).toMatchObject({ ok: { created: 1, skipped: 0 } });
      const failed = 'ok' in result ? result.ok.failed : [];
      expect(failed.map((f) => f.index)).toEqual([0, 1, 2, 3]);
      expect(failed[0]?.reason).toBe('Unknown competition no-such-league');
      expect(failed[1]?.reason).toContain('The date is in the future');
      expect(failed[2]?.reason).toContain('not-in-file');
      // A bad row creates no teams or grounds.
      expect(await fresh.db.select().from(teams).where(eq(teams.createdByUserId, 'dan'))).toHaveLength(0);
    } finally {
      await fresh.drop();
    }
  });

  it('refuses a file that isn’t an export', async () => {
    const result = await importExport(source.db, ALICE, { format: 'something-else' }, TODAY);
    expect(result).toMatchObject({ invalid: expect.arrayContaining([expect.objectContaining({ path: ['format'] })]) });
    expect(await importExport(source.db, ALICE, null, TODAY)).toHaveProperty('invalid');
  });
});

describe('metresBetween', () => {
  it('measures short distances', () => {
    const a = { latitude: 51.5, longitude: 0 };
    expect(metresBetween(a, a)).toBe(0);
    expect(metresBetween(a, { latitude: 51.5009, longitude: 0 })).toBeCloseTo(100, -1);
  });
});
