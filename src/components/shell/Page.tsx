import Link from 'next/link';
import type { ReactNode } from 'react';
import { PlusIcon } from './icons';
import { HeaderAvatar } from './UserBadge';

type Props = {
  title: string;
  /** Above the title, e.g. a back link. */
  back?: ReactNode;
  /** Hides the header's "Log a match" button (on the logging page itself). */
  hideLogButton?: boolean;
  /** Forms read better narrow; dashboards use the full width. */
  width?: 'narrow' | 'wide';
  children: ReactNode;
};

/** A signed-in page: the header bar with its title, then the content. */
export function Page({ title, back, hideLogButton = false, width = 'wide', children }: Props) {
  return (
    <>
      <header className="border-b border-stone-200 bg-white/80 backdrop-blur">
        <div className="mx-auto flex max-w-6xl items-center gap-4 px-4 py-4 lg:px-8">
          <div className="flex min-w-0 flex-1 flex-col gap-0.5">
            {back}
            <h1 className="truncate border-l-4 border-brand-500 pl-3 text-2xl font-bold tracking-tight">{title}</h1>
          </div>
          {!hideLogButton && (
            <Link
              href="/log"
              className="inline-flex items-center gap-1.5 rounded-xl bg-brand-700 px-4 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-brand-800"
            >
              <PlusIcon />
              Log a match
            </Link>
          )}
          <span className="hidden lg:inline-flex">
            <HeaderAvatar />
          </span>
        </div>
      </header>
      {/* Narrow pages keep a readable column but line up with the title. */}
      <main className="mx-auto w-full max-w-6xl px-4 py-6 lg:px-8 lg:py-8">
        <div className={`flex flex-col gap-6 ${width === 'narrow' ? 'max-w-2xl' : ''}`}>{children}</div>
      </main>
    </>
  );
}
