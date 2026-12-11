import { getDb } from '@/db/client';
import { createFootballDataClient } from '@/server/football-data/client';
import { refreshPending } from '@/server/football-data/lookup';
import { withUser } from '@/server/http';
import { profileChanged } from '@/server/profile-cache';

export function POST() {
  return withUser(async (user) => {
    const result = await refreshPending(getDb(), createFootballDataClient(), user.id);
    if ('updated' in result && result.updated > 0) profileChanged(user.id);
    return Response.json(result);
  });
}
