import type { ReactNode } from 'react';
import { AppShell } from '@/components/shell/AppShell';

// Signed-in pages rendered on each request. Each page reads the session
// inside a <Suspense> boundary, as Cache Components requires, and wraps its
// content in <Page> for the header bar.
export default function AppLayout({ children }: { children: ReactNode }) {
  return <AppShell>{children}</AppShell>;
}
