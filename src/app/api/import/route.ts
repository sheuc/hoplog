import { IMPORT_MAX_BYTES } from '@/config/app';
import { getDb } from '@/db/client';
import { todayUtc } from '@/lib/timezone';
import { importExport } from '@/server/export-import';
import { invalidResponse, withUser } from '@/server/http';
import { profileChanged } from '@/server/profile-cache';

const tooLarge = () =>
  Response.json({ code: 'too_large', message: `The file is over ${IMPORT_MAX_BYTES / 1024 / 1024} MB.` }, { status: 413 });

export function POST(request: Request) {
  return withUser(async (user) => {
    const declared = Number(request.headers.get('content-length') ?? 0);
    if (declared > IMPORT_MAX_BYTES) return tooLarge();
    const text = await request.text();
    if (new TextEncoder().encode(text).byteLength > IMPORT_MAX_BYTES) return tooLarge();
    let body: unknown;
    try {
      body = JSON.parse(text);
    } catch {
      return invalidResponse([{ path: [], message: 'The file isn’t JSON.' }]);
    }
    const result = await importExport(getDb(), user.id, body, todayUtc());
    if ('invalid' in result) return invalidResponse(result.invalid);
    if (result.ok.created > 0) profileChanged(user.id);
    return Response.json(result.ok);
  });
}
