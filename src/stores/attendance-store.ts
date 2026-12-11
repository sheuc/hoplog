// What the logging screens need from storage. ServerStore talks to /api/*;
// BrowserStore (demo mode, build step 8) uses IndexedDB only. Components
// never call fetch directly.

import type { CatalogHit, CatalogKind } from '@/lib/catalog-search';
import type { CatalogJsonCompetition } from '@/lib/catalog-json';
import type { LatLng } from '@/lib/geo';
import type {
  Attendance,
  AttendanceInput,
  AttendancePatch,
  Issue,
  LookupFailure,
  LookupResult,
  NewGround,
  NewTeam,
} from '@/lib/types';

export type CreateOutcome =
  | { ok: Attendance }
  | { alreadyLogged: string }
  | { nearDuplicate: Attendance[] }
  | { queued: true }
  | { invalid: Issue[] };

export type UpdateOutcome = { ok: Attendance } | { alreadyLogged: string } | { notFound: true } | { invalid: Issue[] };

export type ListFilter = { year?: number; competitionId?: string };

export type RefreshOutcome = { updated: number; stillPending: number } | { failure: LookupFailure };

export interface AttendanceStore {
  /** Matches on a date in the covered leagues. Never throws for provider or connection problems. */
  lookup(date: string): Promise<LookupResult>;
  /** Fetches results for pending looked-up matches. */
  refreshPending(): Promise<RefreshOutcome>;
  /** Copies the provider's current status and score onto one looked-up match. */
  refreshFromSource(id: string): Promise<{ ok: Attendance } | { failure: LookupFailure }>;
  list(filter?: ListFilter): Promise<Attendance[]>;
  create(input: AttendanceInput): Promise<CreateOutcome>;
  update(id: string, patch: AttendancePatch): Promise<UpdateOutcome>;
  updateNames(id: string): Promise<Attendance>;
  searchCatalog(query: string, kind: CatalogKind): Promise<CatalogHit[]>;
  /** A team or ground by ID, for showing a suggestion or an existing choice. */
  catalogEntry(id: string, kind: CatalogKind): Promise<CatalogHit | null>;
  competitions(): Promise<CatalogJsonCompetition[]>;
  /** A ground's coordinates, for checking in. Works offline from the cached catalog. */
  groundLocation(groundId: string): Promise<LatLng | null>;
  suggestHomeGround(teamId: string, date: string): Promise<string | null>;
  createTeam(input: NewTeam): Promise<CatalogHit>;
  createGround(input: NewGround): Promise<CatalogHit>;
  linkProviderTeam(footballDataTeamId: number, teamId: string): Promise<void>;
  remove(id: string): Promise<void>;
}

/** A failure the user should see: signed out, invalid input, or the server refusing. */
export class StoreError extends Error {
  constructor(
    message: string,
    readonly code: 'signed_out' | 'offline' | 'invalid' | 'conflict' | 'not_found' | 'failed',
    readonly issues: Issue[] = [],
  ) {
    super(message);
    this.name = 'StoreError';
  }
}
