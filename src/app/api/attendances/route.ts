import { getDb } from '@/db/client';
import { todayUtc } from '@/lib/timezone';
import { createAttendance, listAttendances } from '@/server/attendances';
import { invalidResponse, readJson, withUser } from '@/server/http';
import { profileChanged } from '@/server/profile-cache';

export function GET(request: Request) {
  return withUser(async (user) => {
    const params = new URL(request.url).searchParams;
    const yearParam = params.get('year');
    const year = yearParam ? Number(yearParam) : undefined;
    if (year !== undefined && !(Number.isInteger(year) && year >= 1850 && year <= 2200)) {
      return invalidResponse([{ path: ['year'], message: 'Not a year' }]);
    }
    const competitionId = params.get('competitionId') || undefined;
    return Response.json({ attendances: await listAttendances(getDb(), user.id, { year, competitionId }) });
  });
}

export function POST(request: Request) {
  return withUser(async (user) => {
    const result = await createAttendance(getDb(), user.id, await readJson(request), todayUtc());
    if ('ok' in result) {
      profileChanged(user.id);
      return Response.json({ attendance: result.ok }, { status: 201 });
    }
    if ('alreadyLogged' in result) {
      return Response.json({ code: 'already_logged', existingId: result.alreadyLogged }, { status: 409 });
    }
    if ('nearDuplicate' in result) {
      return Response.json({ code: 'near_duplicate', existing: result.nearDuplicate }, { status: 409 });
    }
    return invalidResponse(result.invalid);
  });
}
