import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { APP_NAME, AUTHOR_HANDLE, MAP_MODE } from '@/config/app';
import { ProfileView } from '@/components/profile/ProfileView';
import { loadPublicProfile } from '@/server/profile';

// The author's page is built at deploy; other handles are built on their
// first visit. Both are then served from the cache until a tag clears them.
// Cache Components needs at least one value, so without AUTHOR_HANDLE this
// builds "_", which can never be a handle (it renders "not found").
export async function generateStaticParams() {
  return [{ handle: AUTHOR_HANDLE ?? '_' }];
}

export async function generateMetadata({ params }: PageProps<'/u/[handle]'>): Promise<Metadata> {
  const { handle } = await params;
  const profile = await loadPublicProfile(handle);
  if (!profile) return { title: 'Not found' };
  const { matches, grounds } = profile.stats;
  const description = `${matches} ${matches === 1 ? 'match' : 'matches'} at ${grounds} ${grounds === 1 ? 'ground' : 'grounds'}.`;
  return {
    title: `${profile.displayName} (@${profile.handle})`,
    description,
    openGraph: {
      title: `${profile.displayName} on ${APP_NAME}`,
      description,
      type: 'profile',
      url: `/u/${profile.handle}`,
    },
  };
}

export default async function ProfilePage({ params }: PageProps<'/u/[handle]'>) {
  const { handle } = await params;
  const profile = await loadPublicProfile(handle);
  // A private profile and an unknown handle look the same.
  if (!profile) notFound();
  return (
    <main className="mx-auto flex max-w-2xl flex-col gap-6 px-4 py-8">
      <ProfileView title={profile.displayName} subtitle={`@${profile.handle}`} summary={profile} mapMode={MAP_MODE} />
    </main>
  );
}
