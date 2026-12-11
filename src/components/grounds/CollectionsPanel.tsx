'use client';

// The user's own ground lists: make one, add and remove grounds, set a
// deadline, delete it. Progress comes from the log, so nothing here is
// ticked by hand.

import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { EntityPicker } from '@/components/logging/EntityPicker';
import { COLLECTION_NAME_MAX, type CollectionProgress, type DeadlineStatus } from '@/lib/collections';
import { formatMatchDate } from '@/lib/format';
import { ServerStore } from '@/stores/server-store';
import { useHydrated } from '../useHydrated';

type ActionResult = { ok: true } | { error: string };

type Props = {
  lists: CollectionProgress[];
  actions: {
    createCollection: (name: string, deadline: string | null) => Promise<ActionResult>;
    updateCollection: (id: string, name: string, deadline: string | null) => Promise<ActionResult>;
    deleteCollection: (id: string) => Promise<ActionResult>;
    addToCollection: (id: string, groundId: string) => Promise<ActionResult>;
    removeFromCollection: (id: string, groundId: string) => Promise<ActionResult>;
  };
};

const field = 'rounded-md border border-stone-300 bg-white px-3 py-2';
const button = 'rounded-md bg-brand-700 px-3 py-2 text-sm text-white disabled:opacity-60';

function statusText(status: DeadlineStatus): string | null {
  switch (status.kind) {
    case 'none':
      return null;
    case 'open':
      return status.daysLeft === 0 ? 'Due today' : `${status.daysLeft} ${status.daysLeft === 1 ? 'day' : 'days'} left`;
    case 'met':
      return 'Done by the deadline';
    case 'late':
      return 'Done after the deadline';
    case 'missed':
      return 'Deadline passed';
  }
}

export function CollectionsPanel({ lists, actions }: Props) {
  const router = useRouter();
  const [store] = useState(() => new ServerStore());
  const [message, setMessage] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const hydrated = useHydrated();
  const [name, setName] = useState('');
  const [deadline, setDeadline] = useState('');
  // Bumped after each add so the pickers start empty again.
  const [pickerKey, setPickerKey] = useState(0);

  async function run(action: () => Promise<ActionResult>, done: string): Promise<boolean> {
    setBusy(true);
    setMessage(null);
    const result = await action().catch(() => ({ error: 'That didn’t work. Try again.' }));
    setBusy(false);
    setMessage('error' in result ? result.error : done);
    if ('ok' in result) router.refresh();
    return 'ok' in result;
  }

  return (
    <div className="flex flex-col gap-4">
      {/* Polite, but not role="status": the wishlist owns this page's status line. */}
      <p aria-live="polite" className="min-h-5 text-sm text-brand-800">
        {message}
      </p>

      <form
        aria-label="New list"
        className="flex flex-wrap items-end gap-2"
        onSubmit={async (e) => {
          e.preventDefault();
          if (await run(() => actions.createCollection(name, deadline || null), `Made “${name.trim()}”.`)) {
            setName('');
            setDeadline('');
          }
        }}
      >
        <label className="flex flex-1 flex-col gap-1">
          <span className="text-sm font-medium text-stone-700">List name</span>
          <input className={field} value={name} onChange={(e) => setName(e.target.value)} maxLength={COLLECTION_NAME_MAX} placeholder="London grounds" required />
        </label>
        <label className="flex flex-col gap-1">
          <span className="text-sm font-medium text-stone-700">Deadline (optional)</span>
          <input type="date" className={field} value={deadline} onChange={(e) => setDeadline(e.target.value)} />
        </label>
        <button type="submit" className={button} disabled={busy || !hydrated}>
          Make list
        </button>
      </form>

      {lists.length === 0 ? (
        <p className="text-sm text-stone-500">No lists yet. Make one, then add grounds to it.</p>
      ) : (
        <ul className="flex flex-col gap-3">
          {lists.map((list) => (
            <CollectionCard
              key={list.id}
              list={list}
              busy={busy}
              pickerKey={pickerKey}
              store={store}
              onAdd={async (groundId, groundName) => {
                setPickerKey((k) => k + 1);
                await run(() => actions.addToCollection(list.id, groundId), `Added ${groundName} to “${list.name}”.`);
              }}
              onRemove={(groundId, groundName) => run(() => actions.removeFromCollection(list.id, groundId), `Removed ${groundName}.`)}
              onSave={(newName, newDeadline) => run(() => actions.updateCollection(list.id, newName, newDeadline), 'List saved.')}
              onDelete={() => {
                if (window.confirm(`Delete the list “${list.name}”? Your matches stay as they are.`)) {
                  void run(() => actions.deleteCollection(list.id), `Deleted “${list.name}”.`);
                }
              }}
            />
          ))}
        </ul>
      )}
    </div>
  );
}

