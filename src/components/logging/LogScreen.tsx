'use client';

// The logging screen: pick a date (today by default), tap a looked-up match,
// check the ground, "Log". When lookup fails, or for any other match, the
// manual form opens with the date kept.

import Link from 'next/link';
import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
import { formatMatchDate, formatResult } from '@/lib/format';
import type { Attendance, AttendanceInput, Candidate, Issue, LookupResult } from '@/lib/types';
import { StoreError, type AttendanceStore } from '@/stores/attendance-store';
import { CandidateList } from './CandidateList';
import { ConfirmMatch } from './ConfirmMatch';
import { DateBar } from './DateBar';
import { ManualEntryForm } from './ManualEntryForm';

type Props = {
  store: AttendanceStore;
  /** The date the screen opens on: today in the browser, or demo mode's first sample date. */
  initialDate: string;
  /** Extra date buttons (demo mode). */
  presetDates?: readonly string[];
  /** Where a saved match opens; null shows no link (demo mode has no match pages). */
  matchHref?: (id: string) => string | null;
  /** Called after a match is saved (demo mode refreshes its stats). */
  onSaved?: () => void;
};

const defaultMatchHref = (id: string) => `/matches/${id}`;

type View = { kind: 'list' } | { kind: 'confirm'; candidate: Candidate } | { kind: 'manual' };

export function LogScreen({ store, initialDate, presetDates, matchHref = defaultMatchHref, onSaved }: Props) {
  const [date, setDate] = useState(initialDate);
  const [lookup, setLookup] = useState<LookupResult | null>(null);
  const [view, setView] = useState<View>({ kind: 'list' });
  const [formKey, setFormKey] = useState(0);
  const [busy, setBusy] = useState(false);
  const [issues, setIssues] = useState<Issue[]>([]);
  const [message, setMessage] = useState<ReactNode>(null);
  const [logged, setLogged] = useState<Set<number>>(() => new Set());
  const [nearDuplicate, setNearDuplicate] = useState<{ input: AttendanceInput; existing: Attendance[] } | null>(null);
  const [competitionNames, setCompetitionNames] = useState<ReadonlyMap<string, string>>(new Map());

  useEffect(() => {
    store.competitions().then(
      (list) => setCompetitionNames(new Map(list.map((c) => [c.id, c.name]))),
      () => undefined,
    );
    // Results for matches logged while they were still on: fetched on open.
    store.refreshPending().catch(() => undefined);
  }, [store]);

  const runLookup = useCallback(
    (forDate: string) => {
      let current = true;
      store.lookup(forDate).then(
        (result) => {
          if (!current) return;
          setLookup(result);
          if ('failure' in result) setView({ kind: 'manual' });
        },
        (error: unknown) => {
          if (!current) return;
          setLookup({ failure: { type: 'http_error', message: 'Lookup failed, enter by hand' } });
          setView({ kind: 'manual' });
          if (error instanceof StoreError && error.code === 'signed_out') setMessage(signedOutMessage);
        },
      );
      return () => {
        current = false;
      };
    },
    [store],
  );

  useEffect(() => runLookup(date), [date, runLookup]);

  function changeDate(next: string) {
    setLookup(null);
    setView({ kind: 'list' });
    setMessage(null);
    setFormKey((k) => k + 1);
    setDate(next);
  }

  async function save(input: AttendanceInput) {
    setBusy(true);
    setMessage(null);
    setIssues([]);
    try {
      const result = await store.create(input);
      setNearDuplicate(null);
      if ('ok' in result) {
        const a = result.ok;
        const href = matchHref(a.id);
        setMessage(
          <>
            Saved {a.homeTeamName} v {a.awayTeamName}.
            {href && (
              <>
                {' '}
                <Link className="underline" href={href}>
                  View it
                </Link>
              </>
            )}
          </>,
        );
        onSaved?.();
        if (input.sourceMatchId) setLogged((s) => new Set(s).add(input.sourceMatchId!));
        if (view.kind === 'confirm') setView({ kind: 'list' });
        setFormKey((k) => k + 1);
      } else if ('alreadyLogged' in result) {
        const href = matchHref(result.alreadyLogged);
        setMessage(
          <>
            You’ve already logged this match.
            {href && (
              <>
                {' '}
                <Link className="underline" href={href}>
                  Open it
                </Link>
              </>
            )}
          </>,
        );
      } else if ('nearDuplicate' in result) {
        setNearDuplicate({ input, existing: result.nearDuplicate });
      } else if ('queued' in result) {
        setMessage('No connection: saved on this device, and it will be sent when you’re back online.');
        setFormKey((k) => k + 1);
      } else {
        setIssues(result.invalid);
        if (view.kind === 'confirm') setMessage(result.invalid.map((i) => i.message).join('. '));
      }
    } catch (error) {
      setMessage(
        error instanceof StoreError && error.code === 'signed_out'
          ? signedOutMessage
          : error instanceof StoreError
            ? error.message
            : 'Saving failed. Try again.',
      );
    } finally {
      setBusy(false);
    }
  }

  const manualInitial = useMemo(() => ({ localDate: date }), [date]);

  return (
    <div className="flex flex-col gap-4">
      <DateBar date={date} onChange={changeDate} presets={presetDates} />
      <div role="status" aria-live="polite" className="min-h-6 text-sm text-brand-800">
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
              onClick={() => save({ ...nearDuplicate.input, confirmNearDuplicate: true })}
            >
              Save anyway
            </button>
            <button type="button" className="px-3 py-2" onClick={() => setNearDuplicate(null)}>
              Don’t save
            </button>
          </div>
        </div>
      )}

      {view.kind === 'confirm' && (
        <ConfirmMatch
          key={view.candidate.providerMatchId}
          store={store}
          candidate={view.candidate}
          busy={busy}
          onLog={save}
          onBack={() => setView({ kind: 'list' })}
        />
      )}

      {view.kind === 'list' &&
        (lookup === null ? (
          <p className="text-sm text-stone-500">Looking up matches…</p>
        ) : 'candidates' in lookup && lookup.candidates.length > 0 ? (
          <CandidateList
            candidates={lookup.candidates}
            competitionNames={competitionNames}
            logged={logged}
            onPick={(candidate) => setView({ kind: 'confirm', candidate })}
          />
        ) : (
          <p className="text-sm text-stone-600">No covered matches on this date.</p>
        ))}

      {view.kind === 'manual' && lookup && 'failure' in lookup && (
        <p role="alert" className="rounded-md bg-amber-100 p-3 text-sm text-amber-900">
          {lookup.failure.message}
        </p>
      )}

      {view.kind === 'manual' ? (
        <section className="flex flex-col gap-2">
          <div className="flex items-baseline justify-between">
            <h2 className="text-lg font-semibold">Enter a match by hand</h2>
            {lookup && 'candidates' in lookup && (
              <button type="button" className="text-sm text-brand-700 underline" onClick={() => setView({ kind: 'list' })}>
                Back to the list
              </button>
            )}
          </div>
          <ManualEntryForm
            key={formKey}
            store={store}
            initial={manualInitial}
            submitLabel="Save match"
            busy={busy}
            issues={issues}
            allowCheckIn
            onSubmit={(entry) => save({ ...entry, source: 'manual' })}
          />
        </section>
      ) : (
        <button type="button" className="self-start text-sm text-brand-700 underline" onClick={() => setView({ kind: 'manual' })}>
          Add a match by hand
        </button>
      )}
    </div>
  );
}

const signedOutMessage = (
  <>
    You’re signed out.{' '}
    <Link className="underline" href="/signin">
      Sign in
    </Link>
  </>
);
