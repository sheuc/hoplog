import { getDb } from '@/db/client';
import { updateNamesFromCatalog } from '@/server/attendances';
import { notFoundResponse, withUser } from '@/server/http';
import { profileChanged } from '@/server/profile-cache';

export function POST(_request: Request, context: RouteContext<'/api/attendances/[id]/update-names'>) {
  return withUser(async (user) => {
    const { id } = await context.params;
    const attendance = await updateNamesFromCatalog(getDb(), user.id, id);
    if (!attendance) return notFoundResponse();
    profileChanged(user.id);
    return Response.json({ attendance });
  });
}
