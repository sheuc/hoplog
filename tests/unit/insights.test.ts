import { describe, expect, it } from 'vitest';
import { computeInsights, finalScore, goalsIn, onThisDay, resultOf } from '@/lib/insights';
import { insightRow } from '../helpers/rows';

const madrid = { city: 'Madrid', countryCode: 'ES', latitude: 40.453, longitude: -3.688 };

describe('score helpers', () => {
  it('adds extra-time goals to the final score and never counts shootout kicks', () => {
    expect(finalScore({ rt: [1, 1], et: [1, 0], pen: [4, 3] })).toEqual([2, 1]);
    expect(goalsIn({ rt: [2, 2], et: [1, 1], pen: [5, 4] })).toBe(6);
    expect(finalScore(null)).toBeNull();
    expect(goalsIn(null)).toBe(0);
  });

  it('gives a result only for a played match with a score; a shootout is a draw', () => {
    expect(resultOf({ status: 'played', score: { rt: [2, 1] } })).toBe('home');
    expect(resultOf({ status: 'played', score: { rt: [0, 3] } })).toBe('away');
    expect(resultOf({ status: 'played', score: { rt: [1, 1], et: [0, 0], pen: [4, 2] } })).toBe('draw');
    expect(resultOf({ status: 'played', score: { rt: [1, 1], et: [1, 0] } })).toBe('home');
    expect(resultOf({ status: 'abandoned', score: { rt: [2, 0] } })).toBeNull();
    expect(resultOf({ status: 'played', score: null })).toBeNull();
  });
});

describe('computeInsights', () => {
  it('is empty for no rows', () => {
    const i = computeInsights([]);
    expect(i.teams).toEqual([]);
    expect(i.averageGoals).toBeNull();
    expect(i.biggestWin).toBeNull();
    expect(i.mostVisited).toBeNull();
    expect(i.distance).toBeNull();
  });

  it('keeps team records from each side’s point of view', () => {
    const i = computeInsights([
      insightRow({ score: { rt: [2, 0] } }),
      insightRow({ homeTeamId: 'che', homeTeamName: 'Chelsea', awayTeamId: 'ars', awayTeamName: 'Arsenal', score: { rt: [1, 1] } }),
      insightRow({ awayTeamId: 'tot', awayTeamName: 'Spurs', score: { rt: [0, 1] } }),
    ]);
    const ars = i.teams.find((t) => t.teamId === 'ars')!;
    expect(ars).toMatchObject({ matches: 3, won: 1, drawn: 1, lost: 1, goalsFor: 3, goalsAgainst: 2 });
    expect(i.teams.find((t) => t.teamId === 'che')).toMatchObject({ matches: 2, won: 0, drawn: 1, lost: 1 });
    expect(i.teams[0]!.teamId).toBe('ars'); // most seen first
    expect(i.results).toEqual({ homeWins: 1, draws: 1, awayWins: 1 });
  });

  it('counts pending and abandoned matches as seen, but neither has a result; abandoned goals count', () => {
    const i = computeInsights([
      insightRow({ status: 'pending', score: null }),
      insightRow({ status: 'abandoned', score: { rt: [2, 2] } }),
      insightRow({ status: 'postponed', score: null }),
    ]);
    expect(i.teams.find((t) => t.teamId === 'ars')).toMatchObject({ matches: 2, won: 0, drawn: 0, lost: 0 });
    expect(i.results).toEqual({ homeWins: 0, draws: 0, awayWins: 0 });
    expect(i.averageGoals).toBe(4);
    expect(i.highestScoring?.status).toBe('abandoned');
  });

  it('counts countries, competitions and new grounds per year', () => {
    const i = computeInsights([
      insightRow({ localDate: '2023-05-01' }),
      insightRow({ localDate: '2024-03-01' }),
      insightRow({ localDate: '2024-04-01', groundId: 'bernabeu', groundName: 'Bernabéu', ground: madrid, competitionId: null, competitionName: null }),
    ]);
    expect(i.countries).toEqual([
      { countryCode: 'GB-ENG', matches: 2, grounds: 1 },
      { countryCode: 'ES', matches: 1, grounds: 1 },
    ]);
    expect(i.competitions).toEqual([
      { competitionId: 'eng-1', name: 'Premier League', matches: 2 },
      { competitionId: null, name: 'Other', matches: 1 },
    ]);
    expect(i.years).toEqual([
      { year: 2024, matches: 2, grounds: 2, newGrounds: 1, goals: 2 },
      { year: 2023, matches: 1, grounds: 1, newGrounds: 1, goals: 1 },
    ]);
    expect(i.mostVisited).toEqual({ groundId: 'emirates', name: 'Emirates Stadium', visits: 2 });
  });

  it('picks the biggest win by margin, then by goals', () => {
    const i = computeInsights([
      insightRow({ id: 'a', score: { rt: [3, 0] } }),
      insightRow({ id: 'b', score: { rt: [5, 2] } }),
      insightRow({ id: 'c', score: { rt: [4, 4] } }),
    ]);
    expect(i.biggestWin?.id).toBe('b');
    expect(i.highestScoring?.id).toBe('c');
    expect(i.goalless).toBe(0);
  });

  it('averages ratings and keeps the latest of the best rated', () => {
    const i = computeInsights([
      insightRow({ id: 'old', localDate: '2020-01-01', rating: 5 }),
      insightRow({ id: 'new', localDate: '2021-01-01', rating: 5 }),
      insightRow({ localDate: '2022-01-01', rating: 2 }),
      insightRow({ localDate: '2022-02-01', checkedIn: true }),
    ]);
    expect(i.topRated).toMatchObject({ id: 'new', rating: 5 });
    expect(i.averageRating).toBe(4);
    expect(i.rated).toBe(3);
    expect(i.checkedIn).toBe(1);
  });

  it('works out round-trip distance from home, and the furthest ground', () => {
    const home = { latitude: 51.5, longitude: -0.12 };
    const i = computeInsights([insightRow(), insightRow({ groundId: 'bernabeu', groundName: 'Bernabéu', ground: madrid })], { home });
    expect(i.distance!.furthest.name).toBe('Bernabéu');
    expect(i.distance!.furthest.km).toBeGreaterThan(1200);
    expect(i.distance!.furthest.km).toBeLessThan(1300);
    expect(i.distance!.roundTripKm).toBeGreaterThan(2 * 1200);
  });

  it('counts a goalless draw', () => {
    expect(computeInsights([insightRow({ score: { rt: [0, 0] } })]).goalless).toBe(1);
  });
});

describe('onThisDay', () => {
  it('finds exact-date matches on the same day in earlier years, most recent first', () => {
    const rows = [
      insightRow({ id: 'a', localDate: '2020-03-15' }),
      insightRow({ id: 'b', localDate: '2023-03-15' }),
      insightRow({ id: 'today', localDate: '2026-03-15' }),
      insightRow({ id: 'month', localDate: '2019-03-01', datePrecision: 'month' }),
      insightRow({ id: 'off', localDate: '2021-03-15', status: 'postponed', score: null }),
    ];
    expect(onThisDay(rows, '2026-03-15').map((m) => [m.id, m.yearsAgo])).toEqual([
      ['b', 3],
      ['a', 6],
    ]);
  });
});
