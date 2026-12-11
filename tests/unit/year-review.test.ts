import { describe, expect, it } from 'vitest';
import { computeBadges } from '@/lib/badges';
import { closeEnoughToCheckIn, kmBetween, roundHome } from '@/lib/geo';
import { countryName } from '@/lib/format';
import { monthName, yearReview } from '@/lib/year-review';
import { insightRow } from '../helpers/rows';

describe('yearReview', () => {
  const rows = [
    insightRow({ id: 'before', localDate: '2023-06-01', groundId: 'emirates' }),
    insightRow({ id: 'first', localDate: '2024-02-10', groundId: 'emirates', score: { rt: [1, 1] } }),
    insightRow({ id: 'big', localDate: '2024-03-02', groundId: 'anfield', groundName: 'Anfield', score: { rt: [5, 0] } }),
    insightRow({ id: 'march', localDate: '2024-03-20', groundId: 'anfield', groundName: 'Anfield', rating: 5 }),
    insightRow({ id: 'approx', localDate: '2024-01-01', datePrecision: 'year', groundId: 'old', groundName: 'Old Ground' }),
    insightRow({ id: 'after', localDate: '2025-01-01' }),
  ];

  it('covers only that year, and counts grounds new that year', () => {
    const review = yearReview(rows, 2024, computeBadges(rows))!;
    expect(review.matches).toBe(4);
    expect(review.grounds).toBe(3);
    expect(review.newGrounds.map((g) => g.groundId)).toEqual(['old', 'anfield']); // the Emirates was 2023
    expect(review.goals).toBe(2 + 5 + 1 + 1);
    expect(review.first?.id).toBe('first'); // the year-only match has no place in the order
    expect(review.last?.id).toBe('march');
    expect(review.busiestMonth).toEqual({ month: 3, matches: 2 });
    expect(review.biggestWin?.id).toBe('big');
    expect(review.topRated?.id).toBe('march');
    expect(review.topGround).toEqual({ name: 'Anfield', visits: 2 });
    expect(review.badges.every((b) => b.earned?.on.startsWith('2024-'))).toBe(true);
  });

  it('is null for a year with nothing counted', () => {
    expect(yearReview(rows, 2010, [])).toBeNull();
  });

  it('names months', () => {
    expect(monthName(3)).toBe('March');
  });
});

describe('geo', () => {
  const wembley = { latitude: 51.556, longitude: -0.2796 };

  it('checks in within 1.5 km, allowing for reported accuracy up to 1 km', () => {
    expect(closeEnoughToCheckIn({ latitude: 51.5605, longitude: -0.2796 }, wembley)).toBe(true); // 0.5 km
    const threeKm = { latitude: 51.583, longitude: -0.2796 };
    expect(kmBetween(threeKm, wembley)).toBeCloseTo(3, 0);
    expect(closeEnoughToCheckIn(threeKm, wembley)).toBe(false);
    const twoKm = { latitude: 51.574, longitude: -0.2796 };
    expect(closeEnoughToCheckIn(twoKm, wembley)).toBe(false);
    expect(closeEnoughToCheckIn({ ...twoKm, accuracyMetres: 800 }, wembley)).toBe(true);
    expect(closeEnoughToCheckIn({ ...threeKm, accuracyMetres: 50_000 }, wembley)).toBe(false); // slack capped at 1 km
  });

  it('rounds a home location to about 1 km', () => {
    expect(roundHome(51.50735)).toBe(51.51);
    expect(roundHome(-0.12776)).toBe(-0.13);
  });
});

describe('countryName', () => {
  it('names UK nations and ISO countries, and falls back to the code', () => {
    expect(countryName('GB-ENG')).toBe('England');
    expect(countryName('ES')).toBe('Spain');
    expect(countryName('XX-YYY')).toBe('XX-YYY');
  });
});
