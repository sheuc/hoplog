import type { Metadata } from 'next';
import { eq } from 'drizzle-orm';
import { Suspense } from 'react';
import { SettingsForm } from '@/components/settings/SettingsForm';
import { getDb } from '@/db/client';
import { user as users } from '@/db/schema';
import { setDisplayName, setHandle, setProfilePublic } from '@/server/actions';
import { requireUserForPage } from '@/server/require-user';

export const metadata: Metadata = { title: 'Settings' };

export default function SettingsPage() {
  return (
    <>
      <h1 className="text-2xl font-bold">Settings</h1>
      <Suspense fallback={<p className="text-sm text-stone-500">Loading…</p>}>
        <Settings />
      </Suspense>
    </>
  );
}

async function Settings() {
  const sessionUser = await requireUserForPage();
  const [row] = await getDb()
    .select({ name: users.name, handle: users.handle, profilePublic: users.profilePublic })
    .from(users)
    .where(eq(users.id, sessionUser.id));
  if (!row) return null;
  return <SettingsForm initial={row} actions={{ setDisplayName, setHandle, setProfilePublic }} />;
}
