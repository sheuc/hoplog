import type { Metadata } from 'next';
import Link from 'next/link';
import { Suspense } from 'react';
import { MatchList } from '@/components/matches/MatchList';
import { PendingRefresher } from '@/components/matches/PendingRefresher';
import { Page } from '@/components/shell/Page';
import { MatchLine } from '@/components/stats/Insights';
import { StatsSummary } from '@/components/stats/StatsSummary';
import { getDb } from '@/db/client';
import { onThisDay } from '@/lib/insights';
import { computeStats } from '@/lib/stats';
import { todayUtc } from '@/lib/timezone';
import { listAttendances, listFacets } from '@/server/attendances';
import { requireUserForPage } from '@/server/require-user';

export const metadata: Metadata = { title: 'Your matches' };

export default function MatchesPage({ searchParams }: PageProps<'/matches'>) {
  return (
    <Page title="Your matches" width="narrow">
      <PendingRefresher />
      <Suspense fallback={<p className="text-sm text-stone-500">Loading…</p>}>
        <Matches searchParams={searchParams} />
      </Suspense>
    </Page>
  );
}

const first = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) || undefined;

async function Matches({ searchParams }: { searchParams: PageProps<'/matches'>['searchParams'] }) {
  const user = await requireUserForPage();
  const params = await searchParams;
  const yearText = first(params.year);
  const year = yearText && /^\d{4}$/.test(yearText) ? Number(yearText) : undefined;
  const competitionId = first(params.competition);

  const db = getDb();
  const [attendances, facets] = await Promise.all([
    listAttendances(db, user.id, { year, competitionId }),
    listFacets(db, user.id),
  ]);
  const competitionNames = new Map(facets.competitions.map((c) => [c.id, c.name]));
  // Only on the unfiltered list: a filter would hide some anniversaries.
  const anniversaries = year === undefined && !competitionId ? onThisDay(attendances, todayUtc()) : [];
  const select = 'rounded-md border border-stone-300 bg-white px-2 py-1 text-sm';

  return (
    <>
      <StatsSummary stats={computeStats(attendances, { view: 'private' })} />
      {anniversaries.length > 0 && (
        <section aria-label="On this day" className="flex flex-col gap-2 rounded-md bg-amber-50 p-4">
          <h2 className="font-semibold">On this day</h2>
          <ul className="flex flex-col gap-2">
            {anniversaries.map((m) => (
              <li key={m.id} className="flex flex-col">
                <span className="text-xs text-amber-900">
                  {m.yearsAgo} {m.yearsAgo === 1 ? 'year' : 'years'} ago
                </span>
                <MatchLine match={m} href={`/matches/${m.id}`} />
              </li>
            ))}
          </ul>
        </section>
      )}
      <form method="get" aria-label="Filter matches" className="flex flex-wrap items-end gap-2">
        <label className="flex flex-col text-xs text-stone-600">
          Year
          <select name="year" defaultValue={year ?? ''} className={select}>
            <option value="">All years</option>
            {facets.years.map((y) => (
              <option key={y} value={y}>
                {y}
              </option>
            ))}
          </select>
        </label>
        <label className="flex flex-col text-xs text-stone-600">
          Competition
          <select name="competition" defaultValue={competitionId ?? ''} className={select}>
            <option value="">All competitions</option>
            {facets.competitions.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        </label>
        <button type="submit" className="rounded-md border border-stone-300 bg-white px-3 py-1 text-sm">
          Filter
        </button>
      </form>
      <MatchList attendances={attendances} competitionNames={competitionNames} linkToEdit />
      <p className="text-sm text-stone-500">
        Got years of matches in a spreadsheet?{' '}
        <Link href="/import" className="text-brand-700 underline">
          Import them
        </Link>
      </p>
    </>
  );
}
