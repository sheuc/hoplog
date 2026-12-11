// The signed-in store: every call goes to /api/*. Deleting goes through the
// deleteAttendance Server Action, passed in by the page (this folder can't
// import src/server).

import type { CatalogJson, CatalogJsonGround, CatalogJsonTeam } from '@/lib/catalog-json';
import {
  LOOKUP_FAILURE_MESSAGES,
  type Attendance,
  type AttendanceInput,
  type AttendancePatch,
  type Issue,
  type LookupFailure,
  type LookupResult,
  type NewGround,
  type NewTeam,
} from '@/lib/types';
import type { AttendanceStore, CreateOutcome, ListFilter, RefreshOutcome, UpdateOutcome } from './attendance-store';
import { StoreError } from './attendance-store';
import { CatalogIndex, type OwnEntities } from './catalog-index';

type DeleteAction = (id: string) => Promise<{ ok: true } | { error: string }>;

type ApiReply = { status: number; body: Record<string, unknown> };

async function api(path: string, init?: RequestInit & { json?: unknown }): Promise<ApiReply> {
  const { json, ...rest } = init ?? {};
  let response: Response;
  try {
    response = await fetch(path, {
      ...rest,
      headers: json === undefined ? rest.headers : { 'content-type': 'application/json', ...rest.headers },
      body: json === undefined ? rest.body : JSON.stringify(json),
    });
  } catch {
    throw new StoreError('No connection. Try again when you’re back online.', 'offline');
  }
  if (response.status === 401) throw new StoreError('You’re signed out. Sign in and try again.', 'signed_out');
  const body = (await response.json().catch(() => ({}))) as Record<string, unknown>;
  if (response.status >= 500) throw new StoreError('Something went wrong on the server. Try again.', 'failed');
  return { status: response.status, body };
}

const OFFLINE: { failure: LookupFailure } = { failure: { type: 'offline', message: LOOKUP_FAILURE_MESSAGES.offline } };
const isOffline = () => typeof navigator !== 'undefined' && navigator.onLine === false;

/** A failed connection becomes the `offline` failure; signing out still throws. */
async function orOffline<T>(run: () => Promise<T>): Promise<T | typeof OFFLINE> {
  if (isOffline()) return OFFLINE;
  try {
    return await run();
  } catch (error) {
    if (error instanceof StoreError && error.code === 'signed_out') throw error;
    if (error instanceof StoreError && error.code === 'offline') return OFFLINE;
    throw error;
  }
}

function invalid(body: Record<string, unknown>): Issue[] {
  return Array.isArray(body.issues) ? (body.issues as Issue[]) : [];
}

export class ServerStore implements AttendanceStore {
  private index: Promise<CatalogIndex> | undefined;

  constructor(private readonly actions: { deleteAttendance?: DeleteAction } = {}) {}

  private catalogIndex(): Promise<CatalogIndex> {
    this.index ??= (async () => {
      const [catalog, own] = await Promise.all([
        fetch('/catalog.json').then((r) => {
          if (!r.ok) throw new StoreError('The team and ground list didn’t load.', 'failed');
          return r.json() as Promise<CatalogJson>;
        }),
        api('/api/me/entities').then((r) => r.body as OwnEntities),
      ]);
      return new CatalogIndex(catalog, own);
    })();
    this.index.catch(() => (this.index = undefined)); // let the next call retry
    return this.index;
  }

  async lookup(date: string): Promise<LookupResult> {
    return orOffline(async () => {
      const { body } = await api(`/api/lookup?date=${encodeURIComponent(date)}`);
      return body as LookupResult;
    });
  }

  async refreshPending(): Promise<RefreshOutcome> {
    return orOffline(async () => (await api('/api/attendances/refresh-pending', { method: 'POST' })).body as RefreshOutcome);
  }

