import { getDb } from '@/db/client';
import { newGroundSchema, toIssues } from '@/lib/types';
import { createGround } from '@/server/catalog';
import { invalidResponse, readJson, withUser } from '@/server/http';

export function POST(request: Request) {
  return withUser(async (user) => {
    const parsed = newGroundSchema.safeParse(await readJson(request));
    if (!parsed.success) return invalidResponse(toIssues(parsed.error));
    return Response.json({ ground: await createGround(getDb(), user.id, parsed.data) }, { status: 201 });
  });
}
