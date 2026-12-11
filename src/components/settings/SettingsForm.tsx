'use client';

// Display name, handle and the public-profile switch. Export and import
// arrive in build step 10.

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { authClient } from '@/lib/auth-client';

type ActionResult = { ok: true } | { error: string };

type Props = {
  initial: { name: string; handle: string | null; profilePublic: boolean };
  actions: {
    setDisplayName: (name: string) => Promise<ActionResult>;
    setHandle: (handle: string) => Promise<ActionResult>;
    setProfilePublic: (value: boolean) => Promise<ActionResult>;
  };
};

const field = 'rounded-md border border-stone-300 bg-white px-3 py-2';
const button = 'rounded-md bg-green-800 px-3 py-2 text-sm text-white disabled:opacity-60';

export function SettingsForm({ initial, actions }: Props) {
  const router = useRouter();
  const [name, setName] = useState(initial.name);
  const [handle, setHandle] = useState(initial.handle ?? '');
  const [message, setMessage] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function run(action: () => Promise<ActionResult>, done: string) {
    setBusy(true);
    setMessage(null);
    const result = await action().catch(() => ({ error: 'That didn’t work. Try again.' }));
    setBusy(false);
    setMessage('error' in result ? result.error : done);
    if ('ok' in result) router.refresh();
  }

  async function signOut() {
    await authClient.signOut();
    router.push('/');
  }

  return (
    <div className="flex flex-col gap-8">
      <div role="status" aria-live="polite" className="min-h-6 text-sm text-green-900">
        {message}
      </div>

      <form
        aria-label="Display name"
        className="flex flex-col gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          void run(() => actions.setDisplayName(name), 'Display name saved.');
        }}
      >
        <label className="flex flex-col gap-1">
          <span className="text-sm font-medium">Display name</span>
          <input className={field} value={name} onChange={(e) => setName(e.target.value)} />
        </label>
        <button type="submit" className={`${button} self-start`} disabled={busy}>
          Save name
        </button>
      </form>

      <form
        aria-label="Handle"
        className="flex flex-col gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          void run(() => actions.setHandle(handle), 'Handle saved.');
        }}
      >
        <label className="flex flex-col gap-1">
          <span className="text-sm font-medium">Handle</span>
          <span className="text-xs text-stone-500">Your public profile’s address: /u/handle</span>
          <input className={field} value={handle} onChange={(e) => setHandle(e.target.value)} autoCapitalize="none" />
        </label>
        <button type="submit" className={`${button} self-start`} disabled={busy}>
          Save handle
        </button>
      </form>

      <section className="flex flex-col gap-2">
        <h2 className="text-sm font-medium">Public profile</h2>
        <p className="text-sm text-stone-600">
          {initial.profilePublic && initial.handle ? (
            <>
              Your profile is public at{' '}
              {/* No prefetch: a prefetch render that finishes after "Make profile
                  private" would be cached as fresh and keep the public page. */}
              <Link className="underline" href={`/u/${initial.handle}`} prefetch={false}>
                /u/{initial.handle}
              </Link>
              . Hidden matches and notes are never shown.
            </>
          ) : (
            'Your profile is private.'
          )}
        </p>
        <button
          type="button"
          className={`${button} self-start`}
          disabled={busy}
          onClick={() =>
            run(
              () => actions.setProfilePublic(!initial.profilePublic),
              initial.profilePublic ? 'Your profile is now private.' : 'Your profile is now public.',
            )
          }
        >
          {initial.profilePublic ? 'Make profile private' : 'Make profile public'}
        </button>
      </section>

      <button type="button" className="self-start text-sm text-stone-600 underline" onClick={signOut}>
        Sign out
      </button>
    </div>
  );
}
