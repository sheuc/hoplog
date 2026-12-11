import type { Metadata } from 'next';
import { AppShell } from '@/components/shell/AppShell';
import { Page } from '@/components/shell/Page';
import { LogClient } from './log-client';

export const metadata: Metadata = { title: 'Log a match' };

// Built ahead of time and the same for every user: it holds no user data.
// The browser loads the user's data from /api/*.
export default function LogPage() {
  return (
    <AppShell>
      <Page title="Log a match" hideLogButton width="narrow">
        <LogClient />
      </Page>
    </AppShell>
  );
}
