// Cache tags for the public profile (see "Public profile" in the design).

import 'server-only';
import { revalidateTag, updateTag } from 'next/cache';

export const profileTag = (userId: string) => `profile:${userId}`;
export const handleTag = (handle: string) => `handle:${handle}`;

/**
 * After a create, edit or refresh (route handlers). The design served the old
 * page while a new one built (`revalidateTag(tag, 'max')`), but Next records
 * that as "expires in a year", which overwrites an earlier immediate expiry
 * from `updateTag`. A hide or a switch to private followed by any edit would
 * then serve the old page once more. So every change expires the profile now;
 * the next visit renders it fresh.
 */
export function profileChanged(userId: string): void {
  revalidateTag(profileTag(userId), { expire: 0 });
}

/** After hiding, deleting, or a privacy or handle change: clear now. Server Actions only. */
export function clearProfileNow(userId: string, ...handles: (string | null)[]): void {
  updateTag(profileTag(userId));
  for (const handle of handles) if (handle) updateTag(handleTag(handle));
}
