import type { Metadata } from 'next';
import Link from 'next/link';
import { Suspense, type ReactNode } from 'react';
import { GroundMapLazy } from '@/components/map/GroundMapLazy';
import { MatchMarks } from '@/components/matches/MatchMarks';
import { Page } from '@/components/shell/Page';
import { Avatar } from '@/components/shell/UserBadge';
import { ChecklistList, MatchLine } from '@/components/stats/Insights';
import { MAP_MODE } from '@/config/app';
import { getDb } from '@/db/client';
import { visibleBadges, type Badge } from '@/lib/badges';
import { onThisDay } from '@/lib/insights';
import { summarizeProfile } from '@/lib/profile';
import { todayUtc } from '@/lib/timezone';
import { loadChecklistDefs, loadProfileRows } from '@/server/insights';
import { nextFixtures } from '@/server/fixtures';
import { loadHomeClub } from '@/server/home-club';
import { requireUserForPage } from '@/server/require-user';
import { listWishlist } from '@/server/wishlist';

export const metadata: Metadata = { title: 'Overview' };

export default function OverviewPage() {
  return (
    <Page title="Overview">
      <Suspense fallback={<p className="text-sm text-stone-500">Loading…</p>}>
        <Overview />
      </Suspense>
    </Page>
  );
}

const card = 'rounded-2xl border border-stone-200 bg-white shadow-sm';
const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

/** The locked milestone closest to being earned. */
function nextBadge(badges: readonly Badge[]): Badge | null {
  let best: Badge | null = null;
  for (const b of visibleBadges(badges)) {
    if (b.earned || !b.progress) continue;
    const share = b.progress.current / b.progress.target;
    if (!best || share > best.progress!.current / best.progress!.target) best = b;
  }
  return best;
}

function Chip({ children, label, tone = 'plain' }: { children: ReactNode; label?: string; tone?: 'plain' | 'strong' }) {
  return (
    <span
      title={label}
      className={`inline-flex items-center gap-1 rounded-full px-3 py-1 text-sm font-medium ${
        tone === 'strong' ? 'bg-brand-800 text-white' : 'bg-white/80 text-brand-800 ring-1 ring-brand-100'
      }`}
    >
      {children}
    </span>
  );
}

