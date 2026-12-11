import type { Metadata } from 'next';
import Link from 'next/link';
import { Suspense } from 'react';
import { Breakdowns, BadgeGrid, ChecklistList, HighlightTiles, MatchLine, Records, TeamRecords } from '@/components/stats/Insights';
import { Page } from '@/components/shell/Page';
import { MatchdayCalendar, StreakTiles } from '@/components/stats/MatchdayCalendar';
import { ShareCard } from '@/components/stats/ShareCard';
import { StatsSummary } from '@/components/stats/StatsSummary';
import { getDb } from '@/db/client';
import { formatKm } from '@/lib/format';
import { onThisDay } from '@/lib/insights';
import { matchdays, weekStreaks } from '@/lib/streaks';
import { summarizeProfile } from '@/lib/profile';
import { todayUtc } from '@/lib/timezone';
import { loadChecklistDefs, loadHome, loadProfileRows } from '@/server/insights';
import { requireUserForPage } from '@/server/require-user';

export const metadata: Metadata = { title: 'Stats' };

export default function StatsPage() {
  return (
    <Page title="Stats">
      <Suspense fallback={<p className="text-sm text-stone-500">Loading…</p>}>
        <Stats />
      </Suspense>
    </Page>
  );
}

const matchHref = (id: string) => `/matches/${id}`;

async function Stats() {
  const user = await requireUserForPage();
  const db = getDb();
  const today = todayUtc();
  const [rows, checklists, home] = await Promise.all([loadProfileRows(db, user.id), loadChecklistDefs(db, today), loadHome(db, user.id)]);
  const summary = summarizeProfile(rows, 'private', { checklists, home });
  const anniversaries = onThisDay(rows, today);
  const days = matchdays(rows);
  const latestDay = [...days.keys()].sort().at(-1);
  const calendarYear = Number((latestDay ?? today).slice(0, 4));
  const { insights, stats } = summary;

  if (summary.stats.matches === 0) {
    return (
      <p className="text-stone-600">
        Nothing to count yet. <Link href="/log" className="text-brand-700 underline">Log a match</Link> and your stats, badges and
        league lists start here.
      </p>
    );
  }

  return (
    <div className="flex flex-col gap-8">
      <div className="flex flex-col gap-2">
        <StatsSummary stats={summary.stats} />
        <HighlightTiles insights={summary.insights} />
        {!home && (
          <p className="text-xs text-stone-500">
            Set a home location in <Link href="/settings" className="underline">settings</Link> to see how far you’ve travelled.
          </p>
        )}
      </div>

      {anniversaries.length > 0 && (
        <section aria-label="On this day" className="flex flex-col gap-2 rounded-md bg-amber-50 p-4">
          <h2 className="font-semibold">On this day</h2>
          <ul className="flex flex-col gap-2">
            {anniversaries.map((m) => (
              <li key={m.id} className="flex flex-col">
                <span className="text-xs text-amber-900">
                  {m.yearsAgo} {m.yearsAgo === 1 ? 'year' : 'years'} ago
                </span>
                <MatchLine match={m} href={matchHref(m.id)} />
              </li>
            ))}
          </ul>
        </section>
      )}

      <section aria-label="Matchdays" className="flex flex-col gap-3">
        <div className="flex items-baseline justify-between gap-2">
          <h2 className="text-lg font-semibold">Matchdays</h2>
          <Link href={`/stats/${calendarYear}`} className="text-sm text-brand-700 hover:underline">
            {calendarYear} in review
          </Link>
        </div>
        <StreakTiles streaks={weekStreaks(days, today)} />
        <MatchdayCalendar year={calendarYear} days={days} />
      </section>

      <section aria-label="Share your totals" className="flex flex-col gap-3">
        <h2 className="text-lg font-semibold">Share your totals</h2>
        <ShareCard
          data={{
            name: user.name,
            period: 'All time',
            stats: [
              { label: stats.matches === 1 ? 'match' : 'matches', value: String(stats.matches) },
              { label: stats.grounds === 1 ? 'ground' : 'grounds', value: String(stats.grounds) },
              { label: insights.countries.length === 1 ? 'country' : 'countries', value: String(insights.countries.length) },
              { label: stats.goals === 1 ? 'goal' : 'goals', value: String(stats.goals) },
              { label: 'teams seen', value: String(insights.teams.length) },
              ...(insights.distance ? [{ label: 'travelled', value: formatKm(insights.distance.roundTripKm) }] : []),
            ],
            footnote: insights.mostVisited ? `Most visited: ${insights.mostVisited.name}` : undefined,
          }}
        />
      </section>

      <BadgeGrid badges={summary.badges} />
      <ChecklistList checklists={summary.checklists} />
      <Records insights={summary.insights} matchHref={matchHref} />
      <TeamRecords insights={summary.insights} />
      <Breakdowns insights={summary.insights} yearHref={(year) => `/stats/${year}`} />
      <p className="text-xs text-stone-500">Hidden matches are counted here, but never on your public profile.</p>
    </div>
  );
}
