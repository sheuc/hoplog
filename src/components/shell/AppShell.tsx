// The signed-in pages' frame: a sidebar on wide screens, a top bar with
// scrolling tabs on phones. Static apart from the active link and the user
// badge (both filled in by the browser), so it works offline on /log.

import Link from 'next/link';
import { Suspense, type ReactNode } from 'react';
import { APP_NAME } from '@/config/app';
import { HoplogMark } from './icons';
import { ActiveNavLinks, NavLinks } from './NavLinks';
import { HeaderAvatar, SidebarUser } from './UserBadge';

function Brand() {
  return (
    <Link href="/overview" className="flex items-center gap-3">
      <HoplogMark />
      <span className="flex flex-col leading-tight">
        <span className="text-xl font-extrabold tracking-tight text-brand-950">{APP_NAME}</span>
        <span className="text-xs text-stone-500">Your matchday logbook</span>
      </span>
    </Link>
  );
}

export function AppShell({ children }: { children: ReactNode }) {
  return (
    <div className="min-h-dvh lg:flex">
      <aside className="hidden w-64 shrink-0 flex-col border-r border-stone-200 bg-white lg:sticky lg:top-0 lg:flex lg:h-dvh">
        <div className="border-b border-stone-200 px-6 py-6">
          <Brand />
        </div>
        <nav aria-label="Main" className="flex flex-1 flex-col gap-1 overflow-y-auto p-3">
          <Suspense fallback={<NavLinks variant="sidebar" />}>
            <ActiveNavLinks variant="sidebar" />
          </Suspense>
        </nav>
        <div className="border-t border-stone-200 p-3">
          <SidebarUser />
        </div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="border-b border-stone-200 bg-white lg:hidden">
          <div className="flex items-center justify-between px-4 py-3">
            <Brand />
            <HeaderAvatar />
          </div>
          <nav aria-label="Main" className="flex gap-1 overflow-x-auto px-2 pb-2">
            <Suspense fallback={<NavLinks variant="tabs" />}>
              <ActiveNavLinks variant="tabs" />
            </Suspense>
          </nav>
        </header>
        {children}
      </div>
    </div>
  );
}
