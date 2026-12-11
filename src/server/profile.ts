// The public profile loader. `buildPublicProfile` does the work and is tested
// against a database; `loadPublicProfile` caches it (see "Public profile").

import 'server-only';
import { eq } from 'drizzle-orm';
import { cacheLife, cacheTag } from 'next/cache';
import { getDb, type Queryable } from '@/db/client';
import { attendances, competitions, grounds, user } from '@/db/schema';
import { summarizeProfile, type PublicProfile } from '@/lib/profile';
import { toAttendance } from './attendances';
import { handleTag, profileTag } from './profile-cache';

/**
 * The public view of `handle`'s log. `profile` is null when the user is
 * private; the whole result is null when no user has the handle. (The user ID
 * is returned either way, so the cache can be tagged with it.)
 */
export async function buildPublicProfile(
  db: Queryable,
  handle: string,
): Promise<{ userId: string; profile: PublicProfile | null } | null> {
  const [owner] = await db
    .select({ id: user.id, name: user.name, handle: user.handle, profilePublic: user.profilePublic })
    .from(user)
    .where(eq(user.handle, handle));
  if (!owner) return null;
  if (!owner.profilePublic || !owner.handle) return { userId: owner.id, profile: null };

  const rows = await db
    .select({
      attendance: attendances,
      competitionName: competitions.name,
      ground: { city: grounds.city, countryCode: grounds.countryCode, latitude: grounds.latitude, longitude: grounds.longitude },
    })
    .from(attendances)
    .innerJoin(grounds, eq(attendances.groundId, grounds.id))
    .leftJoin(competitions, eq(attendances.competitionId, competitions.id))
    .where(eq(attendances.userId, owner.id));

  const summary = summarizeProfile(
    rows.map((r) => ({ ...toAttendance(r.attendance), competitionName: r.competitionName, ground: r.ground })),
    'public',
  );
  return { userId: owner.id, profile: { handle: owner.handle, displayName: owner.name, ...summary } };
}

/**
 * Cached for as long as possible; cleared through the `handle:` and
 * `profile:` tags (src/server/profile-cache.ts).
 */
export async function loadPublicProfile(handle: string): Promise<PublicProfile | null> {
  'use cache';
  cacheLife('max');
  cacheTag(handleTag(handle));
  const result = await buildPublicProfile(getDb(), handle);
  if (!result) return null;
  cacheTag(profileTag(result.userId));
  return result.profile;
}
