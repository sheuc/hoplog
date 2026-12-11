import type { Metadata } from 'next';
import { connection } from 'next/server';
import { Suspense } from 'react';
import { APP_NAME } from '@/config/app';
import { testAuthEnabled } from '@/server/auth-policy';
import { SignInPanel } from './sign-in-panel';

export const metadata: Metadata = { title: 'Sign in' };

export default function SignInPage() {
  return (
    <main className="mx-auto flex max-w-sm flex-col gap-6 px-6 py-24">
      <h1 className="text-3xl font-bold tracking-tight">Sign in to {APP_NAME}</h1>
      <Suspense fallback={null}>
        <SignInOptions />
      </Suspense>
    </main>
  );
}

/** Read at request time: test sign-in is switched on when `next start` runs, not at build. */
async function SignInOptions() {
  await connection();
  return <SignInPanel testAuth={testAuthEnabled()} />;
}
