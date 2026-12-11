import { describe, expect, it } from 'vitest';
import type { CatalogJson } from '@/lib/catalog-json';
import { buildChecklistDefs, checklistDefsFromCatalog, computeChecklists } from '@/lib/checklists';
import { insightRow } from '../helpers/rows';

const member = (competitionId: string, teamName: string, groundId: string | null, groundName: string | null = groundId) => ({
  competitionId,
  competitionName: competitionId === 'ita-1' ? 'Serie A' : 'Premier League',
  countryCode: competitionId === 'ita-1' ? 'IT' : 'GB-ENG',
  season: '2026–27',
  teamName,
  groundId,
  groundName,
});

describe('buildChecklistDefs', () => {
  it('puts clubs that share a ground on one line, and lists clubs without a ground', () => {
    const [serieA] = buildChecklistDefs([
      member('ita-1', 'Milan', 'san-siro', 'San Siro'),
      member('ita-1', 'Inter', 'san-siro', 'San Siro'),
      member('ita-1', 'Como', 'sinigaglia', 'Stadio Sinigaglia'),
      member('ita-1', 'New Club', null),
    ]);
    expect(serieA!.grounds).toEqual([
      { groundId: 'san-siro', name: 'San Siro', teams: ['Inter', 'Milan'] },
      { groundId: 'sinigaglia', name: 'Stadio Sinigaglia', teams: ['Como'] },
    ]);
    expect(serieA!.teamsWithoutGround).toEqual(['New Club']);
  });
});

describe('computeChecklists', () => {
  const defs = buildChecklistDefs([
    member('eng-1', 'Arsenal', 'emirates', 'Emirates Stadium'),
    member('eng-1', 'Spurs', 'tottenham', 'Tottenham Hotspur Stadium'),
    member('ita-1', 'Milan', 'san-siro', 'San Siro'),
    member('ita-1', 'Inter', 'san-siro', 'San Siro'),
  ]);

  it('ticks off a ground after any counted match there, whoever played', () => {
    const [first, second] = computeChecklists(defs, [
      insightRow({ groundId: 'san-siro', localDate: '2020-01-05' }),
      insightRow({ groundId: 'emirates', localDate: '2021-01-01', status: 'postponed', score: null }),
    ]);
    expect(first).toMatchObject({ competitionId: 'ita-1', visited: 1, total: 1, completedOn: { on: '2020-01-05', precision: 'day' } });
    expect(first!.grounds[0]!.firstVisit).toEqual({ on: '2020-01-05', precision: 'day' });
    // A postponed match isn't a visit; leagues with no progress keep their order.
    expect(second).toMatchObject({ competitionId: 'eng-1', visited: 0, total: 2, completedOn: null });
  });

  it('dates completion by the last ground first visited', () => {
    const [eng] = computeChecklists(defs, [
      insightRow({ groundId: 'emirates', localDate: '2019-01-01' }),
      insightRow({ groundId: 'tottenham', localDate: '2022-02-02' }),
      insightRow({ groundId: 'emirates', localDate: '2023-03-03' }),
    ]);
    expect(eng!.completedOn).toEqual({ on: '2022-02-02', precision: 'day' });
  });
});

describe('checklistDefsFromCatalog', () => {
  it('builds the same shape from catalog.json, using current home grounds', () => {
    const catalog: CatalogJson = {
      version: 1,
      competitions: [
        { id: 'ita-1', name: 'Serie A', countryCode: 'IT', timeZone: 'Europe/Rome', footballDataCode: 'SA', teamIds: ['inter', 'milan', 'gone'], season: '2026–27' },
        { id: 'old', name: 'No members', countryCode: 'IT', timeZone: 'Europe/Rome', footballDataCode: null },
      ],
      teams: [
        { id: 'inter', name: 'Inter', shortName: null, countryCode: 'IT', search: [], homeGroundId: 'san-siro', footballDataTeamId: null },
        { id: 'milan', name: 'Milan', shortName: null, countryCode: 'IT', search: [], homeGroundId: 'san-siro', footballDataTeamId: null },
      ],
      grounds: [{ id: 'san-siro', name: 'San Siro', city: 'Milan', countryCode: 'IT', latitude: 45.48, longitude: 9.12, timeZone: 'Europe/Rome', search: [] }],
    };
    expect(checklistDefsFromCatalog(catalog)).toEqual([
      {
        competitionId: 'ita-1',
        name: 'Serie A',
        countryCode: 'IT',
        season: '2026–27',
        grounds: [{ groundId: 'san-siro', name: 'San Siro', teams: ['Inter', 'Milan'] }],
        teamsWithoutGround: [],
      },
    ]);
  });
});
