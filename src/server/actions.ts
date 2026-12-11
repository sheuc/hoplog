'use server';

// The Server Actions. Arguments come from the browser, so each is checked
// here; the user is always the session's.

import 'server-only';
import { eq } from 'drizzle-orm';
import { getDb } from '@/db/client';
import { user as users } from '@/db/schema';
import { roundHome } from '@/lib/geo';
import { todayUtc } from '@/lib/timezone';
import { handleProblem } from '@/lib/handle';
import * as attendances from './attendances';
import * as lists from './collections';
import * as sheet from './sheet-import';
import * as homeClub from './home-club';
import * as wishlist from './wishlist';
import { clearProfileNow, profileChanged } from './profile-cache';
import { requireUserForApi, UnauthenticatedError, type SessionUser } from './require-user';

export type ActionResult = { ok: true } | { error: string };

async function asUser(run: (user: SessionUser) => Promise<ActionResult>): Promise<ActionResult> {
  try {
    return await run(await requireUserForApi());
  } catch (error) {
    if (error instanceof UnauthenticatedError) return { error: 'You’re signed out. Sign in and try again.' };
    throw error;
  }
}

const NOT_FOUND: ActionResult = { error: 'That match doesn’t exist.' };

export async function setHidden(id: string, hidden: boolean): Promise<ActionResult> {
  return asUser(async (user) => {
    if (typeof id !== 'string' || typeof hidden !== 'boolean') return { error: 'Bad request.' };
    if (!(await attendances.setHidden(getDb(), user.id, id, hidden))) return NOT_FOUND;
    if (hidden) clearProfileNow(user.id);
    else profileChanged(user.id);
    return { ok: true };
  });
}

export async function deleteAttendance(id: string): Promise<ActionResult> {
  return asUser(async (user) => {
    if (typeof id !== 'string') return { error: 'Bad request.' };
    if (!(await attendances.deleteAttendance(getDb(), user.id, id))) return NOT_FOUND;
    clearProfileNow(user.id);
    return { ok: true };
  });
}

async function currentHandle(userId: string): Promise<string | null> {
  const [row] = await getDb().select({ handle: users.handle }).from(users).where(eq(users.id, userId));
  return row?.handle ?? null;
}

export async function setProfilePublic(value: boolean): Promise<ActionResult> {
  return asUser(async (user) => {
    if (typeof value !== 'boolean') return { error: 'Bad request.' };
    const handle = await currentHandle(user.id);
    if (value && !handle) return { error: 'Choose a handle before making your profile public.' };
    await getDb().update(users).set({ profilePublic: value }).where(eq(users.id, user.id));
    clearProfileNow(user.id, handle);
    return { ok: true };
  });
}

export async function setHandle(handle: string): Promise<ActionResult> {
  return asUser(async (user) => {
    if (typeof handle !== 'string') return { error: 'Bad request.' };
    const next = handle.trim().toLowerCase();
    const problem = handleProblem(next);
    if (problem) return { error: problem };
    const previous = await currentHandle(user.id);
    if (previous === next) return { ok: true };
    const [taken] = await getDb().select({ id: users.id }).from(users).where(eq(users.handle, next));
    if (taken) return { error: 'That handle is taken.' };
    await getDb().update(users).set({ handle: next }).where(eq(users.id, user.id));
    clearProfileNow(user.id, previous, next);
    return { ok: true };
  });
}

export async function setDisplayName(name: string): Promise<ActionResult> {
  return asUser(async (user) => {
    if (typeof name !== 'string') return { error: 'Bad request.' };
    const trimmed = name.trim();
    if (trimmed.length < 1 || trimmed.length > 60) return { error: 'A display name is 1 to 60 characters long.' };
    await getDb().update(users).set({ name: trimmed }).where(eq(users.id, user.id));
    profileChanged(user.id);
    return { ok: true };
  });
}

const isCoordinate = (value: unknown, limit: number): value is number =>
  typeof value === 'number' && Number.isFinite(value) && Math.abs(value) <= limit;

/** Sets the private home location (rounded to about 1 km), or clears it with nulls. */
export async function setHomeLocation(latitude: number | null, longitude: number | null): Promise<ActionResult> {
  return asUser(async (user) => {
    const clear = latitude === null && longitude === null;
    if (!clear && !(isCoordinate(latitude, 90) && isCoordinate(longitude, 180))) {
      return { error: 'Enter a latitude from -90 to 90 and a longitude from -180 to 180.' };
    }
    await getDb()
      .update(users)
      .set(clear ? { homeLatitude: null, homeLongitude: null } : { homeLatitude: roundHome(latitude!), homeLongitude: roundHome(longitude!) })
      .where(eq(users.id, user.id));
    return { ok: true };
  });
}

