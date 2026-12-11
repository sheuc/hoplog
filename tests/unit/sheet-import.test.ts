import { describe, expect, it } from 'vitest';
import { parseDate, parseScore, parseSheet, SHEET_ROWS_MAX, splitFixture } from '@/lib/sheet-import';

const TODAY = '2026-12-11';
const parse = (text: string, dateOrder?: 'day-first' | 'month-first') => parseSheet(text, { today: TODAY, dateOrder });

describe('parseDate', () => {
  it.each([
    ['2024-03-09', '2024-03-09'],
    ['2024/3/9', '2024-03-09'],
    ['9/3/2024', '2024-03-09'],
    ['09.03.2024', '2024-03-09'],
    ['9-3-24', '2024-03-09'],
    ['9 Mar 2024', '2024-03-09'],
    ['9th March 2024', '2024-03-09'],
    ['Sat 9 Mar 2024', '2024-03-09'],
    ['9-Sep-24', '2024-09-09'],
    ['9 Sept 2024', '2024-09-09'],
    ['March 9, 2024', '2024-03-09'],
    ['Sat, Mar 9 2024', '2024-03-09'],
    ['1/1/99', '1999-01-01'],
  ])('reads %s day first', (text, expected) => {
    expect(parseDate(text, 'day-first', TODAY)).toBe(expected);
  });

  it('reads numeric dates month first when told to', () => {
    expect(parseDate('3/9/2024', 'month-first', TODAY)).toBe('2024-03-09');
  });

  it.each(['31/4/2024', '29/2/2023', '13/13/2024', 'yesterday', '9 Foo 2024', ''])('refuses %s', (text) => {
    expect(parseDate(text, 'day-first', TODAY)).toBeNull();
  });
});

describe('parseScore and splitFixture', () => {
  it('reads scores in the usual forms, home first', () => {
    expect(parseScore('2-1')).toEqual([2, 1]);
    expect(parseScore('2 – 1')).toEqual([2, 1]);
    expect(parseScore('0:0')).toEqual([0, 0]);
    expect(parseScore('3-2 (aet)')).toEqual([3, 2]);
    expect(parseScore('W')).toBeNull();
  });

  it('splits a fixture written as one cell', () => {
    expect(splitFixture('Arsenal v Spurs')).toEqual(['Arsenal', 'Spurs']);
    expect(splitFixture('Inter vs. AC Milan')).toEqual(['Inter', 'AC Milan']);
    expect(splitFixture('Paris Saint-Germain - Lyon')).toEqual(['Paris Saint-Germain', 'Lyon']);
    expect(splitFixture('Arsenal')).toBeNull();
  });
});

describe('parseSheet', () => {
  it('reads tab-separated rows with a header, in any column order', () => {
    const sheet = parse('Competition\tDate\tHome\tAway\tResult\nPremier League\t12/02/2023\tNewcastle United\tSunderland\t3-0\n');
    expect(sheet.rows).toEqual([
      { line: 2, localDate: '2023-02-12', homeName: 'Newcastle United', awayName: 'Sunderland', score: [3, 0], competition: 'Premier League' },
    ]);
    expect(sheet.problems).toEqual([]);
  });

  it('takes columns in order without a header, and skips blank lines', () => {
    const sheet = parse('2024-03-09,Arsenal,Tottenham Hotspur,2-2\n\n2024-03-16,Arsenal,Chelsea\n');
    expect(sheet.rows.map((r) => [r.line, r.homeName, r.awayName, r.score])).toEqual([
      [1, 'Arsenal', 'Tottenham Hotspur', [2, 2]],
      [3, 'Arsenal', 'Chelsea', null],
    ]);
  });

  it('reads quoted CSV cells and semicolons', () => {
    expect(parse('2024-03-09,"Brighton, Hove",Arsenal').rows[0]!.homeName).toBe('Brighton, Hove');
    expect(parse('2024-03-09;Inter;AC Milan;1-1').rows[0]!.score).toEqual([1, 1]);
    expect(parse('2024-03-09,"Say ""hi"" FC",Arsenal').rows[0]!.homeName).toBe('Say "hi" FC');
  });

  it('reads a single match column with a header, or a fixture in the home column without one', () => {
    expect(parse('Date,Match,Score\n2024-03-09,Arsenal v Spurs,1-0').rows[0]).toMatchObject({ homeName: 'Arsenal', awayName: 'Spurs', score: [1, 0] });
    expect(parse('2024-03-09\tArsenal vs Spurs').rows[0]).toMatchObject({ homeName: 'Arsenal', awayName: 'Spurs' });
  });

  it('works out the date order from a date that can only be one way, else guesses day first', () => {
    const us = parse('3/25/2024,A,B\n3/9/2024,C,D');
    expect([us.dateOrder, us.dateOrderGuessed]).toEqual(['month-first', false]);
    expect(us.rows.map((r) => r.localDate)).toEqual(['2024-03-25', '2024-03-09']);
    const unsure = parse('3/9/2024,A,B');
    expect([unsure.dateOrder, unsure.dateOrderGuessed, unsure.rows[0]!.localDate]).toEqual(['day-first', true, '2024-09-03']);
    expect(parse('3/9/2024,A,B', 'month-first').rows[0]!.localDate).toBe('2024-03-09');
    expect(parse('2024-03-09,A,B').dateOrderGuessed).toBe(false); // no numeric dates to be unsure about
  });

  it('skips lines it can’t use, saying why', () => {
    const sheet = parse(['nonsense,A,B', '2024-03-09,Arsenal', '2027-01-01,A,B', '2024-03-09,A,B,W', '2024-03-09,A,B'].join('\n'));
    expect(sheet.rows).toHaveLength(1);
    expect(sheet.problems).toEqual([
      { line: 1, text: 'nonsense,A,B', reason: '“nonsense” isn’t a date this can read' },
      { line: 2, text: '2024-03-09,Arsenal', reason: 'Needs a home team and an away team' },
      { line: 3, text: '2027-01-01,A,B', reason: 'The date is in the future' },
      { line: 4, text: '2024-03-09,A,B,W', reason: '“W” isn’t a score this can read' },
    ]);
  });

  it(`stops at ${SHEET_ROWS_MAX} matches`, () => {
    const sheet = parse(Array.from({ length: SHEET_ROWS_MAX + 2 }, () => '2024-03-09,A,B').join('\n'));
    expect(sheet.rows).toHaveLength(SHEET_ROWS_MAX);
    expect(sheet.problems).toHaveLength(2);
    expect(sheet.problems[0]!.reason).toContain('row limit');
  });
});
