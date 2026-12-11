import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { providerMatchListSchema } from '@/lib/football-data';
import { FAILURE_DATES, handleMockRequest, type MockData } from '../../scripts/mock/football-data-mock';

const read = (file: string) => JSON.parse(readFileSync(`tests/fixtures/football-data/${file}`, 'utf8'));
const fixtures = { matches: read('matches.json'), updates: read('updates.json') };
const data: MockData = { matches: fixtures.matches.matches, updates: fixtures.updates.matches };

const get = (path: string) => handleMockRequest(new URL(path, 'http://mock'), data);
const idsOf = (path: string) => (JSON.parse(get(path).body).matches as { id: number }[]).map((m) => m.id);

describe('fixtures', () => {
  it('parse with the provider schema', () => {
    expect(providerMatchListSchema.safeParse(fixtures.matches).success).toBe(true);
    expect(providerMatchListSchema.safeParse(fixtures.updates).success).toBe(true);
  });

  it('use only catalog team IDs, except the one deliberately unlinked team', () => {
    const catalogIds = new Set(
      readFileSync('data/seed/teams.csv', 'utf8')
        .split('\n')
        .slice(1)
        .map((line) => line.trim().split(',').at(-1))
        .filter(Boolean),
    );
    const used = new Set<number>();
    for (const m of [...data.matches, ...data.updates] as unknown as { homeTeam: { id: number }; awayTeam: { id: number } }[]) {
      used.add(m.homeTeam.id).add(m.awayTeam.id);
    }
    expect([...used].filter((id) => !catalogIds.has(String(id)))).toEqual([99901]);
  });

  it('cover every provider status the lookup maps', () => {
    const statuses = new Set((data.matches as unknown as { status: string }[]).map((m) => m.status));
    for (const s of ['FINISHED', 'TIMED', 'IN_PLAY', 'POSTPONED', 'CANCELLED', 'AWARDED', 'SUSPENDED']) {
      expect(statuses).toContain(s);
    }
  });
});

describe('the mock API', () => {
  it('treats dateTo as exclusive, like the real /v4/matches', () => {
    expect(idsOf('/v4/matches?dateFrom=2025-03-15&dateTo=2025-03-15')).toEqual([]);
    const ids = idsOf('/v4/matches?dateFrom=2025-03-14&dateTo=2025-03-16');
    expect(ids).toContain(9100013);
    expect(ids).not.toContain(9100012); // 2025-03-16 UTC
  });

  it('filters by competition', () => {
    expect(idsOf('/v4/matches?dateFrom=2025-03-14&dateTo=2025-03-17&competitions=BSA').sort()).toEqual([9100012, 9100013]);
  });

  it('refuses ranges over 10 days', () => {
    expect(get('/v4/matches?dateFrom=2025-03-01&dateTo=2025-03-12').status).toBe(400);
    expect(get('/v4/matches?dateFrom=2025-03-01').status).toBe(400);
  });

  it('serves the later state for ?ids= and /v4/matches/{id}', () => {
    const byIds = JSON.parse(get('/v4/matches?ids=9100002,9100001,1').body).matches;
    expect(byIds.map((m: { id: number; status: string }) => [m.id, m.status])).toEqual([
      [9100002, 'FINISHED'],
      [9100001, 'FINISHED'],
    ]);
    expect(JSON.parse(get('/v4/matches/9100003').body).status).toBe('FINISHED');
    expect(get('/v4/matches/1').status).toBe(404);
    expect(get('/elsewhere').status).toBe(404);
    expect(get('/health').status).toBe(200);
  });

  it('answers each failure date (the lookup date is dateFrom + 1)', () => {
    for (const [date, reply] of Object.entries(FAILURE_DATES)) {
      const dateFrom = new Date(Date.parse(`${date}T00:00:00Z`) - 86_400_000).toISOString().slice(0, 10);
      const dateTo = new Date(Date.parse(`${date}T00:00:00Z`) + 2 * 86_400_000).toISOString().slice(0, 10);
      expect(get(`/v4/matches?dateFrom=${dateFrom}&dateTo=${dateTo}`)).toEqual(reply);
    }
  });
});

describe('team fixtures', () => {
  it('invents two upcoming fixtures for any team, after dateFrom, in the provider shape', () => {
    const reply = get('/v4/teams/67/matches?dateFrom=2026-12-11&dateTo=2027-02-09');
    expect(reply.status).toBe(200);
    const body = JSON.parse(reply.body);
    expect(providerMatchListSchema.safeParse(body).success).toBe(true);
    expect(body.matches.map((m: { utcDate: string; homeTeam: { id: number }; awayTeam: { id: number } }) => [m.utcDate, m.homeTeam.id, m.awayTeam.id])).toEqual([
      ['2026-12-16T15:00:00Z', 67, 57],
      ['2026-12-23T15:00:00Z', 73, 67],
    ]);
  });

  it('never pairs a team with itself, and needs dateFrom', () => {
    const body = JSON.parse(get('/v4/teams/57/matches?dateFrom=2026-12-11').body);
    expect(body.matches.map((m: { homeTeam: { id: number }; awayTeam: { id: number } }) => [m.homeTeam.id, m.awayTeam.id])).toEqual([
      [57, 73],
      [73, 57],
    ]);
    expect(get('/v4/teams/57/matches').status).toBe(400);
  });
});
