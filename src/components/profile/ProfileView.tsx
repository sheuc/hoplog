import Link from 'next/link';
import type { MapMode } from '@/config/app';
import { GroundList } from '@/components/grounds/GroundList';
import { GroundMapLazy } from '@/components/map/GroundMapLazy';
import { MatchMarks } from '@/components/matches/MatchMarks';
import { BadgeGrid, ChecklistList, HighlightTiles, TeamRecords } from '@/components/stats/Insights';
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

/** Stats, map, badges, league progress, grounds, teams and matches. Used by the public profile and demo mode. */
export function ProfileView({ title, subtitle, summary, mapMode, headingLevel = 1 }: Props) {
  const Title = headingLevel === 1 ? 'h1' : 'h2';
  const Section = headingLevel === 1 ? 'h2' : 'h3';
  return (
    <div className="flex flex-col gap-6">
      <header>
        <Title className="text-2xl font-bold">{title}</Title>
        {subtitle && <p className="text-sm text-stone-500">{subtitle}</p>}
      </header>
      <div className="flex flex-col gap-2">
        <StatsSummary stats={summary.stats} />
        {summary.stats.matches > 0 && <HighlightTiles insights={summary.insights} />}
      </div>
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
        <GroundList grounds={summary.grounds} />
      </section>

      {summary.stats.matches > 0 && (
        <>
          <BadgeGrid badges={summary.badges} as={Section} earnedOnly />
          <ChecklistList checklists={summary.checklists} as={Section} limit={6} />
          <TeamRecords insights={summary.insights} as={Section} />
        </>
      )}

      <section aria-label="Matches" className="flex flex-col gap-2">
        <Section className="text-lg font-semibold">Matches</Section>
        {summary.matches.length === 0 ? (
          <p className="text-sm text-stone-500">No matches yet.</p>
        ) : (
          <ol className="flex flex-col divide-y divide-stone-200 rounded-xl border border-stone-200 bg-white shadow-sm">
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
                <MatchMarks rating={m.rating} checkedIn={m.checkedIn} />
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
