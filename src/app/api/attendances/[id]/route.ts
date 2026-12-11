import { getDb } from '@/db/client';
import { todayUtc } from '@/lib/timezone';
import { updateAttendance } from '@/server/attendances';
import { invalidResponse, notFoundResponse, readJson, withUser } from '@/server/http';
import { profileChanged } from '@/server/profile-cache';

export function PATCH(request: Request, context: RouteContext<'/api/attendances/[id]'>) {
  return withUser(async (user) => {
    const { id } = await context.params;
    const result = await updateAttendance(getDb(), user.id, id, await readJson(request), todayUtc());
    if ('notFound' in result) return notFoundResponse();
    if ('alreadyLogged' in result) {
      return Response.json({ code: 'already_logged', existingId: result.alreadyLogged }, { status: 409 });
    }
    if ('invalid' in result) return invalidResponse(result.invalid);
    profileChanged(user.id);
    return Response.json({ attendance: result.ok });
  });
}
