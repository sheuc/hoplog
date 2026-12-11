import type { Metadata } from 'next';
import Link from 'next/link';
import { Suspense } from 'react';
import { MatchList } from '@/components/matches/MatchList';
import { PendingRefresher } from '@/components/matches/PendingRefresher';
import { StatsSummary } from '@/components/stats/StatsSummary';
import { getDb } from '@/db/client';
import { computeStats } from '@/lib/stats';
import { listAttendances, listFacets } from '@/server/attendances';
import { requireUserForPage } from '@/server/require-user';

export const metadata: Metadata = { title: 'Your matches' };

export default function MatchesPage({ searchParams }: PageProps<'/matches'>) {
  return (
    <>
      <div className="flex items-baseline justify-between">
        <h1 className="text-2xl font-bold">Your matches</h1>
        <Link href="/log" className="text-sm text-green-800 underline">
          Log a match
        </Link>
      </div>
      <PendingRefresher />
      <Suspense fallback={<p className="text-sm text-stone-500">Loading…</p>}>
        <Matches searchParams={searchParams} />
      </Suspense>
    </>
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
  const select = 'rounded-md border border-stone-300 bg-white px-2 py-1 text-sm';

  return (
    <>
      <StatsSummary stats={computeStats(attendances, { view: 'private' })} />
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
    </>
  );
}
