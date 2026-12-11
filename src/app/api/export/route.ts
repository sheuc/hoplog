import { getDb } from '@/db/client';
import { buildExport } from '@/server/export-import';
import { withUser } from '@/server/http';

export function GET() {
  return withUser(async (user) => {
    const now = new Date();
    const file = await buildExport(getDb(), user.id, now);
    return new Response(`${JSON.stringify(file, null, 2)}\n`, {
      headers: {
        'content-type': 'application/json; charset=utf-8',
        'content-disposition': `attachment; filename="hoplog-export-${now.toISOString().slice(0, 10)}.json"`,
        'cache-control': 'no-store',
      },
    });
  });
}
