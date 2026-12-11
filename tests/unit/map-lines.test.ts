import { describe, expect, it } from 'vitest';
import { greatCircle, kmBetween } from '@/lib/geo';
import { journeyLines, visitorSummary } from '@/lib/map-lines';
import { insightRow } from '../helpers/rows';

const london = { latitude: 51.5, longitude: -0.1 };
const manchester = { latitude: 53.48, longitude: -2.2 };

describe('greatCircle', () => {
  it('starts and ends at the two points', () => {
    const path = greatCircle(london, manchester, 8);
    expect(path).toHaveLength(9);
    expect(path[0]![0]).toBeCloseTo(-0.1, 6);
    expect(path[0]![1]).toBeCloseTo(51.5, 6);
    expect(path.at(-1)![0]).toBeCloseTo(-2.2, 6);
    expect(path.at(-1)![1]).toBeCloseTo(53.48, 6);
  });

  it('keeps every point on the route: the legs add up to the whole distance', () => {
    const path = greatCircle(london, { latitude: 40.7, longitude: -74 }, 16).map(([longitude, latitude]) => ({ latitude, longitude }));
    const legs = path.slice(1).reduce((km, p, i) => km + kmBetween(path[i]!, p), 0);
    expect(legs).toBeCloseTo(kmBetween(london, { latitude: 40.7, longitude: -74 }), 0);
  });

  it('crosses the date line the short way, with unwrapped longitudes', () => {
    const path = greatCircle({ latitude: 35.7, longitude: 139.7 }, { latitude: 37.8, longitude: -122.4 }, 8);
    for (let i = 1; i < path.length; i++) expect(Math.abs(path[i]![0] - path[i - 1]![0])).toBeLessThan(180);
    expect(path.at(-1)![0]).toBeCloseTo(237.6, 6); // -122.4 + 360
  });

  it('draws the same point, or opposite points, as a plain two-point line', () => {
    expect(greatCircle(london, london)).toHaveLength(2);
    expect(greatCircle({ latitude: 0, longitude: 0 }, { latitude: 0, longitude: 180 })).toHaveLength(2);
  });
});

describe('journeyLines', () => {
  it('gives one line per ground, weighted and labelled by visits', () => {
    const lines = journeyLines(london, [
      { id: 'a', name: 'Old Trafford', latitude: 53.46, longitude: -2.29, visits: 3 },
      { id: 'b', name: 'Anfield', latitude: 53.43, longitude: -2.96, visits: 1 },
    ]);
    expect(lines.map((l) => [l.id, l.weight, l.label])).toEqual([
      ['journey:a', 3, 'Old Trafford · 3 visits'],
      ['journey:b', 1, 'Anfield · 1 visit'],
    ]);
  });
});

describe('visitorSummary', () => {
  const at = { latitude: 54.97, longitude: -1.62 };
  const rows = [
    insightRow({ localDate: '2023-02-12', homeTeamId: 'new', awayTeamId: 'sun', awayTeamName: 'Sunderland', groundId: 'sjp', groundName: 'St James’ Park', score: { rt: [3, 0] }, ground: { city: null, countryCode: 'GB-ENG', ...at } }),
    insightRow({ localDate: '2024-03-09', homeTeamId: 'new', awayTeamId: 'sun', awayTeamName: 'Sunderland AFC', groundId: 'sjp', groundName: 'St James’ Park', score: { rt: [1, 1] }, ground: { city: null, countryCode: 'GB-ENG', ...at } }),
    insightRow({ localDate: '2024-05-01', homeTeamId: 'new', awayTeamId: 'ars', awayTeamName: 'Arsenal', groundId: 'sjp', groundName: 'St James’ Park', score: { rt: [0, 2] }, ground: { city: null, countryCode: 'GB-ENG', ...at } }),
    insightRow({ localDate: '2024-06-01', homeTeamId: 'new', awayTeamId: 'che', awayTeamName: 'Chelsea', groundId: 'sjp', status: 'postponed', score: null }),
    insightRow({ localDate: '2024-07-01', homeTeamId: 'sun', awayTeamId: 'new', groundId: 'sol' }), // away: not a visit
  ];
  const awayGround = (team: string) => (team === 'sun' ? { latitude: 54.91, longitude: -1.39 } : null);

  it('counts the home club’s home matches per visiting club, with its record', () => {
    const summary = visitorSummary(rows, 'new', awayGround);
    expect(summary.matches).toBe(3);
    expect(summary.visitors).toEqual([
      { teamId: 'sun', name: 'Sunderland AFC', matches: 2, won: 1, drawn: 1, lost: 0, lastSeen: '2024-03-09', lastSeenPrecision: 'day' },
      { teamId: 'ars', name: 'Arsenal', matches: 1, won: 0, drawn: 0, lost: 1, lastSeen: '2024-05-01', lastSeenPrecision: 'day' },
    ]);
    expect(summary.grounds).toEqual([{ id: 'sjp', name: 'St James’ Park', ...at, visits: 3 }]);
  });

  it('draws one line per visiting club and ground, thicker for repeats, and none without a known away ground', () => {
    const { lines } = visitorSummary(rows, 'new', awayGround);
    expect(lines.map((l) => [l.id, l.weight, l.label])).toEqual([['visitor:sun:sjp', 2, 'Sunderland AFC · 2 visits']]);
    expect(lines[0]!.path[0]![0]).toBeCloseTo(-1.39, 6);
    expect(lines[0]!.path[0]![1]).toBeCloseTo(54.91, 6);
  });

  it('is empty for a club never seen at home', () => {
    expect(visitorSummary(rows, 'zzz', awayGround)).toEqual({ matches: 0, visitors: [], lines: [], grounds: [] });
  });
});
