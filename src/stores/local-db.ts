// The signed-in app's own IndexedDB database (demo mode has a separate one):
// the outbox, the user's own teams and grounds for offline search, and the
// last known sign-in answer.

import { openDB, type DBSchema, type IDBPDatabase } from 'idb';
import type { OutboxEntry } from '@/lib/outbox';
import type { OwnEntities } from './catalog-index';

type MetaValues = { ownEntities: OwnEntities; signedIn: boolean };
type MetaKey = keyof MetaValues;
type MetaRow = { key: MetaKey; value: MetaValues[MetaKey] };

interface HoplogDb extends DBSchema {
  outbox: { key: string; value: OutboxEntry; indexes: { createdAt: string } };
  meta: { key: MetaKey; value: MetaRow };
}

let db: Promise<IDBPDatabase<HoplogDb>> | undefined;

export function localDb(): Promise<IDBPDatabase<HoplogDb>> {
  db ??= openDB<HoplogDb>('hoplog', 1, {
    upgrade(database) {
      database.createObjectStore('outbox', { keyPath: 'id' }).createIndex('createdAt', 'createdAt');
      database.createObjectStore('meta', { keyPath: 'key' });
    },
  });
  db.catch(() => (db = undefined));
  return db;
}

async function readMeta<K extends MetaKey>(key: K): Promise<MetaValues[K] | undefined> {
  try {
    const row = await (await localDb()).get('meta', key);
    // Each key is only ever written with its own type (writeMeta).
    return row?.value as MetaValues[K] | undefined;
  } catch {
    return undefined; // private browsing or storage blocked: behave as if empty
  }
}

async function writeMeta<K extends MetaKey>(key: K, value: MetaValues[K]): Promise<void> {
  try {
    await (await localDb()).put('meta', { key, value });
  } catch {
    // Nothing to do: offline use just won't have this.
  }
}

/** The user's own teams and grounds, saved on each online load for offline search. */
export const cachedOwnEntities = () => readMeta('ownEntities');
export const saveOwnEntities = (value: OwnEntities) => writeMeta('ownEntities', value);

/** The last answer from the session check, trusted when offline. */
export const lastSignedIn = () => readMeta('signedIn');
export const saveSignedIn = (value: boolean) => writeMeta('signedIn', value);
