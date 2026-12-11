import { describe, expect, it } from 'vitest';
import { addDays, dateWindow, isIsoDate, localDateOf, todayUtc } from '@/lib/timezone';
import { attendanceInputSchema, type AttendanceInput } from '@/lib/types';

describe('localDateOf', () => {
  it.each([
    ['2024-03-10T00:30:00Z', 'America/Sao_Paulo', '2024-03-09'],
    ['2024-03-10T00:30:00Z', 'Europe/London', '2024-03-10'],
    ['2024-06-30T23:30:00Z', 'Europe/London', '2024-07-01'], // British Summer Time
    ['2024-12-31T23:30:00Z', 'Europe/London', '2024-12-31'], // GMT
    ['2025-03-01T02:00:00Z', 'America/Los_Angeles', '2025-02-28'],
  ])('%s in %s → %s', (utc, zone, expected) => {
    expect(localDateOf(utc, zone)).toBe(expected);
  });
});

describe('date helpers', () => {
  it('adds days across months, years and leap days', () => {
    expect(addDays('2024-02-28', 1)).toBe('2024-02-29');
    expect(addDays('2024-03-01', -1)).toBe('2024-02-29');
    expect(addDays('2024-12-31', 2)).toBe('2025-01-02');
  });

  it('requests UTC days D−1 to D+1 with an exclusive end', () => {
    expect(dateWindow('2024-03-09')).toEqual({ dateFrom: '2024-03-08', dateTo: '2024-03-11' });
  });

  it('recognises real dates only', () => {
    expect(isIsoDate('2024-02-29')).toBe(true);
    expect(isIsoDate('2023-02-29')).toBe(false);
    expect(isIsoDate('2024-2-1')).toBe(false);
  });

  it('gives today in UTC', () => {
    expect(todayUtc(new Date('2026-12-11T23:59:00-05:00'))).toBe('2026-12-12');
  });
});

describe('attendanceInputSchema', () => {
  const schema = attendanceInputSchema('2026-12-11');
  const valid: AttendanceInput = {
    localDate: '2026-12-05',
    homeTeamId: 'wd-Q18741',
    awayTeamId: 'wd-Q50602',
    groundId: 'wd-Q55074091',
    groundSource: 'home_ground_history',
    status: 'played',
    score: { rt: [1, 2] },
    source: 'manual',
  };
  const issues = (input: AttendanceInput) =>
    schema.safeParse(input).error?.issues.map((i) => i.message) ?? [];

  it('accepts a valid manual entry', () => {
    expect(issues(valid)).toEqual([]);
  });

  it('accepts a played match with no score (unknown)', () => {
    expect(issues({ ...valid, score: null })).toEqual([]);
  });

  it.each<[string, Partial<AttendanceInput>, string]>([
    ['a team playing itself', { awayTeamId: 'wd-Q18741' }, 'A team can’t play itself'],
    ['a score on a postponed match', { status: 'postponed' }, 'Only played or abandoned matches have a score'],
    ['a date two days ahead', { localDate: '2026-12-13' }, 'The date is in the future'],
    ['an approximate month not on the 1st', { datePrecision: 'month', localDate: '2001-03-15' }, 'An approximate month is stored as the 1st'],
    ['an approximate year not on 1 January', { datePrecision: 'year', localDate: '2001-03-01' }, 'An approximate year is stored as 1 January'],
    ['a lookup without a provider ID', { source: 'lookup' }, 'A looked-up match needs its provider ID'],
    ['extra time with no regular-time score', { score: { et: [1, 0] } }, 'Extra time and penalties need a regular-time score'],
  ])('rejects %s', (_, change, message) => {
    expect(issues({ ...valid, ...change })).toContain(message);
  });

  it('allows tomorrow, for time zones ahead of UTC', () => {
    expect(issues({ ...valid, localDate: '2026-12-12' })).toEqual([]);
  });
});
