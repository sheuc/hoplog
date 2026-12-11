// The insight sections: highlight tiles, badges, league checklists, team
// records, breakdowns and records. Server-safe (no hooks), so the stats page,
// the public profile and demo mode all render them.

import Link from 'next/link';
import type { ReactNode } from 'react';
import { visibleBadges, type Badge } from '@/lib/badges';
import type { Checklist } from '@/lib/checklists';
import { countryName, formatKm, formatMatchDate, formatResult } from '@/lib/format';
import type { Insights, MatchRef } from '@/lib/insights';

type Heading = 'h2' | 'h3';

const card = 'rounded-xl border border-stone-200 bg-white shadow-sm';

function Section({ label, as: H, children, aside }: { label: string; as: Heading; children: ReactNode; aside?: ReactNode }) {
  return (
    <section aria-label={label} className="flex flex-col gap-2">
      <div className="flex items-baseline justify-between gap-2">
        <H className="text-lg font-semibold">{label}</H>
        {aside}
      </div>
      {children}
    </section>
  );
}

/** Countries, teams, goals a match, and (private only) distance. */
export function HighlightTiles({ insights }: { insights: Insights }) {
  const items: { label: string; value: string }[] = [
    { label: insights.countries.length === 1 ? 'country' : 'countries', value: String(insights.countries.length) },
    { label: insights.teams.length === 1 ? 'team seen' : 'teams seen', value: String(insights.teams.length) },
    { label: 'goals a match', value: insights.averageGoals === null ? '–' : insights.averageGoals.toFixed(1) },
  ];
  if (insights.distance) items.push({ label: 'travelled', value: formatKm(insights.distance.roundTripKm) });
  return (
    <dl aria-label="Highlights" className={`grid gap-2 ${items.length === 4 ? 'grid-cols-2 sm:grid-cols-4' : 'grid-cols-3'}`}>
      {items.map((item) => (
        <div key={item.label} className={`${card} p-4`}>
          <dt className="text-xs font-semibold uppercase tracking-wide text-stone-500">{item.label}</dt>
          <dd className="text-2xl font-bold tracking-tight text-brand-900">{item.value}</dd>
        </div>
      ))}
    </dl>
  );
}

function BadgeDateText({ badge }: { badge: Badge }) {
  if (badge.earned) return <>{formatMatchDate(badge.earned.on, badge.earned.precision)}</>;
  if (badge.progress) return <>{Math.min(badge.progress.current, badge.progress.target)} of {badge.progress.target}</>;
  return <>Not yet</>;
}

/** Earned badges in colour; the next milestone of each kind and the unearned one-offs greyed out. */
export function BadgeGrid({ badges, as = 'h2', earnedOnly = false }: { badges: readonly Badge[]; as?: Heading; earnedOnly?: boolean }) {
  const shown = earnedOnly ? badges.filter((b) => b.earned) : visibleBadges(badges);
  const earned = badges.filter((b) => b.earned).length;
  return (
    <Section label="Badges" as={as} aside={<span className="text-sm text-stone-500">{earned} earned</span>}>
      {shown.length === 0 ? (
        <p className="text-sm text-stone-500">No badges yet.</p>
      ) : (
        <ul className="grid grid-cols-2 gap-2 sm:grid-cols-3">
          {shown.map((b) => (
            <li
              key={b.id}
              className={`${card} flex flex-col gap-0.5 p-3 ${b.earned ? 'border-l-4 border-amber-500' : 'opacity-60'}`}
              aria-label={`${b.title}${b.earned ? ', earned' : ', not earned yet'}`}
            >
              <span className="font-medium">{b.title}</span>
              <span className="text-xs text-stone-600">{b.description}</span>
              <span className="text-xs text-stone-500">
                <BadgeDateText badge={b} />
              </span>
              {!b.earned && b.progress && (
                <Progress value={b.progress.current} max={b.progress.target} label={`${b.title} progress`} />
              )}
            </li>
          ))}
        </ul>
      )}
    </Section>
  );
}

function Progress({ value, max, label }: { value: number; max: number; label: string }) {
  const pct = max === 0 ? 0 : Math.min(100, Math.round((value / max) * 100));
  return (
    <div role="progressbar" aria-label={label} aria-valuemin={0} aria-valuemax={max} aria-valuenow={Math.min(value, max)} className="h-1.5 w-full rounded bg-stone-200">
      <div className="h-1.5 rounded bg-brand-600" style={{ width: `${pct}%` }} />
    </div>
  );
}

/**
 * League ground checklists, each folded open to its grounds. With `limit`
 * (the profile), only leagues with at least one visit, at most `limit` of them.
 */
