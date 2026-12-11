import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { Suspense, type ReactNode } from 'react';
import { Page } from '@/components/shell/Page';
import { BadgeGrid, MatchLine } from '@/components/stats/Insights';
import { MatchdayCalendar } from '@/components/stats/MatchdayCalendar';
import { ShareCard } from '@/components/stats/ShareCard';
import { getDb } from '@/db/client';
import { computeBadges } from '@/lib/badges';
import { computeChecklists } from '@/lib/checklists';
import { countryName, formatMatchDate } from '@/lib/format';
import { matchdays } from '@/lib/streaks';
import { todayUtc } from '@/lib/timezone';
import { monthName, yearReview } from '@/lib/year-review';
import { loadChecklistDefs, loadProfileRows } from '@/server/insights';
import { requireUserForPage } from '@/server/require-user';

export async function generateMetadata({ params }: PageProps<'/stats/[year]'>): Promise<Metadata> {
  const { year } = await params;
  return { title: /^\d{4}$/.test(year) ? `${year} in review` : 'Not found' };
}

const back = (
  <Link href="/stats" className="text-sm text-brand-700 hover:underline">
    ← All stats
  </Link>
);

export default function YearPage({ params }: PageProps<'/stats/[year]'>) {
  return (
    <Suspense
      fallback={
        <Page title="Year in review" back={back}>
          <p className="text-sm text-stone-500">Loading…</p>
        </Page>
      }
    >
      <Review params={params} />
    </Suspense>
  );
}

const matchHref = (id: string) => `/matches/${id}`;
const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

function Tile({ label, value }: { label: string; value: ReactNode }) {
  return (
    <div className="rounded-xl border border-stone-200 bg-white p-3 text-center shadow-sm">
      <dt className="text-xs uppercase tracking-wide text-stone-500">{label}</dt>
      <dd className="text-2xl font-bold">{value}</dd>
    </div>
  );
}

async function Review({ params }: { params: PageProps<'/stats/[year]'>['params'] }) {
  const user = await requireUserForPage();
  const { year: yearText } = await params;
  if (!/^\d{4}$/.test(yearText)) notFound();
  const year = Number(yearText);

  const db = getDb();
  const [rows, defs] = await Promise.all([loadProfileRows(db, user.id), loadChecklistDefs(db, todayUtc())]);
  const badges = computeBadges(rows, computeChecklists(defs, rows));
  const review = yearReview(rows, year, badges);

  if (!review) {
    return (
      <Page title={`${year} in review`} back={back}>
        <p className="text-stone-600">No matches logged in {year}.</p>
      </Page>
    );
  }

  const facts: { key: string; label: string; body: ReactNode }[] = [];
  if (review.first) facts.push({ key: 'first', label: 'First match', body: <MatchLine match={review.first} href={matchHref(review.first.id)} /> });
  if (review.last && review.last.id !== review.first?.id) {
    facts.push({ key: 'last', label: 'Last match', body: <MatchLine match={review.last} href={matchHref(review.last.id)} /> });
  }
  if (review.busiestMonth) {
    facts.push({ key: 'month', label: 'Busiest month', body: `${monthName(review.busiestMonth.month)}, ${plural(review.busiestMonth.matches, 'match', 'matches')}` });
  }
  if (review.topTeam) facts.push({ key: 'team', label: 'Most seen team', body: `${review.topTeam.name}, ${plural(review.topTeam.matches, 'match', 'matches')}` });
  if (review.topGround) facts.push({ key: 'ground', label: 'Most visited ground', body: `${review.topGround.name}, ${plural(review.topGround.visits, 'visit', 'visits')}` });
  if (review.biggestWin) facts.push({ key: 'win', label: 'Biggest win', body: <MatchLine match={review.biggestWin} href={matchHref(review.biggestWin.id)} /> });
  if (review.highestScoring) {
    facts.push({ key: 'goals', label: 'Most goals', body: <MatchLine match={review.highestScoring} href={matchHref(review.highestScoring.id)} /> });
  }
  if (review.topRated) {
    facts.push({ key: 'rated', label: `Best rated (${review.topRated.rating}★)`, body: <MatchLine match={review.topRated} href={matchHref(review.topRated.id)} /> });
  }

  return (
    <Page title={`${year} in review`} back={back}>
      <div className="flex flex-col gap-8">
        <p className="text-sm text-stone-500">{review.countries.map(countryName).join(' · ')}</p>

        <dl className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          <Tile label={review.matches === 1 ? 'match' : 'matches'} value={review.matches} />
          <Tile label={review.grounds === 1 ? 'ground' : 'grounds'} value={review.grounds} />
          <Tile label="new grounds" value={review.newGrounds.length} />
          <Tile label={review.goals === 1 ? 'goal' : 'goals'} value={review.goals} />
        </dl>

        {facts.length > 0 && (
          <dl className="flex flex-col divide-y divide-stone-100 rounded-xl border border-stone-200 bg-white shadow-sm">
            {facts.map((f) => (
              <div key={f.key} className="flex flex-col gap-0.5 px-4 py-2 sm:flex-row sm:gap-4">
                <dt className="w-40 shrink-0 text-sm text-stone-500">{f.label}</dt>
                <dd className="text-sm">{f.body}</dd>
              </div>
            ))}
          </dl>
        )}

        <section aria-label="Matchdays" className="flex flex-col gap-2">
          <h2 className="text-lg font-semibold">Matchdays</h2>
          <MatchdayCalendar year={year} days={matchdays(rows)} />
        </section>

        {review.newGrounds.length > 0 && (
          <section aria-label="New grounds" className="flex flex-col gap-2">
            <h2 className="text-lg font-semibold">New grounds</h2>
            <ol className="flex flex-col divide-y divide-stone-100 rounded-xl border border-stone-200 bg-white text-sm shadow-sm">
              {review.newGrounds.map((g) => (
                <li key={g.groundId} className="flex items-baseline justify-between gap-2 px-4 py-1.5">
                  <span className="font-medium">{g.name}</span>
                  <span className="text-xs text-stone-500">{formatMatchDate(g.on, g.precision)}</span>
                </li>
              ))}
            </ol>
          </section>
        )}

        {review.badges.length > 0 && <BadgeGrid badges={review.badges} earnedOnly />}

        <section aria-label="Share your year" className="flex flex-col gap-3">
          <h2 className="text-lg font-semibold">Share your year</h2>
          <ShareCard
            data={{
              name: user.name,
              period: String(year),
              stats: [
                { label: review.matches === 1 ? 'match' : 'matches', value: String(review.matches) },
                { label: review.grounds === 1 ? 'ground' : 'grounds', value: String(review.grounds) },
                { label: 'new grounds', value: String(review.newGrounds.length) },
                { label: review.goals === 1 ? 'goal' : 'goals', value: String(review.goals) },
                { label: review.countries.length === 1 ? 'country' : 'countries', value: String(review.countries.length) },
              ],
              footnote: review.topGround ? `Most visited: ${review.topGround.name}` : undefined,
            }}
          />
        </section>
      </div>
    </Page>
  );
}
