import { getDb } from '@/db/client';
import { newTeamSchema, toIssues } from '@/lib/types';
import { createTeam } from '@/server/catalog';
import { invalidResponse, readJson, withUser } from '@/server/http';

export function POST(request: Request) {
  return withUser(async (user) => {
    const parsed = newTeamSchema.safeParse(await readJson(request));
    if (!parsed.success) return invalidResponse(toIssues(parsed.error));
    return Response.json({ team: await createTeam(getDb(), user.id, parsed.data) }, { status: 201 });
  });
}
