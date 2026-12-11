import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { CATALOG_FILES, CatalogError, loadCatalog, rangesOverlap } from '@/db/seed/catalog';
import { pickNameOn } from '@/server/catalog';

const FIXTURE = 'tests/fixtures/seed';

describe('rangesOverlap (half-open, open-ended)', () => {
  it.each([
    [{ valid_from: null, valid_to: '2017-05-15' }, { valid_from: '2017-05-15', valid_to: null }, false],
    [{ valid_from: null, valid_to: '2017-05-16' }, { valid_from: '2017-05-15', valid_to: null }, true],
    [{ valid_from: null, valid_to: null }, { valid_from: '2000-01-01', valid_to: '2000-02-01' }, true],
    [{ valid_from: '2000-01-01', valid_to: '2000-02-01' }, { valid_from: '2000-03-01', valid_to: null }, false],
  ])('%o vs %o → %s', (a, b, expected) => {
    expect(rangesOverlap(a, b)).toBe(expected);
  });
});

describe('pickNameOn', () => {
  const names = [
    { name: 'Old', validFrom: '1990-01-01', validTo: '2000-01-01' },
    { name: 'New', validFrom: '2000-01-01', validTo: '2010-01-01' },
  ];
  it('uses the covering name', () => expect(pickNameOn(names, '1995-06-01')).toBe('Old'));
  it('uses the first name before any range', () => expect(pickNameOn(names, '1980-01-01')).toBe('Old'));
  it('uses the last name after the ground closed', () => expect(pickNameOn(names, '2020-01-01')).toBe('New'));
  it('returns null with no names', () => expect(pickNameOn([], '2020-01-01')).toBeNull());
});

describe('loadCatalog', () => {
  let dir: string | undefined;
  afterEach(() => {
    if (dir) rmSync(dir, { recursive: true, force: true });
    dir = undefined;
  });

  /** Copies the fixture with some files replaced. */
  function catalogWith(files: Record<string, string>): string {
    dir = mkdtempSync(join(tmpdir(), 'catalog-'));
    for (const name of Object.values(CATALOG_FILES)) {
      const content = files[name] ?? readFileSync(join(FIXTURE, name), 'utf8');
      writeFileSync(join(dir, name), content);
    }
    return dir;
  }

  function problemsFor(files: Record<string, string>): string[] {
    try {
      loadCatalog(catalogWith(files));
      return [];
    } catch (error) {
      if (error instanceof CatalogError) return error.problems;
      throw error;
    }
  }

  it('accepts the test fixture', () => {
    expect(() => loadCatalog(FIXTURE)).not.toThrow();
  });

  it('accepts the curated catalog in data/seed (guards hand edits)', () => {
    expect(() => loadCatalog('data/seed')).not.toThrow();
  });

  it('names both lines of overlapping home grounds', () => {
    const problems = problemsFor({
      'team-home-grounds.csv': 'team_id,ground_id,valid_from,valid_to\ncu-boca,cu-bombonera,,\ncu-boca,cu-monumental,2000-01-01,\n',
    });
    expect(problems).toContain('team-home-grounds.csv:2 and line 3: overlapping home grounds for cu-boca');
  });

  it('reports unknown references, bad time zones and grounds without an official name', () => {
    const problems = problemsFor({
      'grounds.csv':
        'id,latitude,longitude,city,country_code,time_zone,opened_on,closed_on,wikidata_qid\n' +
        'cu-nowhere,10,10,X,AR,Mars/Olympus,,,\n',
      'team-home-grounds.csv': 'team_id,ground_id,valid_from,valid_to\ncu-boca,cu-missing,,\n',
    });
    expect(problems).toEqual(
      expect.arrayContaining([
        'grounds.csv:2 time_zone: not an IANA time zone',
        'team-home-grounds.csv:2 unknown ground cu-missing',
      ]),
    );
  });

  it('requires wd- ids to match their QID', () => {
    const problems = problemsFor({
      'teams.csv':
        'id,name,short_name,country_code,kind,wikidata_qid,football_data_team_id\n' +
        'wd-Q1,Somebody,,AR,club,Q2,\n',
      'team-aliases.csv': 'team_id,alias\n',
      'team-home-grounds.csv': 'team_id,ground_id,valid_from,valid_to\n',
    });
    expect(problems).toContain('teams.csv:2 id wd-Q1 must match wikidata_qid Q2');
  });

  it('rejects impossible dates', () => {
    const problems = problemsFor({
      'ground-names.csv':
        'ground_id,name,valid_from,valid_to,is_alias\n' +
        'cu-white-hart-lane,White Hart Lane,2017-02-30,,false\n',
    });
    expect(problems.some((p) => p.startsWith('ground-names.csv:2 valid_from'))).toBe(true);
  });

  it('checks league members: known league and team, no repeats, a season label', () => {
    const problems = problemsFor({
      'competition-teams.csv': [
        'competition_id,team_id,season',
        'eng-1,cu-tottenham,2026–27',
        'eng-1,cu-tottenham,2026–27',
        'xyz-9,cu-inter,2026',
        'ita-1,cu-nobody,2026',
        'ita-1,cu-milan,next year',
      ].join('\n'),
    });
    expect(problems).toEqual(
      expect.arrayContaining([
        expect.stringContaining('competition-teams.csv:3 duplicate team cu-tottenham in eng-1'),
        expect.stringContaining('competition-teams.csv:4 unknown competition xyz-9'),
        expect.stringContaining('competition-teams.csv:5 unknown team cu-nobody'),
        expect.stringContaining('competition-teams.csv:6 season'),
      ]),
    );
  });
});
