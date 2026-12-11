'use client';

// The navigation links. The active state needs the current path, which on
// dynamic routes is only known at request time, so the shell renders these
// inside <Suspense> with the plain links (nothing active) as the fallback.

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { GroundsIcon, LogIcon, MatchesIcon, OverviewIcon, SettingsIcon, StatsIcon } from './icons';

const LINKS = [
  { href: '/overview', label: 'Overview', icon: OverviewIcon },
  { href: '/log', label: 'Log', icon: LogIcon },
  { href: '/matches', label: 'Matches', icon: MatchesIcon },
  { href: '/grounds', label: 'Grounds', icon: GroundsIcon },
  { href: '/stats', label: 'Stats', icon: StatsIcon },
  { href: '/settings', label: 'Settings', icon: SettingsIcon },
] as const;

export type NavVariant = 'sidebar' | 'tabs';

const isActive = (pathname: string, href: string) => pathname === href || pathname.startsWith(`${href}/`);

export function NavLinks({ variant, pathname = '' }: { variant: NavVariant; pathname?: string }) {
  return LINKS.map(({ href, label, icon: Icon }) => {
    const active = isActive(pathname, href);
    if (variant === 'tabs') {
      return (
        <Link
          key={href}
          href={href}
          aria-current={active ? 'page' : undefined}
          className={`shrink-0 rounded-full px-3 py-1.5 text-sm font-medium ${active ? 'bg-brand-700 text-white' : 'text-stone-600 hover:bg-stone-100'}`}
        >
          {label}
        </Link>
      );
    }
    return (
      <Link
        key={href}
        href={href}
        aria-current={active ? 'page' : undefined}
        className={`flex items-center gap-3 rounded-xl px-3 py-2.5 font-medium transition-colors ${
          active ? 'bg-brand-50 text-brand-800' : 'text-stone-600 hover:bg-stone-100 hover:text-stone-900'
        }`}
      >
        <span className={active ? 'text-brand-600' : 'text-stone-400'}>
          <Icon />
        </span>
        {label}
      </Link>
    );
  });
}

export function ActiveNavLinks({ variant }: { variant: NavVariant }) {
  return <NavLinks variant={variant} pathname={usePathname() ?? ''} />;
}
