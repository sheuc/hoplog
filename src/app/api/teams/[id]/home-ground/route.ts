import { getDb } from '@/db/client';
import { isIsoDate } from '@/lib/timezone';
import { homeGroundOn, teamVisible } from '@/server/catalog';
import { invalidResponse, notFoundResponse, withUser } from '@/server/http';

export function GET(request: Request, context: RouteContext<'/api/teams/[id]/home-ground'>) {
  return withUser(async (user) => {
    const { id } = await context.params;
    const date = new URL(request.url).searchParams.get('date') ?? '';
    if (!isIsoDate(date)) return invalidResponse([{ path: ['date'], message: 'Must be a date as YYYY-MM-DD' }]);
    const db = getDb();
    if (!(await teamVisible(db, user.id, id))) return notFoundResponse();
    return Response.json({ groundId: await homeGroundOn(db, id, date) });
  });
}
