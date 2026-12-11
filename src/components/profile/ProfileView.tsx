import Link from 'next/link';
import type { MapMode } from '@/config/app';
import { GroundMapLazy } from '@/components/map/GroundMapLazy';
import { StatsSummary } from '@/components/stats/StatsSummary';
import { formatMatchDate, formatResult } from '@/lib/format';
import type { ProfileSummary } from '@/lib/profile';

type Props = {
  title: string;
  subtitle?: string;
  summary: ProfileSummary;
  mapMode: MapMode;
  /** 1 on the public profile; 2 when the page has its own h1 (demo mode). */
  headingLevel?: 1 | 2;
};

/** Stats, map, grounds and matches. Used by the public profile and demo mode. */
export function ProfileView({ title, subtitle, summary, mapMode, headingLevel = 1 }: Props) {
  const Title = headingLevel === 1 ? 'h1' : 'h2';
  const Section = headingLevel === 1 ? 'h2' : 'h3';
  return (
    <div className="flex flex-col gap-6">
      <header>
        <Title className="text-2xl font-bold">{title}</Title>
        {subtitle && <p className="text-sm text-stone-500">{subtitle}</p>}
      </header>
      <StatsSummary stats={summary.stats} />
      <GroundMapLazy
        mode={mapMode}
        grounds={summary.grounds.map((g) => ({
          id: g.id,
          name: g.name,
          latitude: g.latitude,
          longitude: g.longitude,
          visits: g.visits,
        }))}
      />

      <section aria-label="Grounds" className="flex flex-col gap-2">
        <Section className="text-lg font-semibold">Grounds</Section>
        {summary.grounds.length === 0 ? (
          <p className="text-sm text-stone-500">No grounds yet.</p>
        ) : (
          <ol className="flex flex-col divide-y divide-stone-200 rounded-md bg-white shadow-sm">
            {summary.grounds.map((g) => (
              <li key={g.id} className="flex items-baseline justify-between gap-2 px-4 py-2">
                <span>
                  <span className="font-medium">{g.name}</span>{' '}
                  <span className="text-sm text-stone-500">
                    {g.city ? `${g.city}, ` : ''}
                    {g.countryCode}
                  </span>
                </span>
                <span className="text-right text-xs text-stone-500">
                  {g.visits} {g.visits === 1 ? 'visit' : 'visits'} · first {formatMatchDate(g.firstVisit, g.firstVisitPrecision)}
                </span>
              </li>
            ))}
          </ol>
        )}
      </section>

      <section aria-label="Matches" className="flex flex-col gap-2">
        <Section className="text-lg font-semibold">Matches</Section>
        {summary.matches.length === 0 ? (
          <p className="text-sm text-stone-500">No matches yet.</p>
        ) : (
          <ol className="flex flex-col divide-y divide-stone-200 rounded-md bg-white shadow-sm">
            {summary.matches.map((m) => (
              <li key={m.id} className="flex flex-col px-4 py-2">
                <span className="text-xs text-stone-500">
                  {formatMatchDate(m.localDate, m.datePrecision)}
                  {m.competitionName && ` · ${m.competitionName}`}
                  {m.stageLabel && ` · ${m.stageLabel}`}
                </span>
                <span>
                  <span className="font-medium">
                    {m.homeTeamName} v {m.awayTeamName}
                  </span>{' '}
                  {formatResult(m.status, m.score)}
                </span>
                <span className="text-sm text-stone-500">{m.groundName}</span>
              </li>
            ))}
          </ol>
        )}
      </section>

      <footer className="text-xs text-stone-500">
        Football data provided by the Football-Data.org API. <Link href="/sources" className="underline">Sources</Link>
      </footer>
    </div>
  );
}
