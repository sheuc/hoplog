// Name normalisation for search and matching. Shared by the server, the seed
// pipeline and the browser, so it must stay pure.

/** Letters that Unicode decomposition doesn't reduce to plain Latin. */
const SPECIAL_LETTERS: Readonly<Record<string, string>> = {
  ı: 'i',
  ø: 'o',
  ß: 'ss',
  æ: 'ae',
  œ: 'oe',
  ł: 'l',
  đ: 'd',
  ð: 'd',
  þ: 'th',
};

const SPECIAL_LETTER_PATTERN = new RegExp(`[${Object.keys(SPECIAL_LETTERS).join('')}]`, 'g');

/**
 * Lower-cases, removes accents, maps letters such as ı, ø, ß, æ and ł to plain
 * Latin, turns punctuation into spaces and collapses whitespace.
 *
 * "Estádio do Dragão" → "estadio do dragao"; "St. James' Park" → "st james park".
 */
export function normalizeName(name: string): string {
  return name
    .toLowerCase()
    .replace(SPECIAL_LETTER_PATTERN, (letter) => SPECIAL_LETTERS[letter] ?? letter)
    .normalize('NFD')
    .replace(/\p{M}+/gu, '')
    .replace(/['’`]/g, '')
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim();
}
