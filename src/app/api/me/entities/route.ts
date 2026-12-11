import { getDb } from '@/db/client';
import { todayUtc } from '@/lib/timezone';
import { myEntities } from '@/server/catalog';
import { withUser } from '@/server/http';

export function GET() {
  return withUser(async (user) => Response.json(await myEntities(getDb(), user.id, todayUtc())));
}
