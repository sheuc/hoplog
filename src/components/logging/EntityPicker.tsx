'use client';

// Search the catalog for a team or ground, pick one, or add a new one.
// Used as TeamPicker and GroundPicker by ManualEntryForm.

import { useId, useRef, useState } from 'react';
import type { CatalogHit, CatalogKind } from '@/lib/catalog-search';
import type { Issue } from '@/lib/types';
import { StoreError, type AttendanceStore } from '@/stores/attendance-store';

type Props = {
  label: string;
  kind: CatalogKind;
  store: AttendanceStore;
  value: CatalogHit | null;
  onChange: (hit: CatalogHit | null) => void;
  /** Shown under the chosen value, e.g. "Suggested: home ground on this date". */
  note?: string;
  error?: string;
};

export function EntityPicker({ label, kind, store, value, onChange, note, error }: Props) {
  const inputId = useId();
  const [query, setQuery] = useState('');
  const [hits, setHits] = useState<CatalogHit[]>([]);
  const [creating, setCreating] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);
  const latest = useRef('');

  function search(next: string) {
    setQuery(next);
    latest.current = next;
    store.searchCatalog(next, kind).then(
      (found) => {
        if (latest.current === next) setHits(found);
      },
      (e: unknown) => setSearchError(e instanceof StoreError ? e.message : 'Search failed.'),
    );
  }

  function choose(hit: CatalogHit) {
    onChange(hit);
    setQuery('');
    setHits([]);
    setCreating(false);
  }

  if (value) {
    return (
      <div className="flex flex-col gap-1">
        <span className="text-sm font-medium text-stone-700">{label}</span>
        <div className="flex items-center justify-between gap-2 rounded-md border border-stone-300 bg-white px-3 py-2">
          <span>
            <span className="font-medium">{value.name}</span>{' '}
            <span className="text-sm text-stone-500">{value.detail}</span>
          </span>
          <button
            type="button"
            className="text-sm text-green-800 underline"
            onClick={() => onChange(null)}
            aria-label={`Change ${label.toLowerCase()}`}
          >
            Change
          </button>
        </div>
        {note && <span className="text-xs text-stone-500">{note}</span>}
        {error && <span className="text-sm text-red-700">{error}</span>}
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-1">
      <label htmlFor={inputId} className="text-sm font-medium text-stone-700">
        {label}
      </label>
      <input
        id={inputId}
        type="search"
        autoComplete="off"
        value={query}
        onChange={(e) => search(e.target.value)}
        placeholder={kind === 'team' ? 'Search teams' : 'Search grounds'}
        className="rounded-md border border-stone-300 bg-white px-3 py-2"
      />
      {error && <span className="text-sm text-red-700">{error}</span>}
      {searchError && <span className="text-sm text-red-700">{searchError}</span>}
      {query.trim() && !creating && (
        <ul aria-label={`${label} results`} className="flex flex-col divide-y divide-stone-200 rounded-md border border-stone-200 bg-white">
          {hits.map((hit) => (
            <li key={hit.id}>
              <button type="button" className="w-full px-3 py-2 text-left hover:bg-stone-100" onClick={() => choose(hit)}>
                <span className="font-medium">{hit.name}</span> <span className="text-sm text-stone-500">{hit.detail}</span>
              </button>
            </li>
          ))}
          <li>
            <button type="button" className="w-full px-3 py-2 text-left text-green-800" onClick={() => setCreating(true)}>
              Add “{query.trim()}” as a new {kind}
            </button>
          </li>
        </ul>
      )}
      {creating &&
        (kind === 'team' ? (
          <NewTeamFields store={store} initialName={query.trim()} onCreated={choose} onCancel={() => setCreating(false)} />
        ) : (
          <NewGroundFields store={store} initialName={query.trim()} onCreated={choose} onCancel={() => setCreating(false)} />
        ))}
    </div>
  );
}

type NewProps = {
  store: AttendanceStore;
  initialName: string;
  onCreated: (hit: CatalogHit) => void;
  onCancel: () => void;
};

