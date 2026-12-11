// The user's own ground lists ("collections") and their progress. Progress
// comes from the log: a ground is done once any counted match was there.
// Worked out when shown and never stored.

import type { DatePrecision } from './types';

export const COLLECTION_NAME_MAX = 60;
export const COLLECTIONS_MAX = 50;
export const COLLECTION_GROUNDS_MAX = 300;

export type CollectionGround = {
  groundId: string;
  name: string;
  city: string | null;
  countryCode: string;
  latitude: number;
  longitude: number;
};

export type Collection = {
  id: string;
  name: string;
  /** YYYY-MM-DD, or null for no deadline. */
  deadline: string | null;
  /** In the order they were added. */
  grounds: CollectionGround[];
};

export type FirstVisit = { on: string; precision: DatePrecision };

export type DeadlineStatus =
  | { kind: 'none' }
  /** Not done yet, and the deadline hasn't passed. */
  | { kind: 'open'; daysLeft: number }
  | { kind: 'met' }
  | { kind: 'late' }
  | { kind: 'missed' };

export type CollectionProgress = Omit<Collection, 'grounds'> & {
  grounds: (CollectionGround & { visited: FirstVisit | null })[];
  visited: number;
  total: number;
  /** When the last ground was first visited, once every ground has been. */
  completedOn: FirstVisit | null;
  status: DeadlineStatus;
};

const DAY_MS = 86_400_000;
const daysBetween = (from: string, to: string) => Math.round((Date.parse(to) - Date.parse(from)) / DAY_MS);

export function collectionProgress(
  collection: Collection,
  firstVisits: ReadonlyMap<string, FirstVisit>,
  today: string,
): CollectionProgress {
  const grounds = collection.grounds.map((g) => ({ ...g, visited: firstVisits.get(g.groundId) ?? null }));
  const done = grounds.filter((g) => g.visited);
  const total = grounds.length;
  const completedOn =
    total > 0 && done.length === total
      ? done.map((g) => g.visited!).reduce((latest, v) => (v.on > latest.on ? v : latest))
      : null;

  let status: DeadlineStatus;
  if (!collection.deadline) status = { kind: 'none' };
  else if (completedOn) status = { kind: completedOn.on <= collection.deadline ? 'met' : 'late' };
  else if (today > collection.deadline) status = { kind: 'missed' };
  else status = { kind: 'open', daysLeft: daysBetween(today, collection.deadline) };

  return { ...collection, grounds, visited: done.length, total, completedOn, status };
}

/** Most nearly done first, then by name; finished lists last. */
export function sortProgress(lists: readonly CollectionProgress[]): CollectionProgress[] {
  const share = (l: CollectionProgress) => (l.total === 0 ? 0 : l.visited / l.total);
  const finished = (l: CollectionProgress) => (l.completedOn ? 1 : 0);
  return [...lists].sort((a, b) => finished(a) - finished(b) || share(b) - share(a) || a.name.localeCompare(b.name));
}
