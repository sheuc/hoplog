import { getDb } from '@/db/client';
import { linkTeamSchema, toIssues } from '@/lib/types';
import { linkProviderTeam } from '@/server/catalog';
import { invalidResponse, notFoundResponse, readJson, withUser } from '@/server/http';

export function POST(request: Request) {
  return withUser(async (user) => {
    const parsed = linkTeamSchema.safeParse(await readJson(request));
    if (!parsed.success) return invalidResponse(toIssues(parsed.error));
    const result = await linkProviderTeam(getDb(), user.id, parsed.data.footballDataTeamId, parsed.data.teamId);
    if ('notFound' in result) return notFoundResponse();
    if ('conflict' in result) return Response.json({ code: 'already_linked', message: result.conflict }, { status: 409 });
    return Response.json({ team: result.ok });
  });
}
