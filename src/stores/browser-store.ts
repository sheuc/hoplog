// Demo mode's store: everything lives in this browser's IndexedDB, and no
// request ever reaches /api/*. Lookups read the prebuilt demo candidates;
// search reads /catalog.json. The rules (validation, duplicates) are the
// same shared ones the server uses.

import { openDB, type DBSchema, type IDBPDatabase } from 'idb';
import type { CatalogJson, CatalogJsonGround, CatalogJsonTeam } from '@/lib/catalog-json';
import type { CatalogKind } from '@/lib/catalog-search';
import { checklistDefsFromCatalog, type ChecklistDef } from '@/lib/checklists';
import { nearDuplicates, sameFixture } from '@/lib/duplicates';
import type { ProfileRow } from '@/lib/profile';
import { todayUtc } from '@/lib/timezone';
import {
  LOOKUP_FAILURE_MESSAGES,
  attendanceInputSchema,
  attendancePatchSchema,
  newGroundSchema,
  newTeamSchema,
  toIssues,
  type Attendance,
  type AttendanceInput,
  type AttendancePatch,
  type Candidate,
  type Issue,
  type LookupResult,
  type NewGround,
  type NewTeam,
  type ValidAttendanceInput,
} from '@/lib/types';
import type { AttendanceStore, CreateOutcome, ListFilter, RefreshOutcome, UpdateOutcome } from './attendance-store';
import { StoreError } from './attendance-store';
import { CatalogIndex } from './catalog-index';

export type DemoCandidates = { version: 1; dates: string[]; candidates: Record<string, Candidate[]> };

type Link = { footballDataTeamId: number; teamId: string };

interface DemoDb extends DBSchema {
  attendances: { key: string; value: Attendance };
  teams: { key: string; value: CatalogJsonTeam };
  grounds: { key: string; value: CatalogJsonGround };
  links: { key: number; value: Link };
}

const STORES = ['attendances', 'teams', 'grounds', 'links'] as const;

export class BrowserStore implements AttendanceStore {
  private db: Promise<IDBPDatabase<DemoDb>> | undefined;
  private index: Promise<CatalogIndex> | undefined;

  constructor(
    private readonly demo: DemoCandidates,
    private readonly dbName = 'hoplog-demo',
  ) {}

  private open() {
    this.db ??= openDB<DemoDb>(this.dbName, 1, {
      upgrade(db) {
        db.createObjectStore('attendances', { keyPath: 'id' });
        db.createObjectStore('teams', { keyPath: 'id' });
        db.createObjectStore('grounds', { keyPath: 'id' });
        db.createObjectStore('links', { keyPath: 'footballDataTeamId' });
      },
    });
    return this.db;
  }

  private catalogIndex(): Promise<CatalogIndex> {
    this.index ??= (async () => {
      const response = await fetch('/catalog.json');
      if (!response.ok) throw new StoreError('The team and ground list didn’t load.', 'failed');
      const catalog = (await response.json()) as CatalogJson;
      const db = await this.open();
      const [teams, grounds, links] = await Promise.all([db.getAll('teams'), db.getAll('grounds'), db.getAll('links')]);
      // Links made in the demo apply to catalog teams too.
      const linked = new Map(links.map((l) => [l.teamId, l.footballDataTeamId]));
      const withLinks = (t: CatalogJsonTeam) => (linked.has(t.id) ? { ...t, footballDataTeamId: linked.get(t.id)! } : t);
      return new CatalogIndex({ ...catalog, teams: catalog.teams.map(withLinks) }, { teams: teams.map(withLinks), grounds });
    })();
    this.index.catch(() => (this.index = undefined));
    return this.index;
  }

  /** Clears everything the demo stored. */
  async reset(): Promise<void> {
    const db = await this.open();
    const tx = db.transaction(STORES, 'readwrite');
    await Promise.all([...STORES.map((s) => tx.objectStore(s).clear()), tx.done]);
    this.index = undefined;
  }

  async lookup(date: string): Promise<LookupResult> {
    const candidates = this.demo.candidates[date] ?? [];
    const db = await this.open();
    const links = new Map((await db.getAll('links')).map((l) => [l.footballDataTeamId, l.teamId]));
    const index = await this.catalogIndex();
    return {
      candidates: candidates.map((c) => {
        const home = c.home.teamId ? c.home : { ...c.home, teamId: links.get(c.home.footballDataTeamId) ?? null };
        const away = c.away.teamId ? c.away : { ...c.away, teamId: links.get(c.away.footballDataTeamId) ?? null };
        let suggestedGround = c.suggestedGround;
        if (!suggestedGround && home.teamId) {
          const groundId = index.team(home.teamId)?.homeGroundId;
          const ground = groundId ? index.entry(groundId, 'ground') : null;
          if (ground) suggestedGround = { groundId: ground.id, groundName: ground.name, groundSource: 'home_ground_history' };
        }
        return { ...c, home, away, suggestedGround };
      }),
    };
  }

