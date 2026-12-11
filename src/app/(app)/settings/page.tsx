import type { Metadata } from 'next';
import { eq } from 'drizzle-orm';
import { Suspense } from 'react';
import { BackupSection } from '@/components/settings/BackupSection';
import { SettingsForm } from '@/components/settings/SettingsForm';
import { EXPORT_REMINDER_DAYS } from '@/config/app';
import { getDb } from '@/db/client';
import { user as users } from '@/db/schema';
import { exportReminder } from '@/lib/export-format';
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
    .select({
      name: users.name,
      handle: users.handle,
      profilePublic: users.profilePublic,
      lastExportedAt: users.lastExportedAt,
    })
    .from(users)
    .where(eq(users.id, sessionUser.id));
  if (!row) return null;
  const { lastExportedAt, ...profile } = row;
  const reminder = exportReminder(lastExportedAt?.toISOString() ?? null, new Date(), EXPORT_REMINDER_DAYS);
  return (
    <div className="flex flex-col gap-8">
      <SettingsForm initial={profile} actions={{ setDisplayName, setHandle, setProfilePublic }} />
      <BackupSection reminder={reminder} />
    </div>
  );
}