export function ChecklistList({ checklists, as = 'h2', limit }: { checklists: readonly Checklist[]; as?: Heading; limit?: number }) {
  const started = checklists.filter((c) => c.visited > 0);
  const shown = limit === undefined ? checklists : started.slice(0, limit);
  if (shown.length === 0 && limit !== undefined) return null;
  return (
    <Section label="Leagues" as={as} aside={<span className="text-sm text-stone-500">Current clubs’ grounds</span>}>
      {checklists.length === 0 ? (
        <p className="text-sm text-stone-500">No league lists in the catalog.</p>
      ) : (
        <ul className="flex flex-col gap-2">
          {shown.map((c) => (
            <li key={c.competitionId} className={card}>
              <details className="group">
                <summary className="flex cursor-pointer flex-col gap-1 px-4 py-3">
                  <span className="flex items-baseline justify-between gap-2">
                    <span className="font-medium">
                      {c.name} <span className="text-xs font-normal text-stone-500">{c.season}</span>
                    </span>
                    <span className="text-sm text-stone-600">
                      {c.visited}/{c.total}
                      {c.completedOn && <span className="ml-1 text-brand-700">✓ complete</span>}
                    </span>
                  </span>
                  <Progress value={c.visited} max={c.total} label={`${c.name} grounds visited`} />
                </summary>
                <ul className="flex flex-col divide-y divide-stone-100 border-t border-stone-100 px-4 text-sm">
                  {c.grounds.map((g) => (
                    <li key={g.groundId} className="flex items-baseline justify-between gap-2 py-1.5">
                      <span>
                        <span aria-hidden className={g.firstVisit ? 'text-brand-600' : 'text-stone-300'}>
                          {g.firstVisit ? '✓' : '○'}
                        </span>{' '}
                        <span className={g.firstVisit ? 'font-medium' : ''}>{g.name}</span>{' '}
                        <span className="text-xs text-stone-500">{g.teams.join(', ')}</span>
                      </span>
                      <span className="shrink-0 text-xs text-stone-500">
                        {g.firstVisit ? `first ${formatMatchDate(g.firstVisit.on, g.firstVisit.precision)}` : 'not yet'}
                      </span>
                    </li>
                  ))}
                  {c.teamsWithoutGround.length > 0 && (
                    <li className="py-1.5 text-xs text-stone-500">
                      Not counted (no ground in the catalog yet): {c.teamsWithoutGround.join(', ')}
                    </li>
                  )}
                </ul>
              </details>
            </li>
          ))}
        </ul>
      )}
    </Section>
  );
}

/** Teams seen, with their record in the matches you saw. */
export function TeamRecords({ insights, as = 'h2', limit = 10 }: { insights: Insights; as?: Heading; limit?: number }) {
  const { teams } = insights;
  if (teams.length === 0) return null;
  const row = (t: Insights['teams'][number]) => (
    <tr key={t.teamId} className="border-t border-stone-100">
      <th scope="row" className="px-3 py-1.5 text-left font-medium">
        {t.name}
      </th>
      <td className="px-2 text-center">{t.matches}</td>
      <td className="px-2 text-center">{t.won}</td>
      <td className="px-2 text-center">{t.drawn}</td>
      <td className="px-2 text-center">{t.lost}</td>
      <td className="px-2 text-center text-stone-600">
        {t.goalsFor}–{t.goalsAgainst}
      </td>
    </tr>
  );
  const head = (
    <thead className="text-xs uppercase text-stone-500">
      <tr>
        <th scope="col" className="px-3 py-1.5 text-left">Team</th>
        <th scope="col" className="px-2" title="Matches seen">Seen</th>
        <th scope="col" className="px-2" title="Won">W</th>
        <th scope="col" className="px-2" title="Drawn">D</th>
        <th scope="col" className="px-2" title="Lost">L</th>
        <th scope="col" className="px-2" title="Goals for and against">Goals</th>
      </tr>
    </thead>
  );
  return (
    <Section label="Teams seen" as={as} aside={<span className="text-sm text-stone-500">Record in the matches you saw</span>}>
      <div className={`${card} overflow-x-auto`}>
        <table className="w-full text-sm">
          {head}
          <tbody>{teams.slice(0, limit).map(row)}</tbody>
        </table>
        {teams.length > limit && (
          <details className="border-t border-stone-100">
            <summary className="cursor-pointer px-3 py-2 text-sm text-brand-700">All {teams.length} teams</summary>
            <table className="w-full text-sm">
              {head}
              <tbody>{teams.slice(limit).map(row)}</tbody>
            </table>
          </details>
        )}
      </div>
      <p className="text-xs text-stone-500">Results count extra time; a penalty shootout counts as a draw.</p>
    </Section>
  );
}

