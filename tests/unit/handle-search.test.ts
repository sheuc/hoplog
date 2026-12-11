import { describe, expect, it } from 'vitest';
import { groundHit, rankEntries, teamHit } from '@/lib/catalog-search';
import { handleProblem } from '@/lib/handle';
import { normalizeName } from '@/lib/normalize';
import { attendancePatchSchema, newGroundSchema, newTeamSchema } from '@/lib/types';

describe('handleProblem', () => {
  it.each(['sheuc', 'abc', 'e2e-user', 'a1-b2-c3', 'x'.repeat(30)])('accepts %s', (handle) => {
    expect(handleProblem(handle)).toBeNull();
  });

  it.each([
    ['ab', 'A handle is 3 to 30 characters long'],
    ['x'.repeat(31), 'A handle is 3 to 30 characters long'],
    ['Sheuc', 'Use lower-case'],
    ['-abc', 'Use lower-case'],
    ['abc-', 'Use lower-case'],
    ['ab_c', 'Use lower-case'],
    ['a--b', 'two hyphens'],
    ['admin', 'reserved'],
    ['matches', 'reserved'],
  ])('refuses %s', (handle, problem) => {
    expect(handleProblem(handle)).toContain(problem);
  });
});

const entry = (id: string, name: string, extra: string[] = []) => ({
  id,
  name,
  search: [name, ...extra].map(normalizeName),
});

describe('rankEntries', () => {
  const entries = [
    entry('ars', 'Arsenal'),
    entry('mci', 'Manchester City', ['Man City']),
    entry('mun', 'Manchester United', ['Man Utd']),
    entry('bfc', 'Barcelona', ['Barça']),
    entry('esp', 'Espanyol'),
    entry('bsl', 'Basel'),
    entry('nas', 'Kasimpasa'),
    entry('avl', 'Aston Villa'),
  ];

  it('puts prefix matches before substring matches', () => {
    expect(rankEntries(entries, 'as').map((e) => e.id)).toEqual(['avl', 'bsl', 'nas']);
    expect(rankEntries(entries, 'ba').map((e) => e.id)).toEqual(['bfc', 'bsl']);
    expect(rankEntries(entries, 'sen').map((e) => e.id)).toEqual(['ars']);
  });

  it('matches the start of any word, aliases and accents', () => {
    expect(rankEntries(entries, 'city').map((e) => e.id)).toEqual(['mci']);
    expect(rankEntries(entries, 'man').map((e) => e.id)).toEqual(['mci', 'mun']);
    expect(rankEntries(entries, 'BARÇA').map((e) => e.id)).toEqual(['bfc']);
  });

  it('returns nothing for an empty query and respects the limit', () => {
    expect(rankEntries(entries, '  ')).toEqual([]);
    expect(rankEntries(entries, 'a', 3)).toHaveLength(3);
  });

  it('falls back to the name when there are no search terms', () => {
    expect(rankEntries([{ id: 'x', name: 'Fenerbahçe', search: [] }], 'fener')).toHaveLength(1);
  });
});

describe('hits', () => {
  it('describes teams by country and grounds by city', () => {
    const team = { id: 't', name: 'Boca', shortName: null, countryCode: 'AR', search: [], homeGroundId: null, footballDataTeamId: null };
    expect(teamHit(team)).toEqual({ kind: 'team', id: 't', name: 'Boca', detail: 'AR' });
    const ground = { id: 'g', name: 'La Bombonera', city: 'Buenos Aires', countryCode: 'AR', latitude: 0, longitude: 0, timeZone: 'UTC', search: [] };
    expect(groundHit(ground).detail).toBe('Buenos Aires, AR');
    expect(groundHit({ ...ground, city: null }).detail).toBe('AR');
  });
});

describe('new team, ground and patch schemas', () => {
  it('upper-cases country codes and defaults a team to a club', () => {
    expect(newTeamSchema.parse({ name: ' Clapton ', countryCode: 'gb-eng' })).toEqual({ name: 'Clapton', countryCode: 'GB-ENG', kind: 'club' });
    expect(newTeamSchema.safeParse({ name: 'X', countryCode: 'GB' }).success).toBe(false);
    expect(newTeamSchema.safeParse({ name: 'Clapton', countryCode: 'England' }).success).toBe(false);
  });

  it('checks coordinates', () => {
    const ground = { name: 'Somewhere', latitude: 10, longitude: 10, countryCode: 'NG' };
    expect(newGroundSchema.safeParse(ground).success).toBe(true);
    expect(newGroundSchema.safeParse({ ...ground, longitude: 181 }).success).toBe(false);
  });

  it('a patch may not set hidden or unknown fields', () => {
    expect(attendancePatchSchema.safeParse({ notes: 'x' }).success).toBe(true);
    expect(attendancePatchSchema.safeParse({ hidden: true }).success).toBe(false);
  });
});
