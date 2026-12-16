import { describe, expect, it } from 'vitest';
import { kmBetween } from '@/lib/geo';
import { explore, explorerOptions, explorerVisits, NO_FILTERS, shadingCode } from '@/lib/map-explorer';
import { insightRow } from '../helpers/rows';

const home = { latitude: 51.5, longitude: -0.1 };
const emirates = { city: 'London', countryCode: 'GB-ENG', latitude: 51.555, longitude: -0.108 };
const ninian = { city: 'Cardiff', countryCode: 'GB-WLS', latitude: 51.473, longitude: -3.203 };
const bernabeu = { city: 'Madrid', countryCode: 'ES', latitude: 40.453, longitude: -3.688 };

const rows = [
  insightRow({ localDate: '2022-08-06', groundId: 'emirates', groundName: 'Emirates Stadium', ground: emirates }),
  insightRow({ localDate: '2023-02-11', groundId: 'cardiff', groundName: 'Cardiff City Stadium', ground: ninian }),
  insightRow({ localDate: '2023-09-02', groundId: 'emirates', groundName: 'Emirates Stadium', ground: emirates }),
  insightRow({ localDate: '2024-04-21', groundId: 'bernabeu', groundName: 'Santiago Bernabéu', ground: bernabeu }),
  insightRow({ localDate: '2024-05-01', groundId: 'bernabeu', groundName: 'Bernabéu', ground: bernabeu, status: 'postponed' }),
];
const visits = explorerVisits(rows);

describe('explorerVisits', () => {
  it('keeps counted matches only, oldest first', () => {
    expect(visits.map((v) => v.date)).toEqual(['2022-08-06', '2023-02-11', '2023-09-02', '2024-04-21']);
    expect(visits[0]).toMatchObject({ groundId: 'emirates', name: 'Emirates Stadium', city: 'London', countryCode: 'GB-ENG' });
  });
});

describe('explorerOptions', () => {
  it('offers the years oldest first and the countries by matches', () => {
    expect(explorerOptions(visits)).toEqual({ years: [2022, 2023, 2024], countries: ['GB-ENG', 'ES', 'GB-WLS'] });
  });

  it('is empty for an empty log', () => {
    expect(explorerOptions([])).toEqual({ years: [], countries: [] });
  });
});

describe('explore', () => {
  it('with no filters, shows every ground with its first and last visit', () => {
    const view = explore(visits, NO_FILTERS);
    expect(view.grounds.map((g) => [g.id, g.visits])).toEqual([
      ['emirates', 2],
      ['cardiff', 1],
      ['bernabeu', 1],
    ]);
    expect(view.grounds[0]).toMatchObject({ firstVisit: '2022-08-06', lastVisit: '2023-09-02', km: null });
    expect(view.facts).toEqual({ grounds: 3, matches: 4, countries: 3, newGrounds: 3, farthest: null, roundTripKm: null });
    expect(view.shadedCountries).toEqual(['ES', 'GB']);
  });

  it('filters by year and counts grounds first visited that year as new', () => {
    const view = explore(visits, { ...NO_FILTERS, year: 2023 });
    expect(view.grounds.map((g) => g.id)).toEqual(['cardiff', 'emirates']);
    expect(view.facts).toMatchObject({ grounds: 2, matches: 2, newGrounds: 1 }); // the Emirates was new in 2022
  });

  it('filters by country, as stored (England and Wales apart)', () => {
    const view = explore(visits, { ...NO_FILTERS, country: 'GB-WLS' });
    expect(view.grounds.map((g) => g.id)).toEqual(['cardiff']);
    expect(view.shadedCountries).toEqual(['GB']);
  });

  it('plays the timeline: only matches up to the year', () => {
    expect(explore(visits, { ...NO_FILTERS, upToYear: 2022 }).grounds.map((g) => g.id)).toEqual(['emirates']);
    const to2023 = explore(visits, { ...NO_FILTERS, upToYear: 2023 });
    expect(to2023.facts).toMatchObject({ grounds: 2, matches: 3, newGrounds: 2 });
  });

  it('with a home location, finds the farthest ground and the round trips', () => {
    const view = explore(visits, NO_FILTERS, home);
    expect(view.facts.farthest).toEqual({ groundId: 'bernabeu', name: 'Santiago Bernabéu', km: Math.round(kmBetween(home, bernabeu)) });
    const oneWay = 2 * kmBetween(home, emirates) + kmBetween(home, ninian) + kmBetween(home, bernabeu);
    expect(view.facts.roundTripKm).toBe(Math.round(oneWay * 2));
    expect(view.grounds.find((g) => g.id === 'cardiff')!.km).toBeCloseTo(kmBetween(home, ninian), 6);
  });

  it('keeps the newest name and handles visits out of order', () => {
    const renamed = explorerVisits([
      insightRow({ localDate: '2021-01-01', groundId: 'x', groundName: 'New Name', ground: emirates }),
      insightRow({ localDate: '2019-01-01', groundId: 'x', groundName: 'Old Name', ground: emirates }),
    ]).reverse(); // newest first, to check the order doesn't matter
    const [ground] = explore(renamed, NO_FILTERS).grounds;
    expect(ground).toMatchObject({ name: 'New Name', firstVisit: '2019-01-01', lastVisit: '2021-01-01', visits: 2 });
  });

  it('with nothing left after the filters, has no grounds and no distance', () => {
    const view = explore(visits, { ...NO_FILTERS, year: 1999 }, home);
    expect(view.grounds).toEqual([]);
    expect(view.facts).toEqual({ grounds: 0, matches: 0, countries: 0, newGrounds: 0, farthest: null, roundTripKm: null });
  });
});

describe('shadingCode', () => {
  it('maps a UK nation to the UK and leaves other codes alone', () => {
    expect(shadingCode('GB-ENG')).toBe('GB');
    expect(shadingCode('es')).toBe('ES');
  });
});
