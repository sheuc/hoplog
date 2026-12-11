import { describe, expect, it } from 'vitest';
import { summarizeProfile, type ProfileRow } from '@/lib/profile';

let n = 0;
function row(overrides: Partial<ProfileRow> & { notes?: string }): ProfileRow {
  n += 1;
  return {
    id: `m${n}`,
    localDate: '2024-01-01',
    datePrecision: 'day',
    homeTeamId: 'home',
    awayTeamId: 'away',
    homeTeamName: 'Home',
    awayTeamName: 'Away',
    competitionId: 'league',
    rating: null,
    checkedIn: false,
    status: 'played',
    score: { rt: [1, 0] },
    stageLabel: null,
    groundId: 'g1',
    groundName: 'Ground One',
    hidden: false,
    createdAt: `2024-06-01T00:00:${String(n).padStart(2, '0')}Z`,
    competitionName: 'League',
    ground: { city: 'Town', countryCode: 'GB-ENG', latitude: 51, longitude: 0 },
    ...overrides,
  };
}

const rows = [
  row({ localDate: '2010-05-01', groundName: 'Old Name' }),
  row({ localDate: '2012-05-01', groundName: 'New Name', notes: 'secret' }),
  row({ localDate: '2011-01-01', groundId: 'g2', groundName: 'Ground Two', hidden: true, score: { rt: [3, 3] } }),
  row({ localDate: '2013-03-01', groundId: 'g3', groundName: 'Ground Three', status: 'postponed', score: null }),
  row({ localDate: '2014-03-01', groundId: 'g4', groundName: 'Ground Four', status: 'pending', score: null }),
];

describe('summarizeProfile', () => {
  it('public: leaves out hidden matches everywhere', () => {
    const s = summarizeProfile(rows, 'public');
    expect(s.matches.map((m) => m.id)).not.toContain('m3');
    expect(s.grounds.map((g) => g.id)).not.toContain('g2');
    expect(s.stats).toEqual({ matches: 3, grounds: 2, goals: 2, pending: 1, unknownScore: 0 });
  });

  it('private: includes hidden matches', () => {
    const s = summarizeProfile(rows, 'private');
    expect(s.stats.matches).toBe(4);
    expect(s.grounds.map((g) => g.id)).toContain('g2');
  });

  it('lists matches newest first and grounds by visits, with the latest copied name', () => {
    const s = summarizeProfile(rows, 'public');
    expect(s.matches.map((m) => m.localDate)).toEqual(['2014-03-01', '2013-03-01', '2012-05-01', '2010-05-01']);
    expect(s.grounds[0]).toMatchObject({ id: 'g1', name: 'New Name', visits: 2, firstVisit: '2010-05-01', city: 'Town' });
    expect(s.grounds.map((g) => g.id)).toEqual(['g1', 'g4']); // a postponed match is no visit
  });

  it('never carries notes or other private fields', () => {
    const text = JSON.stringify(summarizeProfile(rows, 'public'));
    expect(text).not.toContain('secret');
    expect(text).not.toContain('hidden');
    expect(text).not.toContain('createdAt');
  });

  it('is empty for no rows', () => {
    const s = summarizeProfile([], 'public');
    expect(s.stats).toEqual({ matches: 0, grounds: 0, goals: 0, pending: 0, unknownScore: 0 });
    expect(s.matches).toEqual([]);
    expect(s.grounds).toEqual([]);
    expect(s.checklists).toEqual([]);
    expect(s.badges.filter((b) => b.earned)).toEqual([]);
    expect(s.insights.teams).toEqual([]);
  });

  it('never computes distance in the public view, even with a home location', () => {
    const home = { latitude: 51, longitude: 0.1 };
    expect(summarizeProfile(rows, 'public', { home }).insights.distance).toBeNull();
    expect(summarizeProfile(rows, 'private', { home }).insights.distance).not.toBeNull();
  });

  it('public: leaves hidden matches out of badges and checklists', () => {
    const checklists = [
      { competitionId: 'l', name: 'League', countryCode: 'GB-ENG', season: '2026–27', teamsWithoutGround: [], grounds: [{ groundId: 'g2', name: 'Ground Two', teams: ['A'] }] },
    ];
    expect(summarizeProfile(rows, 'public', { checklists }).checklists[0]!.visited).toBe(0);
    expect(summarizeProfile(rows, 'private', { checklists }).checklists[0]!.visited).toBe(1);
  });

  it('carries rating and check-in onto matches', () => {
    const s = summarizeProfile([row({ rating: 4, checkedIn: true })], 'public');
    expect(s.matches[0]).toMatchObject({ rating: 4, checkedIn: true });
  });
});
