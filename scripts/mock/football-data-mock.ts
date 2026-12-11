// The mock football-data.org API's request handling, kept pure so unit tests
// can call it. scripts/mock-football-data.ts serves it over HTTP.

export type MockMatch = { id: number; utcDate: string; competition: { code: string } };
export type MockData = { matches: MockMatch[]; updates: MockMatch[] };
export type MockReply = { status: number; body: string; delayMs?: number };

/**
 * Lookups whose date D (the window is D−1 to D+2) is one of these answer
 * with a failure instead of matches.
 */
export const FAILURE_DATES: Readonly<Record<string, MockReply>> = {
  '2099-01-01': { status: 200, body: '{"matches":[]}', delayMs: 6_000 }, // slower than the 5 s limit
  '2099-01-02': { status: 429, body: '{"message":"You reached your request limit."}' },
  '2099-01-03': { status: 200, body: '{"matches": [ {"id": oops' },
  '2099-01-04': { status: 200, body: '{"filters":{},"resultSet":{"count":0},"matches":[]}' },
  '2099-01-05': { status: 403, body: '{"message":"The resource you are looking for is restricted."}' },
};

const DAY_MS = 86_400_000;
const json = (status: number, value: unknown): MockReply => ({ status, body: JSON.stringify(value) });

function shiftDate(date: string, days: number): string {
  return new Date(Date.parse(`${date}T00:00:00Z`) + days * DAY_MS).toISOString().slice(0, 10);
}

/** The latest known state of a match: an update if there is one. */
function latest(data: MockData, id: number): MockMatch | undefined {
  return data.updates.find((m) => m.id === id) ?? data.matches.find((m) => m.id === id);
}

/**
 * Upcoming fixtures for any team, made up relative to `dateFrom` so they are
 * always in the future: at home to Arsenal (57) five days on, away at
 * Tottenham (73) twelve days on. Arsenal and Tottenham get each other.
 */
export function inventedFixtures(teamId: number, dateFrom: string) {
  const team = (id: number, name: string) => ({ id, name, shortName: name });
  const nameOf = (id: number) => ({ 57: 'Arsenal FC', 73: 'Tottenham Hotspur FC', 67: 'Newcastle United FC' })[id] ?? `Team ${id}`;
  const homeOpponent = teamId === 57 ? 73 : 57;
  const awayOpponent = teamId === 73 ? 57 : 73;
  const fixture = (id: number, days: number, home: number, away: number) => ({
    id,
    utcDate: `${shiftDate(dateFrom, days)}T15:00:00Z`,
    status: 'TIMED',
    competition: { code: 'PL' },
    homeTeam: team(home, nameOf(home)),
    awayTeam: team(away, nameOf(away)),
    score: { duration: 'REGULAR', fullTime: { home: null, away: null } },
  });
  return [fixture(9_800_000 + teamId, 5, teamId, homeOpponent), fixture(9_900_000 + teamId, 12, awayOpponent, teamId)];
}

export function handleMockRequest(url: URL, data: MockData): MockReply {
  if (url.pathname === '/' || url.pathname === '/health') return json(200, { ok: true });

  const teamMatches = /^\/v4\/teams\/(\d+)\/matches$/.exec(url.pathname);
  if (teamMatches) {
    const teamId = Number(teamMatches[1]);
    const dateFrom = url.searchParams.get('dateFrom');
    if (!dateFrom) return json(400, { message: 'dateFrom is required' });
    const matches = inventedFixtures(teamId, dateFrom);
    return json(200, { filters: { dateFrom }, resultSet: { count: matches.length }, matches });
  }

  const one = /^\/v4\/matches\/(\d+)$/.exec(url.pathname);
  if (one) {
    const match = latest(data, Number(one[1]));
    return match ? json(200, match) : json(404, { message: 'Match not found' });
  }

  if (url.pathname !== '/v4/matches') return json(404, { message: 'Not found' });

  const ids = url.searchParams.get('ids');
  if (ids) {
    const wanted = ids.split(',').map(Number);
    const found = wanted.map((id) => latest(data, id)).filter((m): m is MockMatch => m !== undefined);
    return json(200, { filters: { ids: wanted }, resultSet: { count: found.length }, matches: found });
  }

  const dateFrom = url.searchParams.get('dateFrom');
  const dateTo = url.searchParams.get('dateTo');
  if (!dateFrom || !dateTo) return json(400, { message: 'dateFrom and dateTo are required' });
  const span = (Date.parse(dateTo) - Date.parse(dateFrom)) / DAY_MS;
  if (!(span >= 0) || span > 10) return json(400, { message: 'The date range is limited to 10 days' });

  const failure = FAILURE_DATES[shiftDate(dateFrom, 1)];
  if (failure) return failure;

  // Like the real /v4/matches, dateTo is exclusive.
  const codes = url.searchParams.get('competitions')?.split(',');
  const matches = data.matches.filter((m) => {
    const day = m.utcDate.slice(0, 10);
    return day >= dateFrom && day < dateTo && (!codes || codes.includes(m.competition.code));
  });
  return json(200, { filters: { dateFrom, dateTo }, resultSet: { count: matches.length }, matches });
}