async function Overview() {
  const user = await requireUserForPage();
  const db = getDb();
  const today = todayUtc();
  const [rows, checklists, wishlist, home] = await Promise.all([
    loadProfileRows(db, user.id),
    loadChecklistDefs(db, today),
    listWishlist(db, user.id, today),
    loadHomeClub(db, user.id),
  ]);
  const summary = summarizeProfile(rows, 'private', { checklists });
  const { stats, insights } = summary;
  const year = Number(today.slice(0, 4));
  const thisYear = insights.years.find((y) => y.year === year);
  const earned = summary.badges.filter((b) => b.earned).length;
  const next = nextBadge(summary.badges);
  const recent = summary.matches.slice(0, 5);
  const anniversaries = onThisDay(rows, today);
  const visited = new Set(summary.grounds.map((g) => g.id));
  const toVisit = wishlist.filter((w) => !visited.has(w.groundId));

  return (
    <div className="flex flex-col gap-6">
      {/* Who you are */}
      <section
        aria-label="Profile"
        className="flex flex-col gap-5 rounded-2xl border border-brand-100 bg-gradient-to-br from-brand-50 via-white to-amber-50 p-6 shadow-sm sm:flex-row sm:items-center sm:p-8"
      >
        <Avatar name={user.name} size="xl" />
        <div className="flex min-w-0 flex-col gap-2">
          <h2 className="text-2xl font-bold tracking-tight">{user.name}</h2>
          <p className="text-stone-600">
            {user.handle && user.profilePublic ? (
              <>
                Public at{' '}
                <Link href={`/u/${user.handle}`} prefetch={false} className="font-medium text-brand-700 hover:underline">
                  /u/{user.handle}
                </Link>
              </>
            ) : (
              <>
                Your log is private. <Link href="/settings" className="text-brand-700 hover:underline">Share a profile</Link>
              </>
            )}
          </p>
          <div className="flex flex-wrap gap-2">
            {/* Set by the user in settings, never guessed from the log. */}
            {home.team && <Chip label="Home club">⚽ {home.team.name}</Chip>}
            {home.city && <Chip label="Home city">📍 {home.city}</Chip>}
            {!home.team && !home.city && (
              <Link
                href="/settings"
                className="inline-flex items-center rounded-full border border-dashed border-brand-300 px-3 py-1 text-sm font-medium text-brand-700 hover:bg-brand-50"
              >
                + Set your home club and city
              </Link>
            )}
            <Chip tone="strong">🏅 {plural(earned, 'badge', 'badges')}</Chip>
          </div>
        </div>
      </section>

      {/* What to do next */}
      <section aria-label="Next match" className={`${card} relative overflow-hidden p-6 sm:p-8`}>
        <div aria-hidden className="pointer-events-none absolute -right-16 -top-16 h-56 w-56 rounded-full bg-brand-50" />
        <div className="relative flex flex-col gap-4">
          <p className="text-xs font-semibold uppercase tracking-widest text-brand-600">Matchday</p>
          <h2 className="text-2xl font-bold tracking-tight sm:text-3xl">
            {stats.matches === 0 ? 'Log your first match' : 'Been to a game?'}
          </h2>
          <p className="max-w-xl text-stone-600">Log it in a few taps. Your map, stats and badges update straight away.</p>
          <div className="flex flex-wrap gap-3">
            <Link href="/log" className="rounded-xl bg-brand-700 px-5 py-3 font-semibold text-white shadow-sm hover:bg-brand-800">
              Log a match
            </Link>
            <Link href="/grounds" className="rounded-xl border border-stone-300 bg-white px-5 py-3 font-semibold text-stone-700 hover:bg-stone-50">
              Plan a ground visit
            </Link>
          </div>
          <dl className="mt-2 flex flex-wrap gap-x-8 gap-y-2 border-t border-stone-100 pt-4 text-sm text-stone-600">
            <div className="flex gap-1.5">
              <dt className="sr-only">Matches in {year}</dt>
              <dd>
                <strong className="text-stone-900">{thisYear?.matches ?? 0}</strong> {thisYear?.matches === 1 ? 'match' : 'matches'} in {year}
              </dd>
            </div>
            <div className="flex gap-1.5">
              <dt className="sr-only">New grounds in {year}</dt>
              <dd>
                <strong className="text-stone-900">{thisYear?.newGrounds ?? 0}</strong> new {thisYear?.newGrounds === 1 ? 'ground' : 'grounds'}
              </dd>
            </div>
            <div className="flex gap-1.5">
              <dt className="sr-only">Wishlist</dt>
              <dd>
                <strong className="text-stone-900">{toVisit.length}</strong> on your wishlist
              </dd>
            </div>
          </dl>
        </div>
      </section>

      {/* Progress to the next badge */}
      <section
        aria-label="Next badge"
        className="flex flex-col gap-4 rounded-2xl bg-gradient-to-r from-brand-900 to-brand-700 p-6 text-white shadow-sm sm:flex-row sm:items-center"
      >
        <span className="inline-flex h-16 w-16 shrink-0 flex-col items-center justify-center rounded-full border-2 border-white/30 bg-white/10">
          <span className="text-2xl font-bold leading-none">{earned}</span>
          <span className="text-[10px] uppercase tracking-wide text-white/70">badges</span>
        </span>
        <div className="flex min-w-0 flex-1 flex-col gap-2">
          {next?.progress ? (
            <>
              <p className="font-semibold">
                <span aria-hidden className="text-amber-300">★</span> Next up: {next.title}
              </p>
              <div
                role="progressbar"
                aria-label={`${next.title} progress`}
                aria-valuemin={0}
                aria-valuemax={next.progress.target}
                aria-valuenow={Math.min(next.progress.current, next.progress.target)}
                className="h-2.5 w-full rounded-full bg-white/15"
              >
                <div
                  className="h-2.5 rounded-full bg-amber-400"
                  style={{ width: `${Math.min(100, Math.round((next.progress.current / next.progress.target) * 100))}%` }}
                />
              </div>
              <p className="flex justify-between text-sm text-white/75">
                <span>{next.description}</span>
                <span>
                  {next.progress.current} of {next.progress.target}
                </span>
              </p>
            </>
          ) : (
            <p className="font-semibold">Every milestone earned. Impressive.</p>
          )}
        </div>
        <Link href="/stats" className="self-start rounded-xl border border-white/30 px-4 py-2 text-sm font-semibold hover:bg-white/10 sm:self-center">
          All badges
        </Link>
      </section>

      {home.team && (
        <Suspense
          fallback={
            <section aria-label="Next fixtures" className={`${card} px-6 py-4 text-sm text-stone-500`}>
              Loading {home.team.name}’s fixtures…
            </section>
          }
        >
          <NextFixtures teamId={home.team.id} teamName={home.team.name} />
        </Suspense>
      )}

      <div className="grid gap-6 lg:grid-cols-3">
        {/* Recent matches */}
        <section aria-label="Recent matches" className={`${card} flex flex-col lg:col-span-2`}>
          <div className="flex items-baseline justify-between border-b border-stone-100 px-6 py-4">
            <h2 className="text-lg font-semibold">Recent matches</h2>
            {stats.matches > 0 && (
              <Link href="/matches" className="text-sm font-medium text-brand-700 hover:underline">
                See all {stats.matches}
              </Link>
            )}
          </div>
          {recent.length === 0 ? (
            <p className="px-6 py-8 text-stone-500">Nothing logged yet. Your matches will show up here.</p>
          ) : (
            <ol className="flex flex-col divide-y divide-stone-100">
              {recent.map((m) => (
                <li key={m.id} className="flex flex-col gap-1 px-6 py-3">
                  <MatchLine match={m} href={`/matches/${m.id}`} />
                  <MatchMarks rating={m.rating} checkedIn={m.checkedIn} />
                </li>
              ))}
            </ol>
          )}
        </section>

        {/* Totals */}
        <section aria-label="Totals" className="flex flex-col gap-3">
          <dl className="grid grid-cols-2 gap-3">
            {[
              { label: stats.matches === 1 ? 'Match' : 'Matches', value: stats.matches },
              { label: stats.grounds === 1 ? 'Ground' : 'Grounds', value: stats.grounds },
              { label: stats.goals === 1 ? 'Goal' : 'Goals', value: stats.goals },
              { label: insights.countries.length === 1 ? 'Country' : 'Countries', value: insights.countries.length },
            ].map((t) => (
              <div key={t.label} className={`${card} p-4`}>
                <dt className="text-xs font-semibold uppercase tracking-wide text-stone-500">{t.label}</dt>
                <dd className="text-3xl font-bold tracking-tight text-brand-900">{t.value}</dd>
              </div>
            ))}
          </dl>
          {anniversaries.length > 0 && (
            <div className="flex flex-col gap-2 rounded-2xl border border-amber-200 bg-amber-50 p-4">
              <h2 className="text-sm font-semibold text-amber-900">On this day</h2>
              {anniversaries.slice(0, 2).map((m) => (
                <div key={m.id} className="flex flex-col">
                  <span className="text-xs text-amber-800">{plural(m.yearsAgo, 'year', 'years')} ago</span>
                  <MatchLine match={m} href={`/matches/${m.id}`} />
                </div>
              ))}
            </div>
          )}
          <Link href="/stats" className="text-sm font-medium text-brand-700 hover:underline">
            More stats →
          </Link>
        </section>
      </div>

      {summary.grounds.length > 0 && (
        <section aria-label="Your map" className={`${card} flex flex-col gap-4 p-6`}>
          <div className="flex items-baseline justify-between">
            <h2 className="text-lg font-semibold">Your map</h2>
            <Link href="/grounds" className="text-sm font-medium text-brand-700 hover:underline">
              All grounds
            </Link>
          </div>
          <GroundMapLazy
            mode={MAP_MODE}
            grounds={summary.grounds.map((g) => ({ id: g.id, name: g.name, latitude: g.latitude, longitude: g.longitude, visits: g.visits }))}
            wishlist={toVisit.map((w) => ({ id: w.groundId, name: w.name, latitude: w.latitude, longitude: w.longitude, visits: 0 }))}
          />
        </section>
      )}

      {stats.matches > 0 && <ChecklistList checklists={summary.checklists} limit={3} />}
    </div>
  );
}

