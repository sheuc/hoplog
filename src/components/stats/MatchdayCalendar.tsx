// The matchday heat map (a year of days, a column per week) and the streak
// tiles. Server-rendered SVG: no script needed to read it.

import { formatMatchDate } from '@/lib/format';
import { addDays } from '@/lib/timezone';
import { yearGrid, type Streak, type Streaks } from '@/lib/streaks';

const CELL = 11;
const GAP = 3;
const STEP = CELL + GAP;
const LEFT = 28; // room for the weekday labels
const TOP = 16; // room for the month labels
const SHADES = ['#f5f5f4', '#c0d1ff', '#6287f8', '#2137ae'] as const; // stone-100, brand-200, brand-400, brand-700
const shade = (matches: number) => SHADES[Math.min(matches, 3)]!;
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

export function MatchdayCalendar({ year, days }: { year: number; days: ReadonlyMap<string, number> }) {
  const grid = yearGrid(year, days);
  const inYear = [...days].filter(([date]) => date.startsWith(`${year}-`));
  const matchdayCount = inYear.length;
  const matchCount = inYear.reduce((sum, [, n]) => sum + n, 0);
  const width = LEFT + grid.length * STEP;
  const height = TOP + 7 * STEP;

  // A month label over the first column that holds the month's 1st.
  const monthLabels = grid.flatMap((column, x) => {
    const first = column.find((d) => d?.date.endsWith('-01'));
    return first ? [{ x, label: MONTHS[Number(first.date.slice(5, 7)) - 1]! }] : [];
  });

  return (
    <figure className="flex flex-col gap-2">
      <div className="overflow-x-auto">
        <svg
          viewBox={`0 0 ${width} ${height}`}
          className="min-w-[640px]"
          role="img"
          aria-label={`Matchdays in ${year}: ${plural(matchdayCount, 'day', 'days')} with ${plural(matchCount, 'match', 'matches')}`}
        >
          {monthLabels.map(({ x, label }) => (
            <text key={label} x={LEFT + x * STEP} y={10} fontSize={9} fill="#78716c">
              {label}
            </text>
          ))}
          {['Mon', 'Wed', 'Fri'].map((label, i) => (
            <text key={label} x={0} y={TOP + i * 2 * STEP + CELL - 2} fontSize={9} fill="#78716c">
              {label}
            </text>
          ))}
          {grid.map((column, x) =>
            column.map((day, y) =>
              day ? (
                <rect key={day.date} x={LEFT + x * STEP} y={TOP + y * STEP} width={CELL} height={CELL} rx={2} fill={shade(day.matches)}>
                  <title>
                    {formatMatchDate(day.date, 'day')}: {day.matches === 0 ? 'no matches' : plural(day.matches, 'match', 'matches')}
                  </title>
                </rect>
              ) : null,
            ),
          )}
        </svg>
      </div>
      <figcaption className="flex flex-wrap items-center justify-between gap-2 text-xs text-stone-500">
        <span>
          {plural(matchdayCount, 'matchday', 'matchdays')} in {year}. Matches with only a month or year aren’t shown.
        </span>
        <span className="flex items-center gap-1" aria-hidden>
          Fewer
          {SHADES.map((colour) => (
            <span key={colour} className="inline-block h-2.5 w-2.5 rounded-sm" style={{ backgroundColor: colour }} />
          ))}
          More
        </span>
      </figcaption>
    </figure>
  );
}

const span = (s: Streak) => `${formatMatchDate(s.from, 'day')} to ${formatMatchDate(addDays(s.to, 6), 'day')}`;

export function StreakTiles({ streaks }: { streaks: Streaks }) {
  const tile = 'flex flex-col gap-1 rounded-xl border border-stone-200 bg-white p-4 shadow-sm';
  const label = 'text-xs font-semibold uppercase tracking-wide text-stone-500';
  const value = 'text-2xl font-bold tracking-tight text-brand-900';
  return (
    <dl className="grid grid-cols-1 gap-3 sm:grid-cols-2">
      <div className={tile}>
        <dt className={label}>Longest streak</dt>
        <dd className={value}>{streaks.longest ? plural(streaks.longest.weeks, 'week', 'weeks') : '—'}</dd>
        <dd className="text-xs text-stone-500">{streaks.longest ? span(streaks.longest) : 'Weeks in a row with a match.'}</dd>
      </div>
      <div className={tile}>
        <dt className={label}>Current streak</dt>
        <dd className={value}>{streaks.current ? plural(streaks.current.weeks, 'week', 'weeks') : 'None'}</dd>
        <dd className="text-xs text-stone-500">
          {streaks.current ? `Since ${formatMatchDate(streaks.current.from, 'day')}` : 'A match this week starts a new one.'}
        </dd>
      </div>
    </dl>
  );
}
