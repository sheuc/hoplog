import { describe, expect, it } from 'vitest';
import { collectionProgress, sortProgress, type Collection, type FirstVisit } from '@/lib/collections';

const ground = (id: string) => ({ groundId: id, name: id, city: null, countryCode: 'GB-ENG', latitude: 51, longitude: 0 });
const list = (overrides: Partial<Collection> = {}): Collection => ({ id: 'l1', name: 'London', deadline: null, grounds: [ground('a'), ground('b')], ...overrides });
const visits = (entries: [string, string][]) => new Map<string, FirstVisit>(entries.map(([id, on]) => [id, { on, precision: 'day' }]));
const TODAY = '2026-06-01';

describe('collectionProgress', () => {
  it('ticks off grounds visited in the log', () => {
    const p = collectionProgress(list(), visits([['a', '2025-01-01']]), TODAY);
    expect([p.visited, p.total, p.completedOn]).toEqual([1, 2, null]);
    expect(p.grounds.map((g) => g.visited)).toEqual([{ on: '2025-01-01', precision: 'day' }, null]);
    expect(p.status).toEqual({ kind: 'none' });
  });

  it('is done on the date the last ground was first visited', () => {
    const p = collectionProgress(list(), visits([['a', '2025-05-01'], ['b', '2024-01-01']]), TODAY);
    expect(p.completedOn).toEqual({ on: '2025-05-01', precision: 'day' });
  });

  it('reports the deadline: days left, met, late or missed', () => {
    const open = collectionProgress(list({ deadline: '2026-06-11' }), visits([]), TODAY);
    expect(open.status).toEqual({ kind: 'open', daysLeft: 10 });
    expect(collectionProgress(list({ deadline: TODAY }), visits([]), TODAY).status).toEqual({ kind: 'open', daysLeft: 0 });
    const both = visits([['a', '2026-01-01'], ['b', '2026-03-01']]);
    expect(collectionProgress(list({ deadline: '2026-03-01' }), both, TODAY).status).toEqual({ kind: 'met' });
    expect(collectionProgress(list({ deadline: '2026-02-01' }), both, TODAY).status).toEqual({ kind: 'late' });
    expect(collectionProgress(list({ deadline: '2026-05-31' }), visits([]), TODAY).status).toEqual({ kind: 'missed' });
  });

  it('is never done while empty', () => {
    expect(collectionProgress(list({ grounds: [] }), visits([]), TODAY).completedOn).toBeNull();
  });
});

describe('sortProgress', () => {
  it('puts the most nearly done first and finished lists last', () => {
    const v = visits([['a', '2025-01-01'], ['b', '2025-01-01']]);
    const done = collectionProgress(list({ id: 'done', name: 'Done' }), v, TODAY);
    const half = collectionProgress(list({ id: 'half', name: 'Half', grounds: [ground('a'), ground('c')] }), v, TODAY);
    const none = collectionProgress(list({ id: 'none', name: 'None', grounds: [ground('c')] }), v, TODAY);
    const empty = collectionProgress(list({ id: 'empty', name: 'Empty', grounds: [] }), v, TODAY);
    expect(sortProgress([done, none, empty, half]).map((l) => l.id)).toEqual(['half', 'empty', 'none', 'done']);
  });
});