  async refreshFromSource(id: string): Promise<{ ok: Attendance } | { failure: LookupFailure }> {
    return orOffline(async () => {
      const { status, body } = await api(`/api/attendances/${encodeURIComponent(id)}/refresh`, { method: 'POST' });
      if (status === 404) throw new StoreError('That match doesn’t exist.', 'not_found');
      if (status === 400) throw new StoreError(String(body.message ?? 'This match was entered by hand.'), 'invalid');
      if (body.failure) return { failure: body.failure as LookupFailure };
      return { ok: body.attendance as Attendance };
    });
  }

  async list(filter: ListFilter = {}): Promise<Attendance[]> {
    const params = new URLSearchParams();
    if (filter.year !== undefined) params.set('year', String(filter.year));
    if (filter.competitionId) params.set('competitionId', filter.competitionId);
    const { body } = await api(`/api/attendances?${params}`);
    return body.attendances as Attendance[];
  }

  async create(input: AttendanceInput): Promise<CreateOutcome> {
    const { status, body } = await api('/api/attendances', { method: 'POST', json: input });
    if (status === 201) return { ok: body.attendance as Attendance };
    if (body.code === 'already_logged') return { alreadyLogged: body.existingId as string };
    if (body.code === 'near_duplicate') return { nearDuplicate: body.existing as Attendance[] };
    return { invalid: invalid(body) };
  }

  async update(id: string, patch: AttendancePatch): Promise<UpdateOutcome> {
    const { status, body } = await api(`/api/attendances/${encodeURIComponent(id)}`, { method: 'PATCH', json: patch });
    if (status === 200) return { ok: body.attendance as Attendance };
    if (status === 404) return { notFound: true };
    if (body.code === 'already_logged') return { alreadyLogged: body.existingId as string };
    return { invalid: invalid(body) };
  }

  async updateNames(id: string): Promise<Attendance> {
    const { status, body } = await api(`/api/attendances/${encodeURIComponent(id)}/update-names`, { method: 'POST' });
    if (status !== 200) throw new StoreError('That match doesn’t exist.', 'not_found');
    return body.attendance as Attendance;
  }

  async searchCatalog(query: string, kind: 'team' | 'ground') {
    return (await this.catalogIndex()).search(query, kind);
  }

  async catalogEntry(id: string, kind: 'team' | 'ground') {
    return (await this.catalogIndex()).entry(id, kind);
  }

  async competitions() {
    return (await this.catalogIndex()).catalog.competitions;
  }

  async suggestHomeGround(teamId: string, date: string): Promise<string | null> {
    const { status, body } = await api(
      `/api/teams/${encodeURIComponent(teamId)}/home-ground?date=${encodeURIComponent(date)}`,
    );
    return status === 200 ? ((body.groundId as string | null) ?? null) : null;
  }

  async createTeam(input: NewTeam) {
    const { status, body } = await api('/api/teams', { method: 'POST', json: input });
    if (status !== 201) throw new StoreError('Check the team’s details.', 'invalid', invalid(body));
    return (await this.catalogIndex()).addTeam(body.team as CatalogJsonTeam);
  }

  async createGround(input: NewGround) {
    const { status, body } = await api('/api/grounds', { method: 'POST', json: input });
    if (status !== 201) throw new StoreError('Check the ground’s details.', 'invalid', invalid(body));
    return (await this.catalogIndex()).addGround(body.ground as CatalogJsonGround);
  }

  async linkProviderTeam(footballDataTeamId: number, teamId: string): Promise<void> {
    const { status, body } = await api('/api/teams/link', { method: 'POST', json: { footballDataTeamId, teamId } });
    if (status === 200) return;
    if (status === 409) throw new StoreError(String(body.message ?? 'Already linked.'), 'conflict');
    throw new StoreError('That team couldn’t be linked.', status === 404 ? 'not_found' : 'invalid', invalid(body));
  }

  async remove(id: string): Promise<void> {
    if (!this.actions.deleteAttendance) throw new Error('ServerStore was created without deleteAttendance.');
    const result = await this.actions.deleteAttendance(id);
    if ('error' in result) throw new StoreError(result.error, 'failed');
  }
}
