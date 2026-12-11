import { describe, expect, it } from 'vitest';
import { nearDuplicates, sameFixture } from '@/lib/duplicates';
import type { Attendance } from '@/lib/types';

const a = (id: string, localDate: string, homeTeamId: string, awayTeamId: string, datePrecision: Attendance['datePrecision'] = 'day') =>
  ({ id, localDate, homeTeamId, awayTeamId, datePrecision }) as Attendance;

const existing = [
  a('1', '2024-03-10', 'ars', 'che'),
  a('2', '2024-03-01', 'ars', 'che', 'month'),
  a('3', '2024-03-12', 'liv', 'eve'),
];

describe('sameFixture (the server’s unique rule)', () => {
  it('finds the same teams, same way round, on the same day', () => {
    expect(sameFixture(existing, { localDate: '2024-03-10', homeTeamId: 'ars', awayTeamId: 'che' })).toBe('1');
    expect(sameFixture(existing, { localDate: '2024-03-10', homeTeamId: 'che', awayTeamId: 'ars' })).toBeUndefined();
    expect(sameFixture(existing, { localDate: '2024-03-10', homeTeamId: 'ars', awayTeamId: 'che' }, '1')).toBeUndefined();
  });

  it('never applies to approximate dates', () => {
    expect(sameFixture(existing, { localDate: '2024-03-01', datePrecision: 'month', homeTeamId: 'ars', awayTeamId: 'che' })).toBeUndefined();
  });
});

describe('nearDuplicates', () => {
  it('finds the same two teams either way round within a day', () => {
    expect(nearDuplicates(existing, { localDate: '2024-03-11', homeTeamId: 'che', awayTeamId: 'ars' }).map((x) => x.id)).toEqual(['1']);
    expect(nearDuplicates(existing, { localDate: '2024-03-09', homeTeamId: 'ars', awayTeamId: 'che' }).map((x) => x.id)).toEqual(['1']);
    expect(nearDuplicates(existing, { localDate: '2024-03-08', homeTeamId: 'ars', awayTeamId: 'che' })).toEqual([]);
    expect(nearDuplicates(existing, { localDate: '2024-03-12', homeTeamId: 'liv', awayTeamId: 'ars' })).toEqual([]);
  });

  it('ignores approximate dates on either side', () => {
    expect(nearDuplicates(existing, { localDate: '2024-03-02', homeTeamId: 'ars', awayTeamId: 'che' })).toEqual([]);
    expect(nearDuplicates(existing, { localDate: '2024-03-10', datePrecision: 'year', homeTeamId: 'ars', awayTeamId: 'che' })).toEqual([]);
  });
});