const field = 'rounded-md border border-stone-300 bg-white px-3 py-2';

function issueText(issues: Issue[]): string {
  return issues.map((i) => `${i.path.join('.') || 'input'}: ${i.message}`).join('; ');
}

// These are plain fields, not <form>s: they sit inside the match form.

function NewTeamFields({ store, initialName, onCreated, onCancel }: NewProps) {
  const [name, setName] = useState(initialName);
  const [countryCode, setCountryCode] = useState('');
  const [kind, setKind] = useState<'club' | 'national'>('club');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function create() {
    setBusy(true);
    setError(null);
    try {
      onCreated(await store.createTeam({ name, countryCode, kind }));
    } catch (e) {
      setError(e instanceof StoreError ? `${e.message} ${issueText(e.issues)}`.trim() : 'The team couldn’t be added.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <fieldset className="flex flex-col gap-2 rounded-md border border-stone-300 p-3">
      <legend className="px-1 text-sm font-medium">New team</legend>
      <input aria-label="Team name" className={field} value={name} onChange={(e) => setName(e.target.value)} />
      <input
        aria-label="Country code"
        placeholder="Country code, e.g. GB-ENG"
        className={field}
        value={countryCode}
        onChange={(e) => setCountryCode(e.target.value)}
      />
      <select aria-label="Kind of team" className={field} value={kind} onChange={(e) => setKind(e.target.value as 'club' | 'national')}>
        <option value="club">Club</option>
        <option value="national">National team</option>
      </select>
      {error && <p className="text-sm text-red-700">{error}</p>}
      <div className="flex gap-2">
        <button type="button" disabled={busy} onClick={create} className="rounded-md bg-green-800 px-3 py-2 text-white">
          Add team
        </button>
        <button type="button" onClick={onCancel} className="px-3 py-2">
          Cancel
        </button>
      </div>
    </fieldset>
  );
}

function NewGroundFields({ store, initialName, onCreated, onCancel }: NewProps) {
  const [name, setName] = useState(initialName);
  const [city, setCity] = useState('');
  const [countryCode, setCountryCode] = useState('');
  const [latitude, setLatitude] = useState('');
  const [longitude, setLongitude] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function create() {
    setBusy(true);
    setError(null);
    try {
      onCreated(
        await store.createGround({
          name,
          city: city.trim() || null,
          countryCode,
          latitude: Number(latitude),
          longitude: Number(longitude),
        }),
      );
    } catch (e) {
      setError(e instanceof StoreError ? `${e.message} ${issueText(e.issues)}`.trim() : 'The ground couldn’t be added.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <fieldset className="flex flex-col gap-2 rounded-md border border-stone-300 p-3">
      <legend className="px-1 text-sm font-medium">New ground</legend>
      <input aria-label="Ground name" className={field} value={name} onChange={(e) => setName(e.target.value)} />
      <input aria-label="City" placeholder="City" className={field} value={city} onChange={(e) => setCity(e.target.value)} />
      <input
        aria-label="Country code"
        placeholder="Country code, e.g. GB-ENG"
        className={field}
        value={countryCode}
        onChange={(e) => setCountryCode(e.target.value)}
      />
      <div className="flex gap-2">
        <input
          aria-label="Latitude"
          placeholder="Latitude"
          inputMode="decimal"
          className={`${field} w-1/2`}
          value={latitude}
          onChange={(e) => setLatitude(e.target.value)}
        />
        <input
          aria-label="Longitude"
          placeholder="Longitude"
          inputMode="decimal"
          className={`${field} w-1/2`}
          value={longitude}
          onChange={(e) => setLongitude(e.target.value)}
        />
      </div>
      {error && <p className="text-sm text-red-700">{error}</p>}
      <div className="flex gap-2">
        <button type="button" disabled={busy} onClick={create} className="rounded-md bg-green-800 px-3 py-2 text-white">
          Add ground
        </button>
        <button type="button" onClick={onCancel} className="px-3 py-2">
          Cancel
        </button>
      </div>
    </fieldset>
  );
}
