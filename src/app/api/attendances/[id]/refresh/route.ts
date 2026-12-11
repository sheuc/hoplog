import { getDb } from '@/db/client';
import { createFootballDataClient } from '@/server/football-data/client';
import { refreshOne } from '@/server/football-data/lookup';
import { notFoundResponse, withUser } from '@/server/http';
import { profileChanged } from '@/server/profile-cache';

export function POST(_request: Request, context: RouteContext<'/api/attendances/[id]/refresh'>) {
  return withUser(async (user) => {
    const { id } = await context.params;
    const result = await refreshOne(getDb(), createFootballDataClient(), user.id, id);
    if ('notFound' in result) return notFoundResponse();
    if ('notFromLookup' in result) {
      return Response.json({ code: 'not_from_lookup', message: 'This match was entered by hand.' }, { status: 400 });
    }
    if ('failure' in result) return Response.json(result);
    profileChanged(user.id);
    return Response.json({ attendance: result.ok });
  });
}
