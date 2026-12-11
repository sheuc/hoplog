import Link from 'next/link';
import { APP_NAME, AUTHOR_HANDLE } from '@/config/app';

export default function HomePage() {
  return (
    <main className="mx-auto flex max-w-xl flex-col gap-6 px-6 py-24">
      <h1 className="text-4xl font-bold tracking-tight">{APP_NAME}</h1>
      <p className="text-lg text-stone-600">
        Log the football matches you attend and map the grounds you have visited. At the ground it takes three
        taps: open, pick the match, log.
      </p>
      <div className="flex flex-wrap gap-3">
        <Link href="/demo" className="rounded-md bg-brand-700 px-4 py-3 font-medium text-white">
          Try it
        </Link>
        {AUTHOR_HANDLE && (
          <Link href={`/u/${AUTHOR_HANDLE}`} className="rounded-md border border-stone-300 bg-white px-4 py-3 font-medium">
            See the author’s grounds
          </Link>
        )}
      </div>
      <p className="text-sm text-stone-500">
        Sign-in is limited to approved accounts. <Link href="/signin" className="underline">Sign in</Link> ·{' '}
        <Link href="/sources" className="underline">Sources</Link>
      </p>
    </main>
  );
}
