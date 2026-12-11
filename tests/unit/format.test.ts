import { describe, expect, it } from 'vitest';
import { formatMatchDate, formatResult } from '@/lib/format';

describe('formatMatchDate', () => {
  it.each([
    ['2018-04-14', 'day', '14 Apr 2018'],
    ['2018-04-01', 'month', 'Apr 2018'],
    ['2018-01-01', 'year', '2018'],
    ['2024-12-31', 'day', '31 Dec 2024'], // never shifted by the viewer's time zone
  ] as const)('%s (%s) → %s', (date, precision, text) => {
    expect(formatMatchDate(date, precision)).toBe(text);
  });
});

describe('formatResult', () => {
  it.each([
    ['played', { rt: [1, 3] }, '1–3'],
    ['played', { rt: [1, 1], et: [1, 0] }, '2–1 aet'],
    ['played', { rt: [1, 1], et: [0, 0], pen: [4, 3] }, '1–1 aet, 4–3 pens'],
    ['played', { rt: [2, 2], pen: [5, 4] }, '2–2, 5–4 pens'],
    ['played', null, 'score unknown'],
    ['abandoned', { rt: [0, 1] }, '0–1 (abandoned)'],
    ['abandoned', null, 'abandoned'],
    ['pending', null, 'result pending'],
    ['postponed', null, 'postponed'],
    ['awarded', null, 'awarded'],
  ] as const)('%s %j → %s', (status, score, text) => {
    expect(formatResult(status, score as never)).toBe(text);
  });
});
