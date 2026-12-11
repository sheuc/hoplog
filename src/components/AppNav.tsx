import Link from 'next/link';
import { APP_NAME } from '@/config/app';

const LINKS = [
  { href: '/log', label: 'Log' },
  { href: '/matches', label: 'Matches' },
  { href: '/settings', label: 'Settings' },
] as const;

/** The signed-in pages' header. Static, so it works offline on /log. */
export function AppNav() {
  return (
    <header className="border-b border-stone-200 bg-white">
      <nav aria-label="Main" className="mx-auto flex max-w-2xl items-center gap-4 px-4 py-3">
        <Link href="/" className="mr-auto font-bold text-green-900">
          {APP_NAME}
        </Link>
        {LINKS.map((link) => (
          <Link key={link.href} href={link.href} className="text-sm text-stone-700 hover:text-green-900">
            {link.label}
          </Link>
        ))}
      </nav>
    </header>
  );
}