  async refreshPending(): Promise<RefreshOutcome> {
    const pending = (await this.list()).filter((a) => a.status === 'pending' && a.source === 'lookup');
    return { updated: 0, stillPending: pending.length };
  }

  async refreshFromSource(): Promise<{ failure: { type: 'not_available'; message: string } }> {
    return { failure: { type: 'not_available', message: LOOKUP_FAILURE_MESSAGES.not_available } };
  }

  async list(filter: ListFilter = {}): Promise<Attendance[]> {
    const all = await (await this.open()).getAll('attendances');
    return all
      .filter((a) => filter.year === undefined || a.localDate.startsWith(`${filter.year}-`))
      .filter((a) => !filter.competitionId || a.competitionId === filter.competitionId)
      .sort((a, b) => b.localDate.localeCompare(a.localDate) || b.createdAt.localeCompare(a.createdAt));
  }

  /** The names to copy, or the problems: the same checks the server makes. */
  private async resolve(input: ValidAttendanceInput): Promise<{ names: Pick<Attendance, 'homeTeamName' | 'awayTeamName' | 'groundName'> } | { invalid: Issue[] }> {
    const index = await this.catalogIndex();
    const home = index.entry(input.homeTeamId, 'team');
    const away = index.entry(input.awayTeamId, 'team');
    const ground = index.entry(input.groundId, 'ground');
    const issues: Issue[] = [];
    if (!home) issues.push({ path: ['homeTeamId'], message: 'Unknown team' });
    if (!away) issues.push({ path: ['awayTeamId'], message: 'Unknown team' });
    if (!ground) issues.push({ path: ['groundId'], message: 'Unknown ground' });
    if (input.competitionId && !index.catalog.competitions.some((c) => c.id === input.competitionId)) {
      issues.push({ path: ['competitionId'], message: 'Unknown competition' });
    }
    if (!home || !away || !ground || issues.length > 0) return { invalid: issues };
    return { names: { homeTeamName: home.name, awayTeamName: away.name, groundName: ground.name } };
  }

  async create(raw: AttendanceInput): Promise<CreateOutcome> {
    const parsed = attendanceInputSchema(todayUtc()).safeParse(raw);
    if (!parsed.success) return { invalid: toIssues(parsed.error) };
    const input = parsed.data;
    const resolved = await this.resolve(input);
    if ('invalid' in resolved) return resolved;
    const existing = await this.list();
    const same = sameFixture(existing, input);
    if (same) return { alreadyLogged: same };
    if (!input.confirmNearDuplicate) {
      const near = nearDuplicates(existing, input);
      if (near.length > 0) return { nearDuplicate: near };
    }
    const now = new Date().toISOString();
    const attendance: Attendance = {
      id: crypto.randomUUID(),
      ...toStored(input),
      ...resolved.names,
      hidden: false,
      createdAt: now,
      updatedAt: now,
    };
    await (await this.open()).put('attendances', attendance);
    return { ok: attendance };
  }

  async update(id: string, patch: AttendancePatch): Promise<UpdateOutcome> {
    const db = await this.open();
    const current = await db.get('attendances', id);
    if (!current) return { notFound: true };
    const parsedPatch = attendancePatchSchema.safeParse(patch);
    if (!parsedPatch.success) return { invalid: toIssues(parsedPatch.error) };
    const parsed = attendanceInputSchema(todayUtc()).safeParse({ ...current, ...parsedPatch.data });
    if (!parsed.success) return { invalid: toIssues(parsed.error) };
    const input = parsed.data;
    const resolved = await this.resolve(input);
    if ('invalid' in resolved) return resolved;
    const same = sameFixture(await this.list(), input, id);
    if (same) return { alreadyLogged: same };
    const updated: Attendance = {
      ...current,
      ...toStored(input),
      homeTeamName: input.homeTeamId === current.homeTeamId ? current.homeTeamName : resolved.names.homeTeamName,
      awayTeamName: input.awayTeamId === current.awayTeamId ? current.awayTeamName : resolved.names.awayTeamName,
      groundName:
        input.groundId === current.groundId && input.localDate === current.localDate
          ? current.groundName
          : resolved.names.groundName,
      updatedAt: new Date().toISOString(),
    };
    await db.put('attendances', updated);
    return { ok: updated };
  }

  async updateNames(id: string): Promise<Attendance> {
    const db = await this.open();
    const current = await db.get('attendances', id);
    if (!current) throw new StoreError('That match doesn’t exist.', 'not_found');
    const index = await this.catalogIndex();
    const updated: Attendance = {
      ...current,
      homeTeamName: index.entry(current.homeTeamId, 'team')?.name ?? current.homeTeamName,
      awayTeamName: index.entry(current.awayTeamId, 'team')?.name ?? current.awayTeamName,
      groundName: index.entry(current.groundId, 'ground')?.name ?? current.groundName,
      updatedAt: new Date().toISOString(),
    };
    await db.put('attendances', updated);
    return updated;
  }

