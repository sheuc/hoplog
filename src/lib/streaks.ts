// Matchdays and streaks: the calendar heat map on the stats pages and the
// runs of weeks with a match. Worked out when shown and never stored.
//
// Only matches with an exact date count, under the same rule as the stats
// (played, abandoned or pending). Weeks run Monday to Sunday.

import { counts } from './insights';
import { addDays } from './timezone';
import type { AttendanceStatus, DatePrecision } from './types';

type Row = { localDate: string; datePrecision: DatePrecision; status: AttendanceStatus };

/** Matches per exact date. */
export function matchdays(rows: readonly Row[]): Map<string, number> {
  const days = new Map<string, number>();
  for (const row of rows) {
    if (row.datePrecision !== 'day' || !counts(row)) continue;
    days.set(row.localDate, (days.get(row.localDate) ?? 0) + 1);
  }
  return days;
}

const dayOfWeek = (date: string): number => (new Date(`${date}T00:00:00Z`).getUTCDay() + 6) % 7; // Monday 0

/** The Monday of the week `date` is in. */
export const weekOf = (date: string): string => addDays(date, -dayOfWeek(date));

export type Streak = {
  weeks: number;
  /** The Monday of the first week. */
  from: string;
  /** The Monday of the last week. */
  to: string;
};

export type Streaks = {
  /** The longest run of weeks in a row with a match; the latest one if tied. Null with no matchdays. */
  longest: Streak | null;
  /**
   * The run still going: it includes this week or last week (a run isn't
   * broken until a whole week passes without a match). Null if none.
   */
  current: Streak | null;
};

export function weekStreaks(days: ReadonlyMap<string, number>, today: string): Streaks {
  const weeks = [...new Set([...days.keys()].filter((d) => d <= today).map(weekOf))].sort();
  let longest = null as Streak | null;
  let run = null as Streak | null;
  for (const week of weeks) {
    run = run && addDays(run.to, 7) === week ? { ...run, weeks: run.weeks + 1, to: week } : { weeks: 1, from: week, to: week };
    if (!longest || run.weeks >= longest.weeks) longest = run;
  }
  const thisWeek = weekOf(today);
  const current = run && (run.to === thisWeek || run.to === addDays(thisWeek, -7)) ? run : null;
  return { longest, current };
}

export type CalendarDay = { date: string; matches: number };

/**
 * A year as a grid for the heat map: one column per week (Monday first), each
 * with 7 slots. Slots outside the year are null.
 */
export function yearGrid(year: number, days: ReadonlyMap<string, number>): (CalendarDay | null)[][] {
  const first = `${year}-01-01`;
  const last = `${year}-12-31`;
  const columns: (CalendarDay | null)[][] = [];
  for (let monday = weekOf(first); monday <= last; monday = addDays(monday, 7)) {
    const column: (CalendarDay | null)[] = [];
    for (let i = 0; i < 7; i++) {
      const date = addDays(monday, i);
      column.push(date < first || date > last ? null : { date, matches: days.get(date) ?? 0 });
    }
    columns.push(column);
  }
  return columns;
}

/** The busiest single day (the earliest if tied), or null. */
export function busiestDay(days: ReadonlyMap<string, number>): CalendarDay | null {
  let best: CalendarDay | null = null;
  for (const [date, matches] of days) {
    if (!best || matches > best.matches || (matches === best.matches && date < best.date)) best = { date, matches };
  }
  return best;
}
