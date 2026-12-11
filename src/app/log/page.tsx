import type { Metadata } from 'next';
import { AppNav } from '@/components/AppNav';
import { LogClient } from './log-client';

export const metadata: Metadata = { title: 'Log a match' };

// Built ahead of time and the same for every user: it holds no user data.
// The browser loads the user's data from /api/*.
export default function LogPage() {
  return (
    <>
      <AppNav />
      <main className="mx-auto flex max-w-2xl flex-col gap-4 px-4 py-6">
        <h1 className="text-2xl font-bold">Log a match</h1>
        <LogClient />
      </main>
    </>
  );
}
