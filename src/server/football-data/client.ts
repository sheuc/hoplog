// football-data.org v4 client. Every call either returns matches or a typed
// failure; it never throws for provider problems. See "Failure types".

import 'server-only';
import { z } from 'zod';
import { LOOKUP_TIMEOUT_MS } from '@/config/app';
import { providerMatchListSchema, providerMatchSchema, type ProviderMatch } from '@/lib/football-data';
import { LOOKUP_FAILURE_MESSAGES, type LookupFailure, type LookupFailureType } from '@/lib/types';

export type FetchResult<T> = { ok: T } | { failure: LookupFailure };

export type FootballDataClient = {
  /** Matches with `dateFrom <= utcDate < dateTo` (dateTo is exclusive on /v4/matches). */
  fetchMatches(dateFrom: string, dateTo: string, competitionCodes: readonly string[]): Promise<FetchResult<ProviderMatch[]>>;
  fetchByIds(ids: readonly number[]): Promise<FetchResult<ProviderMatch[]>>;
  fetchOne(id: number): Promise<FetchResult<ProviderMatch>>;
  /** A team's matches with `dateFrom <= date <= dateTo`, every competition the plan covers. */
  fetchTeamMatches(teamId: number, dateFrom: string, dateTo: string): Promise<FetchResult<ProviderMatch[]>>;
};

export type ClientOptions = {
  baseUrl?: string;
  apiKey?: string;
  timeoutMs?: number;
  fetch?: typeof fetch;
};

export function failure(type: LookupFailureType): { failure: LookupFailure } {
  return { failure: { type, message: LOOKUP_FAILURE_MESSAGES[type] } };
}

export function createFootballDataClient(options: ClientOptions = {}): FootballDataClient {
  const baseUrl = (options.baseUrl ?? process.env.FOOTBALL_DATA_BASE_URL ?? 'https://api.football-data.org').replace(/\/$/, '');
  const apiKey = options.apiKey ?? process.env.FOOTBALL_DATA_API_KEY ?? '';
  const timeoutMs = options.timeoutMs ?? LOOKUP_TIMEOUT_MS;
  const fetchImpl = options.fetch ?? fetch;

  async function get<T>(path: string, schema: z.ZodType<T>): Promise<FetchResult<T>> {
    let response: Response;
    try {
      response = await fetchImpl(`${baseUrl}${path}`, {
        headers: { 'X-Auth-Token': apiKey },
        signal: AbortSignal.timeout(timeoutMs),
        cache: 'no-store',
      });
    } catch (error) {
      const name = (error as { name?: string } | null)?.name;
      return failure(name === 'TimeoutError' || name === 'AbortError' ? 'timeout' : 'http_error');
    }
    if (response.status === 429) return failure('rate_limited');
    if (response.status === 403) return failure('not_available');
    if (!response.ok) return failure('http_error');
    let body: unknown;
    try {
      body = await response.json();
    } catch (error) {
      const name = (error as { name?: string } | null)?.name;
      return failure(name === 'TimeoutError' || name === 'AbortError' ? 'timeout' : 'bad_shape');
    }
    const parsed = schema.safeParse(body);
    return parsed.success ? { ok: parsed.data } : failure('bad_shape');
  }

  const list = providerMatchListSchema.transform((body) => body.matches);

  return {
    fetchMatches(dateFrom, dateTo, competitionCodes) {
      const params = new URLSearchParams({ dateFrom, dateTo, competitions: competitionCodes.join(',') });
      return get(`/v4/matches?${params}`, list);
    },
    fetchByIds(ids) {
      return get(`/v4/matches?${new URLSearchParams({ ids: ids.join(',') })}`, list);
    },
    fetchOne(id) {
      return get(`/v4/matches/${id}`, providerMatchSchema);
    },
    fetchTeamMatches(teamId, dateFrom, dateTo) {
      return get(`/v4/teams/${teamId}/matches?${new URLSearchParams({ dateFrom, dateTo })}`, list);
    },
  };
}
