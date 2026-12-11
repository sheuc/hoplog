import type { Metadata } from 'next';
import { eq } from 'drizzle-orm';
import { Suspense } from 'react';
import { BackupSection } from '@/components/settings/BackupSection';
import { HomeClubForm } from '@/components/settings/HomeClubForm';
import { HomeLocationForm } from '@/components/settings/HomeLocationForm';
import { SettingsForm } from '@/components/settings/SettingsForm';
import { Page } from '@/components/shell/Page';
import { EXPORT_REMINDER_DAYS } from '@/config/app';
import { getDb } from '@/db/client';
import { user as users } from '@/db/schema';
import { exportReminder } from '@/lib/export-format';
import { setDisplayName, setHandle, setHomeClub, setHomeLocation, setProfilePublic } from '@/server/actions';
import { loadHomeClub } from '@/server/home-club';
import { requireUserForPage } from '@/server/require-user';

export const metadata: Metadata = { title: 'Settings' };

export default function SettingsPage() {
  return (
    <Page title="Settings" width="narrow">
      <Suspense fallback={<p className="text-sm text-stone-500">Loading…</p>}>
        <Settings />
      </Suspense>
    </Page>
  );
}

async function Settings() {
  const sessionUser = await requireUserForPage();
  const db = getDb();
  const [[row], homeClub] = await Promise.all([
    db
      .select({
        name: users.name,
        handle: users.handle,
        profilePublic: users.profilePublic,
        lastExportedAt: users.lastExportedAt,
        homeLatitude: users.homeLatitude,
        homeLongitude: users.homeLongitude,
      })
      .from(users)
      .where(eq(users.id, sessionUser.id)),
    loadHomeClub(db, sessionUser.id),
  ]);
  if (!row) return null;
  const { lastExportedAt, homeLatitude, homeLongitude, ...profile } = row;
  const home = homeLatitude !== null && homeLongitude !== null ? { latitude: homeLatitude, longitude: homeLongitude } : null;
  const reminder = exportReminder(lastExportedAt?.toISOString() ?? null, new Date(), EXPORT_REMINDER_DAYS);
  return (
    <div className="flex flex-col gap-8">
      <SettingsForm initial={profile} actions={{ setDisplayName, setHandle, setProfilePublic }} />
      <HomeClubForm initial={homeClub} setHomeClub={setHomeClub} />
      <HomeLocationForm initial={home} setHomeLocation={setHomeLocation} />
      <BackupSection reminder={reminder} />
    </div>
  );
}