  async searchCatalog(query: string, kind: CatalogKind) {
    return (await this.catalogIndex()).search(query, kind);
  }

  async groundLocation(groundId: string) {
    const ground = (await this.catalogIndex()).ground(groundId);
    return ground ? { latitude: ground.latitude, longitude: ground.longitude } : null;
  }

  async catalogEntry(id: string, kind: CatalogKind) {
    return (await this.catalogIndex()).entry(id, kind);
  }

  async competitions() {
    return (await this.catalogIndex()).catalog.competitions;
  }

  /** The catalog's current home ground: demo mode has no dated history. */
  async suggestHomeGround(teamId: string): Promise<string | null> {
    return (await this.catalogIndex()).team(teamId)?.homeGroundId ?? null;
  }

  async createTeam(raw: NewTeam) {
    const parsed = newTeamSchema.safeParse(raw);
    if (!parsed.success) throw new StoreError('Check the team’s details.', 'invalid', toIssues(parsed.error));
    const team: CatalogJsonTeam = {
      id: crypto.randomUUID(),
      name: parsed.data.name,
      shortName: null,
      countryCode: parsed.data.countryCode,
      search: [],
      homeGroundId: null,
      footballDataTeamId: null,
    };
    await (await this.open()).put('teams', team);
    return (await this.catalogIndex()).addTeam(team);
  }

  async createGround(raw: NewGround) {
    const parsed = newGroundSchema.safeParse(raw);
    if (!parsed.success) throw new StoreError('Check the ground’s details.', 'invalid', toIssues(parsed.error));
    const { default: tzLookup } = await import('@photostructure/tz-lookup');
    const g = parsed.data;
    const ground: CatalogJsonGround = {
      id: crypto.randomUUID(),
      name: g.name,
      city: g.city ?? null,
      countryCode: g.countryCode,
      latitude: g.latitude,
      longitude: g.longitude,
      timeZone: tzLookup(g.latitude, g.longitude),
      search: [],
    };
    await (await this.open()).put('grounds', ground);
    return (await this.catalogIndex()).addGround(ground);
  }

  async linkProviderTeam(footballDataTeamId: number, teamId: string): Promise<void> {
    const index = await this.catalogIndex();
    const team = index.team(teamId);
    if (!team) throw new StoreError('That team doesn’t exist.', 'not_found');
    if (team.footballDataTeamId !== null && team.footballDataTeamId !== footballDataTeamId) {
      throw new StoreError(`${team.name} is already linked to provider team ${team.footballDataTeamId}`, 'conflict');
    }
    const owner = index.catalog.teams.find((t) => t.footballDataTeamId === footballDataTeamId && t.id !== teamId);
    if (owner) throw new StoreError(`Provider team ${footballDataTeamId} is already linked to ${owner.name}`, 'conflict');
    await (await this.open()).put('links', { footballDataTeamId, teamId });
    this.index = undefined; // rebuild with the link applied
  }

  async remove(id: string): Promise<void> {
    await (await this.open()).delete('attendances', id);
  }

  /** League ground checklists from catalog.json (demo mode has no database). */
  async checklistDefs(): Promise<ChecklistDef[]> {
    return checklistDefsFromCatalog((await this.catalogIndex()).catalog);
  }

  /** The demo's matches with ground and competition details, for the profile view. */
  async profileRows(): Promise<ProfileRow[]> {
    const index = await this.catalogIndex();
    const competitions = new Map(index.catalog.competitions.map((c) => [c.id, c.name]));
    const rows: ProfileRow[] = [];
    for (const a of await this.list()) {
      const ground = index.ground(a.groundId);
      if (!ground) continue;
      rows.push({
        ...a,
        competitionName: a.competitionId ? (competitions.get(a.competitionId) ?? null) : null,
        ground: { city: ground.city, countryCode: ground.countryCode, latitude: ground.latitude, longitude: ground.longitude },
      });
    }
    return rows;
  }
}

function toStored(input: ValidAttendanceInput) {
  return {
    localDate: input.localDate,
    datePrecision: input.datePrecision,
    kickoffUtc: input.kickoffUtc ?? null,
    homeTeamId: input.homeTeamId,
    awayTeamId: input.awayTeamId,
    groundId: input.groundId,
    groundSource: input.groundSource,
    competitionId: input.competitionId ?? null,
    stageLabel: input.stageLabel ?? null,
    status: input.status,
    score: input.score ?? null,
    source: input.source,
    sourceMatchId: input.sourceMatchId ?? null,
    notes: input.notes?.trim() || null,
    rating: input.rating ?? null,
    checkedIn: input.checkedIn ?? false,
  };
}
