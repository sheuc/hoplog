import { getDb } from '@/db/client';
import { isIsoDate } from '@/lib/timezone';
import { createFootballDataClient } from '@/server/football-data/client';
import { lookupDate } from '@/server/football-data/lookup';
import { invalidResponse, withUser } from '@/server/http';

export function GET(request: Request) {
  return withUser(async (user) => {
    const date = new URL(request.url).searchParams.get('date') ?? '';
    if (!isIsoDate(date)) return invalidResponse([{ path: ['date'], message: 'Must be a date as YYYY-MM-DD' }]);
    return Response.json(await lookupDate(getDb(), createFootballDataClient(), user.id, date));
  });
}
