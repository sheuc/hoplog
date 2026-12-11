// App-wide constants. Values that differ per environment come from
// environment variables; see .env.example.

export const APP_NAME = 'Hoplog';

/** Handle whose public profile is built at deploy time. Server-side only. */
export const AUTHOR_HANDLE: string | null = process.env.AUTHOR_HANDLE || null;

/** Handles that would clash with routes or look official. */
export const RESERVED_HANDLES: ReadonlySet<string> = new Set([
  'admin',
  'api',
  'demo',
  'log',
  'matches',
  'settings',
  'signin',
  'sources',
  'stats',
  'grounds',
  'overview',
  'import',
  'u',
  'about',
  'help',
]);

export type MapMode = 'tiles' | 'outline';

/** `tiles` uses OpenFreeMap; `outline` uses the local Natural Earth style. */
export const MAP_MODE: MapMode =
  process.env.NEXT_PUBLIC_MAP_MODE === 'outline' ? 'outline' : 'tiles';

export const LOOKUP_TIMEOUT_MS = 5_000;
export const PENDING_REFRESH_AFTER_HOURS = 3;
export const EXPORT_REMINDER_DAYS = 30;
export const IMPORT_MAX_BYTES = 4 * 1024 * 1024;
