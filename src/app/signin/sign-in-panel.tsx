'use client';

import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { type FormEvent, useState } from 'react';
import { authClient } from '@/lib/auth-client';

const AFTER_SIGN_IN = '/log';

export function SignInPanel({ testAuth }: { testAuth: boolean }) {
  const error = useSearchParams().get('error');
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  async function signInWithGitHub() {
    setBusy(true);
    await authClient.signIn.social({ provider: 'github', callbackURL: AFTER_SIGN_IN, errorCallbackURL: '/signin' });
  }

  async function signInWithPassword(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    setBusy(true);
    // No callbackURL: with one, Better Auth's client sets window.location
    // itself, racing the router.push below (two navigations at once, which
    // WebKit reports as "Frame load interrupted").
    const result = await authClient.signIn.email({
      email: String(form.get('email')),
      password: String(form.get('password')),
    });
    if (result.error) {
      setBusy(false);
      setFormError(result.error.status === 429 ? 'Too many attempts. Wait a minute.' : 'Wrong email or password.');
      return;
    }
    router.push(AFTER_SIGN_IN);
  }

  return (
    <div className="flex flex-col gap-6">
      {error && (
        <p role="alert" className="rounded-md bg-amber-100 p-3 text-sm text-amber-900">
          This site isn’t open for sign-ups yet.{' '}
          <Link href="/demo" className="underline">
            Try the demo
          </Link>{' '}
          instead.
        </p>
      )}

      <button
        type="button"
        onClick={signInWithGitHub}
        disabled={busy}
        className="rounded-md bg-stone-900 px-4 py-3 font-medium text-white disabled:opacity-50"
      >
        Sign in with GitHub
      </button>

      {testAuth && (
        <form onSubmit={signInWithPassword} className="flex flex-col gap-2 border-t border-stone-300 pt-6" aria-label="Test sign-in">
          <p className="text-xs font-medium uppercase text-stone-500">Test sign-in (end-to-end tests only)</p>
          <input name="email" type="email" required placeholder="Email" className="rounded-md border px-3 py-2" />
          <input name="password" type="password" required placeholder="Password" className="rounded-md border px-3 py-2" />
          <button type="submit" disabled={busy} className="rounded-md border px-3 py-2">
            Sign in with password
          </button>
          {formError && <p role="alert" className="text-sm text-red-700">{formError}</p>}
        </form>
      )}
    </div>
  );
}
