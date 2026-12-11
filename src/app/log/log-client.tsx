'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { LogScreen } from '@/components/logging/LogScreen';
import { OutboxBadge } from '@/components/logging/OutboxBadge';
import { authClient } from '@/lib/auth-client';
import { lastSignedIn, saveSignedIn } from '@/stores/local-db';
import { Outbox } from '@/stores/outbox';
import { ServerStore } from '@/stores/server-store';

/** The browser's own date, which is the match day when logging at the ground. */
function localToday(): string {
  const now = new Date();
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

type Gate = { kind: 'checking' } | { kind: 'open'; today: string } | { kind: 'signed_out_offline' };

export function LogClient() {
  const router = useRouter();
  const [outbox] = useState(() => new Outbox());
  const [store] = useState(() => new ServerStore({ outbox }));
  const [send] = useState(() => store.sendQueued.bind(store));
  const [gate, setGate] = useState<Gate>({ kind: 'checking' });

  useEffect(() => {
    let cancelled = false;
    const open = () => !cancelled && setGate({ kind: 'open', today: localToday() });
    // When the check can't be made (no connection), trust the last answer kept
    // on this device. Only a definite "signed out" closes the screen; the API
    // still refuses anyone signed out, and the outbox waits for sign-in.
    const fromLastAnswer = () =>
      lastSignedIn().then((signedIn) => {
        if (cancelled) return;
        if (signedIn === false) setGate({ kind: 'signed_out_offline' });
        else open();
      });

    authClient.getSession().then(
      async ({ data, error }) => {
        if (cancelled) return;
        if (error) return fromLastAnswer();
        if (!data?.user) {
          await saveSignedIn(false);
          router.replace('/signin');
          return;
        }
        const before = await lastSignedIn();
        await saveSignedIn(true);
        // Ask the browser not to clear this site's storage (the outbox) under
        // pressure: once, the first time this device sees you signed in.
        if (before !== true) void navigator.storage?.persist?.().catch(() => false);
        open();
      },
      fromLastAnswer,
    );
    return () => {
      cancelled = true;
    };
  }, [router]);

  if (gate.kind === 'checking') return <p className="text-sm text-stone-500">Loading…</p>;
  if (gate.kind === 'signed_out_offline') {
    return (
      <p className="text-sm text-stone-600">
        You’re offline and signed out on this device. <Link href="/signin" className="underline">Sign in</Link> when
        you’re back online.
      </p>
    );
  }
  return (
    <div className="flex flex-col gap-4">
      <OutboxBadge outbox={outbox} send={send} store={store} />
      <LogScreen store={store} initialDate={gate.today} />
    </div>
  );
}