type CardProps = {
  list: CollectionProgress;
  busy: boolean;
  pickerKey: number;
  store: ServerStore;
  onAdd: (groundId: string, name: string) => Promise<void>;
  onRemove: (groundId: string, name: string) => Promise<boolean>;
  onSave: (name: string, deadline: string | null) => Promise<boolean>;
  onDelete: () => void;
};

function CollectionCard({ list, busy, pickerKey, store, onAdd, onRemove, onSave, onDelete }: CardProps) {
  const [editing, setEditing] = useState(false);
  const [name, setName] = useState(list.name);
  const [deadline, setDeadline] = useState(list.deadline ?? '');
  const share = list.total === 0 ? 0 : list.visited / list.total;
  const status = statusText(list.status);
  const late = list.status.kind === 'missed' || list.status.kind === 'late';

  return (
    <li aria-label={list.name} className="flex flex-col gap-3 rounded-xl border border-stone-200 bg-white p-4 shadow-sm">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h3 className="font-semibold">{list.name}</h3>
        <span className="text-sm tabular-nums text-stone-600">
          {list.visited} of {list.total}
        </span>
      </div>
      <div className="h-2 overflow-hidden rounded-full bg-stone-100" aria-hidden>
        <div className={`h-full rounded-full ${list.completedOn ? 'bg-emerald-500' : 'bg-brand-500'}`} style={{ width: `${Math.round(share * 100)}%` }} />
      </div>
      <p className="text-xs text-stone-500">
        {list.completedOn ? `Done ${formatMatchDate(list.completedOn.on, list.completedOn.precision)}` : list.total === 0 ? 'No grounds yet.' : null}
        {list.deadline && (
          <>
            {list.completedOn || list.total === 0 ? ' · ' : ''}
            Deadline {formatMatchDate(list.deadline, 'day')}
            {status && <span className={late ? ' text-red-700' : ''}> · {status}</span>}
          </>
        )}
      </p>

      <details className="group">
        <summary className="cursor-pointer text-sm font-medium text-brand-700">Grounds and settings</summary>
        <div className="mt-3 flex flex-col gap-3">
          {list.grounds.length > 0 && (
            <ul aria-label={`Grounds in ${list.name}`} className="flex flex-col divide-y divide-stone-100 rounded-md border border-stone-100">
              {list.grounds.map((g) => (
                <li key={g.groundId} className="flex items-center justify-between gap-2 px-3 py-1.5 text-sm">
                  <span>
                    <span aria-hidden className={g.visited ? 'text-emerald-600' : 'text-stone-300'}>
                      {g.visited ? '✓' : '○'}
                    </span>{' '}
                    <span className={g.visited ? 'text-stone-500' : 'font-medium'}>{g.name}</span>
                    <span className="sr-only">{g.visited ? ', visited' : ', not visited yet'}</span>{' '}
                    <span className="text-xs text-stone-500">{g.city ? `${g.city}, ${g.countryCode}` : g.countryCode}</span>
                  </span>
                  <button
                    type="button"
                    className="text-xs text-stone-500 underline"
                    disabled={busy}
                    onClick={() => void onRemove(g.groundId, g.name)}
                    aria-label={`Remove ${g.name} from ${list.name}`}
                  >
                    Remove
                  </button>
                </li>
              ))}
            </ul>
          )}
          <EntityPicker
            key={pickerKey}
            label={`Add a ground to ${list.name}`}
            kind="ground"
            store={store}
            value={null}
            onChange={(hit) => {
              if (hit) void onAdd(hit.id, hit.name);
            }}
          />

          {editing ? (
            <form
              aria-label={`Edit ${list.name}`}
              className="flex flex-wrap items-end gap-2"
              onSubmit={async (e) => {
                e.preventDefault();
                if (await onSave(name, deadline || null)) setEditing(false);
              }}
            >
              <label className="flex flex-1 flex-col gap-1">
                <span className="text-sm font-medium text-stone-700">Name</span>
                <input className={field} value={name} onChange={(e) => setName(e.target.value)} maxLength={COLLECTION_NAME_MAX} required />
              </label>
              <label className="flex flex-col gap-1">
                <span className="text-sm font-medium text-stone-700">Deadline</span>
                <input type="date" className={field} value={deadline} onChange={(e) => setDeadline(e.target.value)} />
              </label>
              <button type="submit" className={button} disabled={busy}>
                Save
              </button>
              <button type="button" className="text-sm text-stone-600 underline" onClick={() => setEditing(false)}>
                Cancel
              </button>
            </form>
          ) : (
            <div className="flex gap-4">
              <button type="button" className="text-sm text-brand-700 underline" onClick={() => setEditing(true)}>
                Rename or set deadline
              </button>
              <button type="button" className="text-sm text-red-700 underline" disabled={busy} onClick={onDelete}>
                Delete list
              </button>
            </div>
          )}
        </div>
      </details>
    </li>
  );
}
