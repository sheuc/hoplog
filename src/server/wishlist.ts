// The grounds wishlist: grounds the user wants to visit. Private. Every
// function filters by the signed-in user's ID.

import 'server-only';
import { and, asc, eq, inArray } from 'drizzle-orm';
import type { Queryable } from '@/db/client';
import { groundNames, grounds, wishlistGrounds } from '@/db/schema';
import { pickNameOn, visibleTo } from './catalog';

export type WishlistGround = {
  groundId: string;
  name: string;
  city: string | null;
  countryCode: string;
  latitude: number;
  longitude: number;
  addedAt: string;
};

/** Oldest first. Names are each ground's official name on `today`. */
export async function listWishlist(db: Queryable, userId: string, today: string): Promise<WishlistGround[]> {
  const rows = await db
    .select({ ground: grounds, addedAt: wishlistGrounds.createdAt })
    .from(wishlistGrounds)
    .innerJoin(grounds, eq(wishlistGrounds.groundId, grounds.id))
    .where(eq(wishlistGrounds.userId, userId))
    .orderBy(asc(wishlistGrounds.createdAt));
  if (rows.length === 0) return [];
  const names = await db
    .select()
    .from(groundNames)
    .where(and(inArray(groundNames.groundId, rows.map((r) => r.ground.id)), eq(groundNames.isAlias, false)));
  const byGround = Map.groupBy(names, (n) => n.groundId);
  return rows.map(({ ground: g, addedAt }) => ({
    groundId: g.id,
    name: pickNameOn(byGround.get(g.id) ?? [], today) ?? g.id,
    city: g.city,
    countryCode: g.countryCode,
    latitude: g.latitude,
    longitude: g.longitude,
    addedAt: addedAt.toISOString(),
  }));
}

/** False if the ground doesn't exist or isn't visible to the user. Adding twice is fine. */
export async function addToWishlist(db: Queryable, userId: string, groundId: string): Promise<boolean> {
  const [ground] = await db
    .select({ id: grounds.id })
    .from(grounds)
    .where(and(eq(grounds.id, groundId), visibleTo(grounds.createdByUserId, userId)));
  if (!ground) return false;
  await db.insert(wishlistGrounds).values({ userId, groundId }).onConflictDoNothing();
  return true;
}

export async function removeFromWishlist(db: Queryable, userId: string, groundId: string): Promise<boolean> {
  const rows = await db
    .delete(wishlistGrounds)
    .where(and(eq(wishlistGrounds.userId, userId), eq(wishlistGrounds.groundId, groundId)))
    .returning({ groundId: wishlistGrounds.groundId });
  return rows.length > 0;
}

/** Ground IDs on the wishlist, for the export file. */
export async function wishlistGroundIds(db: Queryable, userId: string): Promise<string[]> {
  const rows = await db
    .select({ groundId: wishlistGrounds.groundId })
    .from(wishlistGrounds)
    .where(eq(wishlistGrounds.userId, userId))
    .orderBy(asc(wishlistGrounds.createdAt));
  return rows.map((r) => r.groundId);
}
