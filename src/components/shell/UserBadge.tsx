'use client';

// The signed-in user's initials and name, read in the browser so the shell
// stays static (the logging page is one prerendered page for everyone).
// Offline, or signed out, it shows nothing.

import Link from 'next/link';
import { authClient } from '@/lib/auth-client';

export function initialsOf(name: string): string {
  const words = name.trim().split(/\s+/).filter(Boolean);
  const letters = words.length > 1 ? [words[0]![0], words.at(-1)![0]] : [...(words[0] ?? '').slice(0, 2)];
  return letters.join('').toUpperCase() || '?';
}

export function Avatar({ name, size = 'md' }: { name: string; size?: 'md' | 'lg' | 'xl' }) {
  const sizes = { md: 'h-10 w-10 text-sm', lg: 'h-12 w-12 text-base', xl: 'h-20 w-20 text-2xl' };
  return (
    <span
      aria-hidden
      className={`${sizes[size]} inline-flex shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-brand-500 to-brand-800 font-bold text-white ring-4 ring-brand-50`}
    >
      {initialsOf(name)}
    </span>
  );
}

type SessionUser = { name: string; handle?: string | null };

function useUser(): SessionUser | null {
  const { data } = authClient.useSession();
  return (data?.user as SessionUser | undefined) ?? null;
}

/** The avatar in the header, linking to settings. */
export function HeaderAvatar() {
  const user = useUser();
  if (!user) return null;
  return (
    <Link href="/settings" aria-label={`Settings for ${user.name}`} className="rounded-full">
      <Avatar name={user.name} />
    </Link>
  );
}

/** The card at the foot of the sidebar. */
export function SidebarUser() {
  const user = useUser();
  if (!user) return null;
  return (
    <Link href="/settings" className="flex items-center gap-3 rounded-xl p-2 hover:bg-stone-100">
      <Avatar name={user.name} />
      <span className="flex min-w-0 flex-col">
        <span className="truncate font-semibold">{user.name}</span>
        <span className="truncate text-sm text-stone-500">{user.handle ? `@${user.handle}` : 'No handle yet'}</span>
      </span>
    </Link>
  );
}
