'use client';

// The logging screen. In step 5 it has manual entry only; the date bar and
// the lookup list arrive with lookup in step 6.

import Link from 'next/link';
import { useState, type ReactNode } from 'react';
import { formatMatchDate, formatResult } from '@/lib/format';
import type { Attendance, Issue } from '@/lib/types';
import { StoreError, type AttendanceStore } from '@/stores/attendance-store';
import { ManualEntryForm, type ManualEntry } from './ManualEntryForm';

type Props = {
  store: AttendanceStore;
  /** Today's date as YYYY-MM-DD in the browser's time zone. */
  today: string;
};

export function LogScreen({ store, today }: Props) {
  const [formKey, setFormKey] = useState(0);
  const [busy, setBusy] = useState(false);
  const [issues, setIssues] = useState<Issue[]>([]);
  const [message, setMessage] = useState<ReactNode>(null);
  const [nearDuplicate, setNearDuplicate] = useState<{ entry: ManualEntry; existing: Attendance[] } | null>(null);

  async function save(entry: ManualEntry, confirmNearDuplicate = false) {
    setBusy(true);
    setMessage(null);
    setIssues([]);
    try {
      const result = await store.create({ ...entry, source: 'manual', confirmNearDuplicate });
      setNearDuplicate(null);
      if ('ok' in result) {
        const a = result.ok;
        setMessage(
          <>
            Saved {a.homeTeamName} v {a.awayTeamName}.{' '}
            <Link className="underline" href={`/matches/${a.id}`}>
              View it
            </Link>
          </>,
        );
        setFormKey((k) => k + 1);
      } else if ('alreadyLogged' in result) {
        setMessage(
          <>
            You’ve already logged this match.{' '}
            <Link className="underline" href={`/matches/${result.alreadyLogged}`}>
              Open it
            </Link>
          </>,
        );
      } else if ('nearDuplicate' in result) {
        setNearDuplicate({ entry, existing: result.nearDuplicate });
      } else if ('queued' in result) {
        setMessage('No connection: saved on this device, and it will be sent when you’re back online.');
        setFormKey((k) => k + 1);
      } else {
        setIssues(result.invalid);
      }
    } catch (error) {
      setMessage(
        error instanceof StoreError && error.code === 'signed_out' ? (
          <>
            You’re signed out.{' '}
            <Link className="underline" href="/signin">
              Sign in
            </Link>
          </>
        ) : error instanceof StoreError ? (
          error.message
        ) : (
          'Saving failed. Try again.'
        ),
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex flex-col gap-6">
      <div role="status" aria-live="polite" className="min-h-6 text-sm text-green-900">
        {message}
      </div>
      {nearDuplicate && (
        <div className="flex flex-col gap-2 rounded-md bg-amber-100 p-3 text-sm text-amber-900">
          <p>You logged these two teams a day either side of this date:</p>
          <ul className="list-disc pl-5">
            {nearDuplicate.existing.map((a) => (
              <li key={a.id}>
                {formatMatchDate(a.localDate, a.datePrecision)}: {a.homeTeamName} v {a.awayTeamName},{' '}
                {formatResult(a.status, a.score)}
              </li>
            ))}
          </ul>
          <div className="flex gap-2">
            <button
              type="button"
              className="rounded-md bg-amber-800 px-3 py-2 text-white"
              onClick={() => save(nearDuplicate.entry, true)}
            >
              Save anyway
            </button>
            <button type="button" className="px-3 py-2" onClick={() => setNearDuplicate(null)}>
              Don’t save
            </button>
          </div>
        </div>
      )}
      <ManualEntryForm
        key={formKey}
        store={store}
        initial={{ localDate: today }}
        submitLabel="Save match"
        busy={busy}
        issues={issues}
        onSubmit={(entry) => save(entry)}
      />
    </div>
  );
}
