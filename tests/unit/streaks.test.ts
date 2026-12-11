import { describe, expect, it } from 'vitest';
import { busiestDay, matchdays, weekOf, weekStreaks, yearGrid } from '@/lib/streaks';
import type { AttendanceStatus, DatePrecision } from '@/lib/types';

const row = (localDate: string, status: AttendanceStatus = 'played', datePrecision: DatePrecision = 'day') => ({ localDate, status, datePrecision });
const days = (...dates: string[]) => new Map(dates.map((d) => [d, 1]));

describe('matchdays', () => {
  it('counts counted matches with an exact date, per day', () => {
    const result = matchdays([
      row('2024-03-09'),
      row('2024-03-09', 'pending'),
      row('2024-03-10', 'postponed'),
      row('2024-03-01', 'played', 'month'),
      row('2024-03-11', 'abandoned'),
    ]);
    expect([...result]).toEqual([
      ['2024-03-09', 2],
      ['2024-03-11', 1],
    ]);
  });
});

describe('weekOf', () => {
  it('is the Monday of the week, Sunday included', () => {
    expect(weekOf('2024-03-11')).toBe('2024-03-11'); // a Monday
    expect(weekOf('2024-03-17')).toBe('2024-03-11'); // the Sunday after
    expect(weekOf('2024-03-10')).toBe('2024-03-04');
    expect(weekOf('2025-01-01')).toBe('2024-12-30'); // across the new year
  });
});

describe('weekStreaks', () => {
  it('finds the longest run of weeks in a row with a match', () => {
    const result = weekStreaks(days('2024-01-06', '2024-01-13', '2024-01-14', '2024-01-20', '2024-02-10', '2024-02-17'), '2024-06-01');
    expect(result.longest).toEqual({ weeks: 3, from: '2024-01-01', to: '2024-01-15' });
    expect(result.current).toBeNull();
  });

  it('prefers the latest run when two are as long', () => {
    expect(weekStreaks(days('2024-01-06', '2024-03-02'), '2024-06-01').longest).toEqual({ weeks: 1, from: '2024-02-26', to: '2024-02-26' });
  });

  it('keeps the current run going through a week not yet over, and ignores future dates', () => {
    const today = '2024-03-20'; // a Wednesday; the last match was the Saturday before
    const result = weekStreaks(days('2024-03-09', '2024-03-16', '2024-03-30'), today);
    expect(result.current).toEqual({ weeks: 2, from: '2024-03-04', to: '2024-03-11' });
    expect(weekStreaks(days('2024-03-02'), today).current).toBeNull(); // two weeks ago: broken
  });

  it('is empty with no matchdays', () => {
    expect(weekStreaks(new Map(), '2024-01-01')).toEqual({ longest: null, current: null });
  });
});

describe('yearGrid', () => {
  it('has a column per week from the Monday before 1 January, with days outside the year left empty', () => {
    const grid = yearGrid(2024, days('2024-01-01', '2024-12-31'));
    expect(grid).toHaveLength(53);
    expect(grid[0]![0]).toEqual({ date: '2024-01-01', matches: 1 }); // 2024 starts on a Monday
    expect(grid.at(-1)!.filter(Boolean)).toEqual([{ date: '2024-12-30', matches: 0 }, { date: '2024-12-31', matches: 1 }]);
    expect(grid.flat().filter(Boolean)).toHaveLength(366);
  });

  it('pads the first week when the year starts mid-week', () => {
    const grid = yearGrid(2025, new Map());
    expect(grid[0]!.slice(0, 2)).toEqual([null, null]); // Mon 30 Dec, Tue 31 Dec
    expect(grid[0]![2]).toEqual({ date: '2025-01-01', matches: 0 });
  });
});

describe('busiestDay', () => {
  it('is the day with the most matches, the earliest if tied', () => {
    expect(busiestDay(new Map([['2024-03-09', 2], ['2024-01-01', 2], ['2024-02-02', 1]]))).toEqual({ date: '2024-01-01', matches: 2 });
    expect(busiestDay(new Map())).toBeNull();
  });
});
