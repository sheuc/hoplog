'use client';

// The edit page's controls: change the details, hide or show on the public
// profile, copy the current catalog names, or delete.

import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { ManualEntryForm, type ManualEntry } from '@/components/logging/ManualEntryForm';
import type { Attendance, Issue } from '@/lib/types';
import { StoreError } from '@/stores/attendance-store';
import { ServerStore } from '@/stores/server-store';

type ActionResult = { ok: true } | { error: string };

type Props = {
  attendance: Attendance;
  actions: {
    setHidden: (id: string, hidden: boolean) => Promise<ActionResult>;
    deleteAttendance: (id: string) => Promise<ActionResult>;
  };
};

const button = 'rounded-md border border-stone-300 bg-white px-3 py-2 text-sm';

export function EditMatch({ attendance: a, actions }: Props) {
  const router = useRouter();
  const [store] = useState(() => new ServerStore({ deleteAttendance: actions.deleteAttendance }));
  const [busy, setBusy] = useState(false);
  const [issues, setIssues] = useState<Issue[]>([]);
  const [message, setMessage] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);

  async function run(task: () => Promise<string | null>) {
    setBusy(true);
    setMessage(null);
    try {
      setMessage(await task());
    } catch (error) {
      setMessage(error instanceof StoreError ? error.message : 'That didn’t work. Try again.');
    } finally {
      setBusy(false);
    }
  }

  const save = (entry: ManualEntry) =>
    run(async () => {
      setIssues([]);
      const result = await store.update(a.id, entry);
      if ('ok' in result) {
        router.refresh();
        return 'Saved.';
      }
      if ('alreadyLogged' in result) return 'You’ve already logged that match on that date.';
      if ('notFound' in result) return 'This match was deleted.';
      setIssues(result.invalid);
      return null;
    });

  const toggleHidden = () =>
    run(async () => {
      const result = await actions.setHidden(a.id, !a.hidden);
      if ('error' in result) return result.error;
      router.refresh();
      return a.hidden ? 'Shown on your public profile.' : 'Hidden from your public profile.';
    });

  const updateNames = () =>
    run(async () => {
      await store.updateNames(a.id);
      router.refresh();
      return 'Names updated from the catalog.';
    });

  const refreshFromSource = () =>
    run(async () => {
      const result = await store.refreshFromSource(a.id);
      if ('failure' in result) return result.failure.message;
      router.refresh();
      return 'Status and score updated from football-data.org.';
    });

  const remove = () =>
    run(async () => {
      await store.remove(a.id);
      router.push('/matches');
      return null;
    });

  return (
    <div className="flex flex-col gap-6">
      <div role="status" aria-live="polite" className="min-h-6 text-sm text-brand-800">
        {message}
      </div>
      <div className="flex flex-wrap gap-2">
        <button type="button" className={button} disabled={busy} onClick={toggleHidden}>
          {a.hidden ? 'Show on public profile' : 'Hide from public profile'}
        </button>
        {a.source === 'lookup' && (
          <button type="button" className={button} disabled={busy} onClick={refreshFromSource}>
            Refresh from source
          </button>
        )}
        <button type="button" className={button} disabled={busy} onClick={updateNames}>
          Update names from catalog
        </button>
        {confirmDelete ? (
          <span className="flex items-center gap-2 text-sm">
            Delete this match?
            <button type="button" className={`${button} border-red-700 text-red-700`} disabled={busy} onClick={remove}>
              Yes, delete
            </button>
            <button type="button" className={button} onClick={() => setConfirmDelete(false)}>
              Keep it
            </button>
          </span>
        ) : (
          <button type="button" className={`${button} text-red-700`} onClick={() => setConfirmDelete(true)}>
            Delete
          </button>
        )}
      </div>
      <section className="flex flex-col gap-2">
        <h2 className="text-lg font-semibold">Edit details</h2>
        <ManualEntryForm
          store={store}
          initial={{
            localDate: a.localDate,
            datePrecision: a.datePrecision,
            home: { kind: 'team', id: a.homeTeamId, name: a.homeTeamName, detail: '' },
            away: { kind: 'team', id: a.awayTeamId, name: a.awayTeamName, detail: '' },
            ground: { kind: 'ground', id: a.groundId, name: a.groundName, detail: '' },
            groundSource: a.groundSource,
            competitionId: a.competitionId,
            status: a.status,
            score: a.score,
            stageLabel: a.stageLabel,
            notes: a.notes,
            rating: a.rating,
          }}
          submitLabel="Save changes"
          busy={busy}
          issues={issues}
          onSubmit={save}
        />
      </section>
    </div>
  );
}
