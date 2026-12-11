import { describe, expect, it } from 'vitest';
import { computeBadges, earnedBadges, visibleBadges } from '@/lib/badges';
import type { Checklist } from '@/lib/checklists';
import { insightRow } from '../helpers/rows';

const badge = (badges: ReturnType<typeof computeBadges>, id: string) => badges.find((b) => b.id === id)!;

describe('computeBadges', () => {
  it('earns nothing with no matches, and shows progress towards the first milestones', () => {
    const badges = computeBadges([]);
    expect(earnedBadges(badges)).toEqual([]);
    expect(badge(badges, 'matches-1').progress).toEqual({ current: 0, target: 1 });
  });

  it('dates a milestone by the match that reached it', () => {
    const rows = Array.from({ length: 10 }, (_, i) => insightRow({ localDate: `2024-01-${String(i + 1).padStart(2, '0')}` }));
    const badges = computeBadges(rows.toReversed()); // order of input doesn't matter
    expect(badge(badges, 'matches-1').earned).toEqual({ on: '2024-01-01', precision: 'day' });
    expect(badge(badges, 'matches-10').earned).toEqual({ on: '2024-01-10', precision: 'day' });
    expect(badge(badges, 'matches-25').earned).toBeNull();
    expect(badge(badges, 'matches-25').progress).toEqual({ current: 10, target: 25 });
    expect(badge(badges, 'regular').earned).toEqual({ on: '2024-01-10', precision: 'day' });
  });

  it('keeps an approximate date’s precision', () => {
    const badges = computeBadges([insightRow({ localDate: '2015-01-01', datePrecision: 'year' })]);
    expect(badge(badges, 'matches-1').earned).toEqual({ on: '2015-01-01', precision: 'year' });
  });

  it('does not count matches that weren’t played', () => {
    expect(earnedBadges(computeBadges([insightRow({ status: 'postponed', score: null })]))).toEqual([]);
  });

  it('earns the one-offs from the score', () => {
    const badges = computeBadges([
      insightRow({ localDate: '2024-01-01', score: { rt: [4, 3] } }),
      insightRow({ localDate: '2024-01-02', score: { rt: [0, 0] } }),
      insightRow({ localDate: '2024-01-03', score: { rt: [1, 1], et: [0, 0], pen: [4, 3] } }),
      insightRow({ localDate: '2024-01-04', status: 'abandoned', score: { rt: [0, 0] } }),
    ]);
    expect(badge(badges, 'goal-fest').earned?.on).toBe('2024-01-01');
    expect(badge(badges, 'goalless').earned?.on).toBe('2024-01-02');
    expect(badge(badges, 'extra-time').earned?.on).toBe('2024-01-03');
    expect(badge(badges, 'shootout').earned?.on).toBe('2024-01-03');
    expect(badge(badges, 'abandoned').earned?.on).toBe('2024-01-04');
  });

  it('needs exact dates for a double header', () => {
    expect(badge(computeBadges([insightRow({ localDate: '2024-05-01' }), insightRow({ localDate: '2024-05-01' })]), 'double-header').earned).not.toBeNull();
    const approximate = [
      insightRow({ localDate: '2024-05-01', datePrecision: 'month' }),
      insightRow({ localDate: '2024-05-01', datePrecision: 'month' }),
    ];
    expect(badge(computeBadges(approximate), 'double-header').earned).toBeNull();
  });

  it('earns Globetrotter for 3 countries in one calendar year, not across years', () => {
    const at = (countryCode: string, localDate: string) =>
      insightRow({ localDate, groundId: countryCode, ground: { city: null, countryCode, latitude: 0, longitude: 0 } });
    expect(badge(computeBadges([at('ES', '2023-12-01'), at('FR', '2024-01-01'), at('DE', '2024-02-01')]), 'globetrotter').earned).toBeNull();
    expect(badge(computeBadges([at('ES', '2024-01-01'), at('FR', '2024-02-01'), at('DE', '2024-03-01')]), 'globetrotter').earned?.on).toBe('2024-03-01');
  });

  it('counts goals after extra time but never shootout kicks', () => {
    const rows = Array.from({ length: 10 }, () => insightRow({ score: { rt: [2, 2], et: [1, 0], pen: [5, 4] } }));
    const badges = computeBadges(rows);
    expect(badge(badges, 'goals-50').earned).not.toBeNull(); // 10 × 5 goals
    expect(badge(badges, 'goals-100').progress).toEqual({ current: 50, target: 100 });
  });

  it('earns Checked in and Full set', () => {
    const complete = { completedOn: { on: '2024-02-02', precision: 'day' } } as Checklist;
    const partial = { completedOn: null } as Checklist;
    const badges = computeBadges([insightRow({ checkedIn: true })], [partial, complete]);
    expect(badge(badges, 'checked-in').earned).not.toBeNull();
    expect(badge(badges, 'league-complete').earned).toEqual({ on: '2024-02-02', precision: 'day' });
  });
});

describe('visibleBadges', () => {
  it('shows earned badges, the next step of each ladder, and the unearned one-offs', () => {
    const shown = visibleBadges(computeBadges([insightRow()])).map((b) => b.id);
    expect(shown).toContain('matches-1');
    expect(shown).toContain('matches-10');
    expect(shown).not.toContain('matches-25');
    expect(shown).toContain('grounds-5');
    expect(shown).not.toContain('grounds-10');
    expect(shown).toContain('shootout');
  });
});