/** Sets the home club and home city shown on the overview. Null or blank clears one. */
export async function setHomeClub(teamId: string | null, city: string): Promise<ActionResult> {
  return asUser(async (user) => {
    if ((teamId !== null && (typeof teamId !== 'string' || teamId.length > 100)) || typeof city !== 'string') {
      return { error: 'Bad request.' };
    }
    switch (await homeClub.setHomeClub(getDb(), user.id, teamId, city)) {
      case 'unknown-team':
        return { error: 'That team doesn’t exist.' };
      case 'bad-city':
        return { error: `A home city is plain text, up to ${homeClub.HOME_CITY_MAX} characters.` };
      case 'ok':
        return { ok: true };
    }
  });
}

export async function addToWishlist(groundId: string): Promise<ActionResult> {
  return asUser(async (user) => {
    if (typeof groundId !== 'string' || groundId.length > 100) return { error: 'Bad request.' };
    if (!(await wishlist.addToWishlist(getDb(), user.id, groundId))) return { error: 'That ground doesn’t exist.' };
    return { ok: true };
  });
}

export async function removeFromWishlist(groundId: string): Promise<ActionResult> {
  return asUser(async (user) => {
    if (typeof groundId !== 'string') return { error: 'Bad request.' };
    await wishlist.removeFromWishlist(getDb(), user.id, groundId);
    return { ok: true };
  });
}

const isId = (value: unknown): value is string => typeof value === 'string' && value.length > 0 && value.length <= 100;
const LIST_MISSING: ActionResult = { error: 'That list doesn’t exist.' };
const NAME_TAKEN: ActionResult = { error: 'You already have a list with that name.' };

/** A new ground list ("collection"), with an optional deadline (YYYY-MM-DD). */
export async function createCollection(name: string, deadline: string | null): Promise<ActionResult> {
  return asUser(async (user) => {
    const fields = lists.checkFields(name, deadline);
    if (typeof fields === 'string') return { error: fields };
    const result = await lists.createCollection(getDb(), user.id, fields);
    if ('ok' in result) return { ok: true };
    return result.error === 'taken' ? NAME_TAKEN : { error: 'You have as many lists as you can have. Delete one first.' };
  });
}

export async function updateCollection(id: string, name: string, deadline: string | null): Promise<ActionResult> {
  return asUser(async (user) => {
    if (!isId(id)) return { error: 'Bad request.' };
    const fields = lists.checkFields(name, deadline);
    if (typeof fields === 'string') return { error: fields };
    const result = await lists.updateCollection(getDb(), user.id, id, fields);
    return result === 'ok' ? { ok: true } : result === 'taken' ? NAME_TAKEN : LIST_MISSING;
  });
}

export async function deleteCollection(id: string): Promise<ActionResult> {
  return asUser(async (user) => {
    if (!isId(id)) return { error: 'Bad request.' };
    return (await lists.deleteCollection(getDb(), user.id, id)) ? { ok: true } : LIST_MISSING;
  });
}

export async function addToCollection(id: string, groundId: string): Promise<ActionResult> {
  return asUser(async (user) => {
    if (!isId(id) || !isId(groundId)) return { error: 'Bad request.' };
    switch (await lists.addGround(getDb(), user.id, id, groundId)) {
      case 'ok':
        return { ok: true };
      case 'missing-list':
        return LIST_MISSING;
      case 'missing-ground':
        return { error: 'That ground doesn’t exist.' };
      case 'full':
        return { error: 'That list is full.' };
    }
  });
}

export async function removeFromCollection(id: string, groundId: string): Promise<ActionResult> {
  return asUser(async (user) => {
    if (!isId(id) || !isId(groundId)) return { error: 'Bad request.' };
    await lists.removeGround(getDb(), user.id, id, groundId);
    return { ok: true };
  });
}

export type ImportSheetResult = { ok: true; outcomes: sheet.RowOutcome[] } | { error: string };

/** Saves rows read from a pasted spreadsheet, each on its own. See src/server/sheet-import.ts. */
export async function importSheet(rows: sheet.ImportRow[]): Promise<ImportSheetResult> {
  try {
    const user = await requireUserForApi();
    const parsed = sheet.importRowsSchema.safeParse(rows);
    if (!parsed.success) return { error: 'Bad request.' };
    const outcomes = await sheet.importRows(getDb(), user.id, parsed.data, todayUtc());
    if (outcomes.some((o) => o.outcome === 'created')) profileChanged(user.id);
    return { ok: true, outcomes };
  } catch (error) {
    if (error instanceof UnauthenticatedError) return { error: 'You’re signed out. Sign in and try again.' };
    throw error;
  }
}

/** Undoes an import: deletes the matches it made, by ID. */
export async function undoSheetImport(ids: string[]): Promise<ActionResult> {
  return asUser(async (user) => {
    if (!Array.isArray(ids) || ids.length > 500 || !ids.every(isId)) return { error: 'Bad request.' };
    await sheet.deleteImported(getDb(), user.id, ids);
    clearProfileNow(user.id);
    return { ok: true };
  });
}
