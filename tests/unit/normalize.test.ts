import { describe, expect, it } from 'vitest';
import { normalizeName } from '@/lib/normalize';

describe('normalizeName', () => {
  it.each([
    ['Estádio do Dragão', 'estadio do dragao'],
    ['Şükrü Saracoğlu Stadyumu', 'sukru saracoglu stadyumu'],
    ['Fenerbahçe', 'fenerbahce'],
    ['Beşiktaş', 'besiktas'],
    ['Galatasaray SK (Istanbul)', 'galatasaray sk istanbul'],
    ['Kayserispor Kadir Has Şehir Stadı', 'kayserispor kadir has sehir stadi'],
    ['Brøndby IF', 'brondby if'],
    ['Fortuna Düsseldorf', 'fortuna dusseldorf'],
    ['Straße', 'strasse'],
    ['Æ Søren', 'ae soren'],
    ['Łódź', 'lodz'],
    ["St. James' Park", 'st james park'],
    ['Borussia Mönchengladbach', 'borussia monchengladbach'],
    ['  Paris   Saint-Germain  ', 'paris saint germain'],
    ['Atlético-MG', 'atletico mg'],
  ])('%s → %s', (input, expected) => {
    expect(normalizeName(input)).toBe(expected);
  });

  it('is idempotent', () => {
    const once = normalizeName('Estádio José Alvalade');
    expect(normalizeName(once)).toBe(once);
  });
});
