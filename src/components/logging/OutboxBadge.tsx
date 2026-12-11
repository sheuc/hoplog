'use client';

// How many matches are waiting on this device, and the sending itself: on
// load, when the browser comes back online, and every 60 s while open.
// Entries the server refused are listed with its reasons, to discard.

import { useCallback, useEffect, useState } from 'react';
import { formatMatchDate } from '@/lib/format';
import { flushMessage, type OutboxEntry, type SendReply } from '@/lib/outbox';
import type { AttendanceInput } from '@/lib/types';
import type { AttendanceStore } from '@/stores/attendance-store';
import type { Outbox } from '@/stores/outbox';

const RETRY_MS = 60_000;

type Props = {
  outbox: Outbox;
  send: (input: AttendanceInput) => Promise<SendReply>;
  /** For showing team names on entries that need fixing. */
  store: Pick<AttendanceStore, 'catalogEntry'>;
};

export function OutboxBadge({ outbox, send, store }: Props) {
  const [entries, setEntries] = useState<OutboxEntry[]>([]);
  const [message, setMessage] = useState<string | null>(null);

  const reload = useCallback(() => {
    outbox.entries().then(setEntries, () => setEntries([]));
  }, [outbox]);

  const flush = useCallback(() => {
    outbox.flush(send).then(
      (result) => {
        const text = flushMessage(result);
        if (text) setMessage(text);
      },
      () => undefined,
    );
  }, [outbox, send]);

  useEffect(() => {
    reload();
    const unsubscribe = outbox.subscribe(reload);
    flush();
    window.addEventListener('online', flush);
    const timer = window.setInterval(flush, RETRY_MS);
    return () => {
      unsubscribe();
      window.removeEventListener('online', flush);
      window.clearInterval(timer);
    };
  }, [outbox, reload, flush]);

  const waiting = entries.filter((e) => e.state === 'waiting').length;
  const needsFixing = entries.filter((e) => e.state === 'needs_fixing');
  if (entries.length === 0 && !message) return null;

  return (
    <section aria-label="Waiting to send" className="flex flex-col gap-2 text-sm">
      <p aria-live="polite" className="flex flex-wrap items-center gap-2">
        {waiting > 0 && (
          <span className="rounded-full bg-amber-200 px-3 py-1 font-medium text-amber-950">
            {waiting} waiting to send
          </span>
        )}
        {message && <span className="text-stone-700">{message}</span>}
      </p>
      {needsFixing.length > 0 && (
        <ul className="flex flex-col gap-2">
          {needsFixing.map((entry) => (
            <NeedsFixing key={entry.id} entry={entry} store={store} onDiscard={() => outbox.discard(entry.id)} />
          ))}
        </ul>
      )}
    </section>
  );
}

function NeedsFixing({
  entry,
  store,
  onDiscard,
}: {
  entry: OutboxEntry;
  store: Props['store'];
  onDiscard: () => void;
}) {
  const [teams, setTeams] = useState<string | null>(null);
  useEffect(() => {
    Promise.all([store.catalogEntry(entry.input.homeTeamId, 'team'), store.catalogEntry(entry.input.awayTeamId, 'team')]).then(
      ([home, away]) => setTeams(`${home?.name ?? 'Unknown team'} v ${away?.name ?? 'Unknown team'}`),
      () => setTeams(null),
    );
  }, [entry, store]);

  return (
    <li className="flex flex-col gap-1 rounded-md bg-red-50 p-3 text-red-900">
      <span className="font-medium">
        {formatMatchDate(entry.input.localDate, entry.input.datePrecision ?? 'day')}
        {teams && `: ${teams}`}
      </span>
      <span>Not saved: {entry.issues.map((i) => i.message).join('. ')}. Discard it and enter it again.</span>
      <button type="button" className="self-start underline" onClick={onDiscard}>
        Discard
      </button>
    </li>
  );
}
