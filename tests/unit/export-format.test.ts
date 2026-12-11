import { describe, expect, it } from 'vitest';
import { exportFileSchema, exportReminder } from '@/lib/export-format';

describe('exportReminder', () => {
  const now = new Date('2026-12-11T12:00:00Z');

  it('nudges before the first export', () => {
    expect(exportReminder(null, now, 30)).toEqual({ text: 'You haven’t exported yet.', overdue: true });
  });

  it('counts whole days and turns overdue after the limit', () => {
    expect(exportReminder('2026-12-11T08:00:00Z', now, 30)).toEqual({ text: 'Last export today.', overdue: false });
    expect(exportReminder('2026-12-10T08:00:00Z', now, 30)).toEqual({ text: 'Last export 1 day ago.', overdue: false });
    expect(exportReminder('2026-11-11T12:00:00Z', now, 30)).toEqual({ text: 'Last export 30 days ago.', overdue: false });
    expect(exportReminder('2026-11-10T12:00:00Z', now, 30)).toEqual({ text: 'Last export 31 days ago.', overdue: true });
  });
});

describe('exportFileSchema', () => {
  const base = {
    format: 'match-tracker-export',
    version: 1,
    exportedAt: '2026-12-11T12:00:00.000Z',
    user: { displayName: 'A', handle: null },
    teams: [],
    grounds: [],
    attendances: [],
  };

  it('accepts an empty export', () => {
    expect(exportFileSchema.safeParse(base).success).toBe(true);
  });

  it('refuses another format or a newer version', () => {
    expect(exportFileSchema.safeParse({ ...base, format: 'other' }).success).toBe(false);
    expect(exportFileSchema.safeParse({ ...base, version: 2 }).success).toBe(false);
  });
});