function CountList({ items }: { items: { key: string; label: ReactNode; value: ReactNode }[] }) {
  return (
    <ul className={`${card} flex flex-col divide-y divide-stone-100 text-sm`}>
      {items.map((i) => (
        <li key={i.key} className="flex items-baseline justify-between gap-2 px-4 py-1.5">
          <span>{i.label}</span>
          <span className="text-stone-600">{i.value}</span>
        </li>
      ))}
    </ul>
  );
}

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

export function Breakdowns({ insights, as = 'h2', yearHref }: { insights: Insights; as?: Heading; yearHref?: (year: number) => string }) {
  if (insights.countries.length === 0) return null;
  return (
    <div className="grid gap-6 sm:grid-cols-2">
      <Section label="Countries" as={as}>
        <CountList
          items={insights.countries.map((c) => ({
            key: c.countryCode,
            label: countryName(c.countryCode),
            value: `${plural(c.matches, 'match', 'matches')} · ${plural(c.grounds, 'ground', 'grounds')}`,
          }))}
        />
      </Section>
      <Section label="Competitions" as={as}>
        <CountList items={insights.competitions.map((c) => ({ key: c.competitionId ?? '', label: c.name, value: plural(c.matches, 'match', 'matches') }))} />
      </Section>
      <Section label="By year" as={as}>
        <CountList
          items={insights.years.map((y) => ({
            key: String(y.year),
            label: yearHref ? (
              <Link className="text-brand-700 underline" href={yearHref(y.year)}>
                {y.year}
              </Link>
            ) : (
              y.year
            ),
            value: `${plural(y.matches, 'match', 'matches')} · ${y.newGrounds} new ${y.newGrounds === 1 ? 'ground' : 'grounds'} · ${plural(y.goals, 'goal', 'goals')}`,
          }))}
        />
      </Section>
      <Section label="Results" as={as}>
        <CountList
          items={[
            { key: 'home', label: 'Home wins', value: insights.results.homeWins },
            { key: 'draw', label: 'Draws', value: insights.results.draws },
            { key: 'away', label: 'Away wins', value: insights.results.awayWins },
            { key: 'goalless', label: '0–0s', value: insights.goalless },
          ]}
        />
      </Section>
    </div>
  );
}

export function MatchLine({ match, href }: { match: MatchRef; href?: string }) {
  const title = `${match.homeTeamName} v ${match.awayTeamName}`;
  return (
    <span className="flex flex-col">
      <span>
        {href ? (
          <Link href={href} className="font-medium hover:underline">
            {title}
          </Link>
        ) : (
          <span className="font-medium">{title}</span>
        )}{' '}
        <span className="text-stone-700">{formatResult(match.status, match.score)}</span>
      </span>
      <span className="text-xs text-stone-500">
        {formatMatchDate(match.localDate, match.datePrecision)} · {match.groundName}
      </span>
    </span>
  );
}

/** Biggest win, most goals, best rated, most visited, furthest from home. */
export function Records({ insights, as = 'h2', matchHref }: { insights: Insights; as?: Heading; matchHref?: (id: string) => string }) {
  const items: { key: string; label: string; body: ReactNode }[] = [];
  const line = (m: MatchRef) => <MatchLine match={m} href={matchHref?.(m.id)} />;
  if (insights.biggestWin) items.push({ key: 'win', label: 'Biggest win', body: line(insights.biggestWin) });
  if (insights.highestScoring) items.push({ key: 'goals', label: 'Most goals', body: line(insights.highestScoring) });
  if (insights.topRated) items.push({ key: 'rated', label: `Best rated (${insights.topRated.rating}★)`, body: line(insights.topRated) });
  if (insights.mostVisited) {
    items.push({ key: 'ground', label: 'Most visited', body: `${insights.mostVisited.name}, ${plural(insights.mostVisited.visits, 'visit', 'visits')}` });
  }
  if (insights.distance) {
    items.push({ key: 'far', label: 'Furthest from home', body: `${insights.distance.furthest.name}, ${formatKm(insights.distance.furthest.km)}` });
  }
  if (insights.averageRating !== null) {
    items.push({ key: 'avg', label: 'Average rating', body: `${insights.averageRating}★ over ${plural(insights.rated, 'match', 'matches')}` });
  }
  if (insights.checkedIn > 0) items.push({ key: 'checked', label: 'Checked in', body: plural(insights.checkedIn, 'match', 'matches') });
  if (items.length === 0) return null;
  return (
    <Section label="Records" as={as}>
      <dl className={`${card} flex flex-col divide-y divide-stone-100`}>
        {items.map((i) => (
          <div key={i.key} className="flex flex-col gap-0.5 px-4 py-2 sm:flex-row sm:gap-4">
            <dt className="w-40 shrink-0 text-sm text-stone-500">{i.label}</dt>
            <dd className="text-sm">{i.body}</dd>
          </div>
        ))}
      </dl>
    </Section>
  );
}