/** The home club's next fixtures from football-data.org. See src/server/fixtures.ts. */
async function NextFixtures({ teamId, teamName }: { teamId: string; teamName: string }) {
  const result = await nextFixtures(getDb(), teamId);
  return (
    <section aria-label="Next fixtures" className={`${card} flex flex-col`}>
      <div className="flex items-baseline justify-between gap-2 border-b border-stone-100 px-6 py-4">
        <h2 className="text-lg font-semibold">{teamName}: next fixtures</h2>
        <Link href="/settings" className="text-sm text-stone-500 hover:underline">
          Change club
        </Link>
      </div>
      {'unavailable' in result ? (
        <p className="px-6 py-4 text-sm text-stone-600">
          Fixtures aren’t available for {teamName}. They come from football-data.org’s free plan, which covers the top European
          leagues and a few others.
        </p>
      ) : 'failed' in result ? (
        <p className="px-6 py-4 text-sm text-stone-600">The fixtures couldn’t be loaded just now. Try again later.</p>
      ) : result.fixtures.length === 0 ? (
        <p className="px-6 py-4 text-sm text-stone-600">No fixtures in the next two months.</p>
      ) : (
        <ol className="flex flex-col divide-y divide-stone-100">
          {result.fixtures.map((f) => (
            <li key={f.id} className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 px-6 py-3">
              <span className="font-medium">
                {f.homeName} v {f.awayName}{' '}
                <span className={`ml-1 rounded-full px-2 py-0.5 text-xs font-semibold ${f.atHome ? 'bg-brand-100 text-brand-800' : 'bg-stone-100 text-stone-600'}`}>
                  {f.atHome ? 'Home' : 'Away'}
                </span>
              </span>
              <span className="text-sm text-stone-500">
                <time dateTime={f.kickoffUtc}>{f.kickoff}</time> · {f.competition}
              </span>
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}
