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

export function handleMockRequest(url: URL, data: MockData): MockReply {
  if (url.pathname === '/' || url.pathname === '/health') return json(200, { ok: true });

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
