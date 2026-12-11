import { describe, expect, it } from 'vitest';
import { mapScore, mapStatus, providerMatchListSchema, type ProviderMatch, toCandidateBase } from '@/lib/football-data';

describe('mapStatus (every row of the status table)', () => {
  it.each([
    ['SCHEDULED', 'pending'],
    ['TIMED', 'pending'],
    ['IN_PLAY', 'pending'],
    ['PAUSED', 'pending'],
    ['EXTRA_TIME', 'pending'],
    ['PENALTY_SHOOTOUT', 'pending'],
    ['SUSPENDED', 'pending'],
    ['FINISHED', 'played'],
    ['POSTPONED', 'postponed'],
    ['CANCELLED', 'cancelled'],
    ['AWARDED', 'awarded'],
  ])('%s → %s', (provider, site) => {
    expect(mapStatus(provider)).toBe(site);
  });

  it('returns null for an unknown status', () => {
    expect(mapStatus('LIVE')).toBeNull();
    expect(mapStatus('finished')).toBeNull();
  });
});

const pair = (home: number | null, away: number | null) => ({ home, away });

describe('mapScore (every row of the score table)', () => {
  it('REGULAR with regularTime uses regularTime', () => {
    expect(mapScore({ duration: 'REGULAR', fullTime: pair(2, 1), regularTime: pair(2, 1) })).toEqual({ rt: [2, 1] });
  });

  it('REGULAR without regularTime uses fullTime (what the free tier sends)', () => {
    expect(mapScore({ duration: 'REGULAR', fullTime: pair(0, 0) })).toEqual({ rt: [0, 0] });
  });

  it('EXTRA_TIME with regularTime', () => {
    expect(mapScore({ duration: 'EXTRA_TIME', fullTime: pair(2, 1), regularTime: pair(1, 1), extraTime: pair(1, 0) })).toEqual({
      rt: [1, 1],
      et: [1, 0],
    });
  });

  it('EXTRA_TIME without regularTime subtracts extra time from fullTime', () => {
    expect(mapScore({ duration: 'EXTRA_TIME', fullTime: pair(2, 1), extraTime: pair(1, 0) })).toEqual({ rt: [1, 1], et: [1, 0] });
  });

  it('PENALTY_SHOOTOUT: Liverpool v PSG, 2025-03-11, as recorded in Step 0', () => {
    expect(
      mapScore({
        duration: 'PENALTY_SHOOTOUT',
        fullTime: pair(1, 5),
        regularTime: pair(0, 1),
        extraTime: pair(0, 0),
        penalties: pair(1, 4),
      }),
    ).toEqual({ rt: [0, 1], et: [0, 0], pen: [1, 4] });
  });

  it('PENALTY_SHOOTOUT without regularTime subtracts extra time and kicks', () => {
    expect(mapScore({ duration: 'PENALTY_SHOOTOUT', fullTime: pair(3, 4), extraTime: pair(0, 0), penalties: pair(2, 4) })).toEqual({
      rt: [1, 0],
      et: [0, 0],
      pen: [2, 4],
    });
  });

  it('treats a missing duration as REGULAR', () => {
    expect(mapScore({ fullTime: pair(1, 0) })).toEqual({ rt: [1, 0] });
  });

  it.each([
    ['no full-time score', { duration: 'REGULAR' as const, fullTime: pair(null, null) }],
    ['extra time missing', { duration: 'EXTRA_TIME' as const, fullTime: pair(2, 1) }],
    ['penalties missing', { duration: 'PENALTY_SHOOTOUT' as const, fullTime: pair(2, 1), extraTime: pair(0, 0) }],
    ['parts larger than the total', { duration: 'EXTRA_TIME' as const, fullTime: pair(0, 0), extraTime: pair(1, 0) }],
    ['shootout parts larger than the total', { duration: 'PENALTY_SHOOTOUT' as const, fullTime: pair(1, 1), extraTime: pair(0, 0), penalties: pair(4, 3) }],
  ])('returns null (unknown) when %s', (_, score) => {
    expect(mapScore(score)).toBeNull();
  });
});

function match(overrides: Partial<ProviderMatch> = {}): ProviderMatch {
  return {
    id: 1,
    utcDate: '2024-03-10T00:30:00Z',
    status: 'FINISHED',
    competition: { code: 'BSA' },
    homeTeam: { id: 1765, name: 'Fluminense FC' },
    awayTeam: { id: 1783, name: 'CR Flamengo' },
    score: { duration: 'REGULAR', fullTime: pair(1, 1) },
    ...overrides,
  };
}

describe('toCandidateBase', () => {
  it('uses the competition time zone for the local date (Brazil evening kickoff)', () => {
    const c = toCandidateBase(match(), 'America/Sao_Paulo');
    expect(c?.localDate).toBe('2024-03-09');
    expect(c?.score).toEqual({ rt: [1, 1] });
  });

  it('copies no score for a match that is not played', () => {
    expect(toCandidateBase(match({ status: 'TIMED' }), 'America/Sao_Paulo')?.score).toBeNull();
  });

  it('rejects an unknown status', () => {
    expect(toCandidateBase(match({ status: 'LIVE' }), 'America/Sao_Paulo')).toBeNull();
  });

  it('rejects a match with a team still to be decided', () => {
    expect(toCandidateBase(match({ awayTeam: { id: null, name: null } }), 'Europe/London')).toBeNull();
  });
});

describe('providerMatchListSchema', () => {
  it('accepts extra fields the app ignores', () => {
    const body = { filters: {}, resultSet: {}, matches: [{ ...match(), venue: null, referees: [], odds: {} }] };
    expect(providerMatchListSchema.safeParse(body).success).toBe(true);
  });

  it('rejects a response without matches', () => {
    expect(providerMatchListSchema.safeParse({ errorCode: 400 }).success).toBe(false);
  });
});
