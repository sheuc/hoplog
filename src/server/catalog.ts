// Catalog queries that depend on dates. The rest of the catalog service
// (create, link, the user's own entities) arrives in build step 5.

import 'server-only';
import { and, eq, gt, isNull, lte, or } from 'drizzle-orm';
import type { Database } from '@/db/client';
import { groundNames, teamHomeGrounds } from '@/db/schema';

/** Rows whose half-open [validFrom, validTo) range contains `date`. */
function validOn(
  validFrom: typeof teamHomeGrounds.validFrom | typeof groundNames.validFrom,
  validTo: typeof teamHomeGrounds.validTo | typeof groundNames.validTo,
  date: string,
) {
  return and(or(isNull(validFrom), lte(validFrom, date)), or(isNull(validTo), gt(validTo, date)));
}

/** The team's home ground on `date` (YYYY-MM-DD), or null if none is recorded. */
export async function homeGroundOn(db: Database, teamId: string, date: string): Promise<string | null> {
  const [row] = await db
    .select({ groundId: teamHomeGrounds.groundId })
    .from(teamHomeGrounds)
    .where(and(eq(teamHomeGrounds.teamId, teamId), validOn(teamHomeGrounds.validFrom, teamHomeGrounds.validTo, date)))
    .limit(1);
  return row?.groundId ?? null;
}

type NameRange = { name: string; validFrom: string | null; validTo: string | null };

/**
 * Picks the official name for `date` from a ground's official names.
 * If no range covers the date: before the first name → the first name;
 * after the last one ended → the last name.
 */
export function pickNameOn(names: NameRange[], date: string): string | null {
  const covering = names.find(
    (n) => (n.validFrom === null || n.validFrom <= date) && (n.validTo === null || date < n.validTo),
  );
  if (covering) return covering.name;
  const byStart = names.toSorted((a, b) => (a.validFrom ?? '').localeCompare(b.validFrom ?? ''));
  const next = byStart.find((n) => n.validFrom !== null && n.validFrom > date);
  return next?.name ?? byStart.at(-1)?.name ?? null;
}

/** The ground's official name on `date` (see pickNameOn for gaps). */
export async function groundNameOn(db: Database, groundId: string, date: string): Promise<string | null> {
  const names = await db
    .select({ name: groundNames.name, validFrom: groundNames.validFrom, validTo: groundNames.validTo })
    .from(groundNames)
    .where(and(eq(groundNames.groundId, groundId), eq(groundNames.isAlias, false)));
  return pickNameOn(names, date);
}
