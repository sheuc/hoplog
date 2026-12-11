import { describe, expect, it } from 'vitest';
import { type Entity, statements, toIsoDate } from '../../scripts/catalog/wikidata';

describe('toIsoDate', () => {
  it('keeps a day-precision date', () => {
    expect(toIsoDate({ time: '+2017-05-15T00:00:00Z', precision: 11 })).toEqual({ date: '2017-05-15', precise: true });
  });

  it('turns a month-precision date into the first of the month', () => {
    expect(toIsoDate({ time: '+2017-05-00T00:00:00Z', precision: 10 })).toEqual({ date: '2017-05-01', precise: false });
  });

  it('turns a year-precision date into 1 January', () => {
    expect(toIsoDate({ time: '+1899-00-00T00:00:00Z', precision: 9 })).toEqual({ date: '1899-01-01', precise: false });
  });

  it('ignores dates before the common era', () => {
    expect(toIsoDate({ time: '-0050-00-00T00:00:00Z', precision: 9 })).toBeUndefined();
  });
});

describe('statements', () => {
  it('drops deprecated statements and puts preferred first', () => {
    const snak = (id: string) => ({ snaktype: 'value', datavalue: { value: { id } } });
    const e: Entity = {
      id: 'Q1',
      claims: {
        P115: [
          { mainsnak: snak('Q10'), rank: 'normal' },
          { mainsnak: snak('Q11'), rank: 'deprecated' },
          { mainsnak: snak('Q12'), rank: 'preferred' },
        ],
      },
    };
    expect(statements(e, 'P115').map((s) => (s.mainsnak.datavalue?.value as { id: string }).id)).toEqual(['Q12', 'Q10']);
  });
});
