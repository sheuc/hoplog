import { describe, expect, it } from 'vitest';
import golden from '../golden/edge-cases.json';
import { computeStats, type StatsRow } from '@/lib/stats';

const rows = golden.rows as unknown as (StatsRow & { n: number; note: string; datePrecision?: string })[];

describe('golden edge cases (release criterion 2)', () => {
  it('has at least 30 attendances', () => {
    expect(rows.length).toBeGreaterThanOrEqual(30);
  });

  it('covers every required case', () => {
    const statuses = new Set(rows.map((r) => r.status));
    for (const s of ['pending', 'played', 'abandoned', 'postponed', 'cancelled', 'awarded']) expect(statuses).toContain(s);
    expect(rows.some((r) => r.score?.et && !r.score.pen)).toBe(true); // extra time
    expect(rows.some((r) => r.score?.pen)).toBe(true); // shootout
    expect(rows.some((r) => r.status === 'played' && !r.score)).toBe(true); // unknown score
    expect(rows.some((r) => r.datePrecision && r.datePrecision !== 'day')).toBe(true); // approximate date
    expect(rows.some((r) => r.hidden)).toBe(true);
    for (const word of ['renamed', 'temporary home', 'shared ground']) {
      expect(rows.some((r) => r.note.includes(word))).toBe(true);
    }
  });

  it('matches the hand-worked private totals', () => {
    expect(computeStats(rows, { view: 'private' })).toEqual(golden.expected.private);
  });

  it('matches the hand-worked public totals (hidden matches left out)', () => {
    expect(computeStats(rows, { view: 'public' })).toEqual(golden.expected.public);
  });
});

describe('computeStats', () => {
  it('is all zeros for no rows', () => {
    expect(computeStats([], { view: 'public' })).toEqual({ matches: 0, grounds: 0, goals: 0, pending: 0, unknownScore: 0 });
  });

  it('never counts shootout kicks', () => {
    const row: StatsRow = { status: 'played', groundId: 'g', hidden: false, score: { rt: [0, 0], pen: [10, 9] } };
    expect(computeStats([row], { view: 'private' }).goals).toBe(0);
  });

  it('counts a hidden match in the private view', () => {
    const row: StatsRow = { status: 'played', groundId: 'g', hidden: true, score: { rt: [1, 0] } };
    expect(computeStats([row], { view: 'private' }).matches).toBe(1);
    expect(computeStats([row], { view: 'public' }).matches).toBe(0);
  });
});
