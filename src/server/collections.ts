// The user's own ground lists. Private. Every function filters by the
// signed-in user's ID; a list ID from another user behaves as missing.

import 'server-only';
import { randomUUID } from 'node:crypto';
import { and, asc, count, eq, inArray, sql } from 'drizzle-orm';
import type { Queryable } from '@/db/client';
import { collectionGrounds, collections, groundNames, grounds } from '@/db/schema';
import { COLLECTION_GROUNDS_MAX, COLLECTION_NAME_MAX, COLLECTIONS_MAX, type Collection } from '@/lib/collections';
import { isIsoDate } from '@/lib/timezone';
import { pickNameOn, visibleTo } from './catalog';

/** Oldest list first; grounds in the order added, named as on `today`. */
export async function listCollections(db: Queryable, userId: string, today: string): Promise<Collection[]> {
  const lists = await db.select().from(collections).where(eq(collections.userId, userId)).orderBy(asc(collections.createdAt), asc(collections.name));
  if (lists.length === 0) return [];
  const members = await db
    .select({ collectionId: collectionGrounds.collectionId, ground: grounds })
    .from(collectionGrounds)
    .innerJoin(grounds, eq(collectionGrounds.groundId, grounds.id))
    .where(inArray(collectionGrounds.collectionId, lists.map((l) => l.id)))
    .orderBy(asc(collectionGrounds.createdAt), asc(collectionGrounds.groundId));
  const groundIds = [...new Set(members.map((m) => m.ground.id))];
  const names = groundIds.length
    ? await db.select().from(groundNames).where(and(inArray(groundNames.groundId, groundIds), eq(groundNames.isAlias, false)))
    : [];
  const byGround = Map.groupBy(names, (n) => n.groundId);
  const byList = Map.groupBy(members, (m) => m.collectionId);
  return lists.map((l) => ({
    id: l.id,
    name: l.name,
    deadline: l.deadline,
    grounds: (byList.get(l.id) ?? []).map(({ ground: g }) => ({
      groundId: g.id,
      name: pickNameOn(byGround.get(g.id) ?? [], today) ?? g.id,
      city: g.city,
      countryCode: g.countryCode,
      latitude: g.latitude,
      longitude: g.longitude,
    })),
  }));
}

export type CollectionFields = { name: string; deadline: string | null };

/** Tidies and checks a list's name and deadline. A string is the problem. */
export function checkFields(name: unknown, deadline: unknown): CollectionFields | string {
  if (typeof name !== 'string' || (deadline !== null && typeof deadline !== 'string')) return 'Bad request.';
  const tidied = name.replace(/\s+/g, ' ').trim();
  if (tidied.length < 1 || tidied.length > COLLECTION_NAME_MAX) return `A list name is 1 to ${COLLECTION_NAME_MAX} characters long.`;
  const day = deadline?.trim() || null;
  if (day !== null && !isIsoDate(day)) return 'Enter the deadline as a date.';
  return { name: tidied, deadline: day };
}

const nameTaken = (db: Queryable, userId: string, name: string, exceptId?: string) =>
  db
    .select({ id: collections.id })
    .from(collections)
    .where(
      and(
        eq(collections.userId, userId),
        sql`lower(${collections.name}) = lower(${name})`,
        exceptId ? sql`${collections.id} <> ${exceptId}` : undefined,
      ),
    )
    .then((rows) => rows.length > 0);

export type CreateResult = { ok: string } | { error: 'taken' | 'too-many' };

export async function createCollection(db: Queryable, userId: string, fields: CollectionFields): Promise<CreateResult> {
  const [{ n }] = (await db.select({ n: count() }).from(collections).where(eq(collections.userId, userId))) as [{ n: number }];
  if (n >= COLLECTIONS_MAX) return { error: 'too-many' };
  if (await nameTaken(db, userId, fields.name)) return { error: 'taken' };
  const id = randomUUID();
  await db.insert(collections).values({ id, userId, ...fields });
  return { ok: id };
}

export type ChangeResult = 'ok' | 'missing' | 'taken';

export async function updateCollection(db: Queryable, userId: string, id: string, fields: CollectionFields): Promise<ChangeResult> {
  if (await nameTaken(db, userId, fields.name, id)) return 'taken';
  const rows = await db
    .update(collections)
    .set(fields)
    .where(and(eq(collections.id, id), eq(collections.userId, userId)))
    .returning({ id: collections.id });
  return rows.length > 0 ? 'ok' : 'missing';
}

export async function deleteCollection(db: Queryable, userId: string, id: string): Promise<boolean> {
  const rows = await db
    .delete(collections)
    .where(and(eq(collections.id, id), eq(collections.userId, userId)))
    .returning({ id: collections.id });
  return rows.length > 0;
}

const owns = (db: Queryable, userId: string, id: string) =>
  db
    .select({ id: collections.id })
    .from(collections)
    .where(and(eq(collections.id, id), eq(collections.userId, userId)))
    .then((rows) => rows.length > 0);

export type AddResult = 'ok' | 'missing-list' | 'missing-ground' | 'full';

/** Adding a ground that's already there is fine. */
export async function addGround(db: Queryable, userId: string, collectionId: string, groundId: string): Promise<AddResult> {
  if (!(await owns(db, userId, collectionId))) return 'missing-list';
  const [ground] = await db
    .select({ id: grounds.id })
    .from(grounds)
    .where(and(eq(grounds.id, groundId), visibleTo(grounds.createdByUserId, userId)));
  if (!ground) return 'missing-ground';
  const [{ n }] = (await db.select({ n: count() }).from(collectionGrounds).where(eq(collectionGrounds.collectionId, collectionId))) as [
    { n: number },
  ];
  if (n >= COLLECTION_GROUNDS_MAX) return 'full';
  await db.insert(collectionGrounds).values({ collectionId, groundId }).onConflictDoNothing();
  return 'ok';
}

export async function removeGround(db: Queryable, userId: string, collectionId: string, groundId: string): Promise<boolean> {
  if (!(await owns(db, userId, collectionId))) return false;
  const rows = await db
    .delete(collectionGrounds)
    .where(and(eq(collectionGrounds.collectionId, collectionId), eq(collectionGrounds.groundId, groundId)))
    .returning({ groundId: collectionGrounds.groundId });
  return rows.length > 0;
}

/** For the export: each list with its ground IDs, oldest first. */
export async function collectionsForExport(db: Queryable, userId: string) {
  const lists = await db.select().from(collections).where(eq(collections.userId, userId)).orderBy(asc(collections.createdAt), asc(collections.name));
  if (lists.length === 0) return [];
  const members = await db
    .select()
    .from(collectionGrounds)
    .where(inArray(collectionGrounds.collectionId, lists.map((l) => l.id)))
    .orderBy(asc(collectionGrounds.createdAt), asc(collectionGrounds.groundId));
  const byList = Map.groupBy(members, (m) => m.collectionId);
  return lists.map((l) => ({ name: l.name, deadline: l.deadline, groundIds: (byList.get(l.id) ?? []).map((m) => m.groundId) }));
}
