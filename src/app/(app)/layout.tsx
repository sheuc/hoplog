import type { ReactNode } from 'react';
import { AppNav } from '@/components/AppNav';

// Signed-in pages rendered on each request. Each page reads the session
// inside a <Suspense> boundary, as Cache Components requires.
export default function AppLayout({ children }: { children: ReactNode }) {
  return (
    <>
      <AppNav />
      <main className="mx-auto flex max-w-2xl flex-col gap-6 px-4 py-6">{children}</main>
    </>
  );
}
