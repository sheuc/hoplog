// Export and import from settings. Like the stores, this is the only place
// the backup screens talk to /api/*.

import type { ImportResult } from '@/lib/export-format';
import type { Issue } from '@/lib/types';
import { StoreError } from './attendance-store';

/** Downloads the export file and returns it with its file name. */
export async function downloadExport(): Promise<{ blob: Blob; filename: string }> {
  let response: Response;
  try {
    response = await fetch('/api/export', { cache: 'no-store' });
  } catch {
    throw new StoreError('No connection. Try again when you’re back online.', 'offline');
  }
  if (response.status === 401) throw new StoreError('You’re signed out. Sign in and try again.', 'signed_out');
  if (!response.ok) throw new StoreError('The export failed. Try again.', 'failed');
  const disposition = response.headers.get('content-disposition') ?? '';
  const filename = /filename="([^"]+)"/.exec(disposition)?.[1] ?? 'hoplog-export.json';
  return { blob: await response.blob(), filename };
}

export type ImportOutcome = { ok: ImportResult } | { invalid: Issue[] } | { tooLarge: string };

export async function importFile(file: Blob): Promise<ImportOutcome> {
  let response: Response;
  try {
    response = await fetch('/api/import', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: file,
    });
  } catch {
    throw new StoreError('No connection. Try again when you’re back online.', 'offline');
  }
  if (response.status === 401) throw new StoreError('You’re signed out. Sign in and try again.', 'signed_out');
  const body = (await response.json().catch(() => ({}))) as Record<string, unknown>;
  if (response.status === 413) return { tooLarge: String(body.message ?? 'The file is too large.') };
  if (response.status === 400) return { invalid: Array.isArray(body.issues) ? (body.issues as Issue[]) : [] };
  if (!response.ok) throw new StoreError('The import failed, and nothing was imported. Try again.', 'failed');
  return { ok: body as ImportResult };
}
