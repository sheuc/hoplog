// Cache tags for the public profile (see "Public profile" in the design).
// Ordinary changes let the old page be served while a new one builds;
// changes that reduce what's public clear it at once (Server Actions only).

import 'server-only';
import { revalidateTag, updateTag } from 'next/cache';

export const profileTag = (userId: string) => `profile:${userId}`;
export const handleTag = (handle: string) => `handle:${handle}`;

/** After a create, edit or refresh: rebuild in the background. */
export function profileChanged(userId: string): void {
  revalidateTag(profileTag(userId), 'max');
}

/** After hiding, deleting, or a privacy or handle change: clear now. Server Actions only. */
export function clearProfileNow(userId: string, ...handles: (string | null)[]): void {
  updateTag(profileTag(userId));
  for (const handle of handles) if (handle) updateTag(handleTag(handle));
}
