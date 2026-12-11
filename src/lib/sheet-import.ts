// Reading matches pasted from a spreadsheet (Excel, Google Sheets, Numbers)
// or a CSV file. Pure: the import screen runs it in the browser and the
// tests pin it down. Team names are matched to the catalog afterwards.
//
// What it reads:
// - Cells split by tabs (what spreadsheets copy), or else by commas or
//   semicolons, with "quoted" cells.
// - An optional header row naming the columns (date, home, away, score,
//   competition, or one "match" column such as "Arsenal v Spurs").
//   Without one, the columns are taken in that order.
// - Dates as 2024-03-09, 9/3/2024, 9.3.24, 9 Mar 2024 or March 9, 2024.
//   Numeric dates are day first unless a date shows they can't be (13/25/...),
//   or the caller says month first.

export const SHEET_ROWS_MAX = 500;

export type DateOrder = 'day-first' | 'month-first';

export type SheetRow = {
  /** 1-based line in the pasted text, for messages. */
  line: number;
  localDate: string;
  homeName: string;
  awayName: string;
  /** Regular-time score, home first. */
  score: [number, number] | null;
  competition: string | null;
};

export type SheetProblem = { line: number; text: string; reason: string };

export type ParsedSheet = {
  rows: SheetRow[];
  problems: SheetProblem[];
  dateOrder: DateOrder;
  /** True when no date settled the order: the caller should let the user switch it. */
  dateOrderGuessed: boolean;
};

type Column = 'date' | 'home' | 'away' | 'score' | 'competition' | 'match';

const HEADER_WORDS: [Column, RegExp][] = [
  ['date', /\b(date|day|when)\b/i],
  ['home', /\bhome\b/i],
  ['away', /\b(away|opponents?|visitors?)\b/i],
  ['score', /\b(score|result|ft|full.?time)\b/i],
  ['competition', /\b(competition|comp|league|cup|tournament|division)\b/i],
  ['match', /\b(match|fixture|game)\b/i],
];

const MONTHS: Record<string, number> = { jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6, jul: 7, aug: 8, sep: 9, oct: 10, nov: 11, dec: 12 };

function splitLine(line: string, delimiter: string): string[] {
  if (delimiter === '\t') return line.split('\t').map((c) => c.trim());
  const cells: string[] = [];
  let cell = '';
  let quoted = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i]!;
    if (quoted) {
      if (ch === '"' && line[i + 1] === '"') {
        cell += '"';
        i++;
      } else if (ch === '"') quoted = false;
      else cell += ch;
    } else if (ch === '"' && cell.trim() === '') {
      quoted = true;
      cell = '';
    } else if (ch === delimiter) {
      cells.push(cell.trim());
      cell = '';
    } else cell += ch;
  }
  cells.push(cell.trim());
  return cells;
}

function pickDelimiter(lines: readonly string[]): string {
  if (lines.some((l) => l.includes('\t'))) return '\t';
  const tally = (ch: string) => lines.reduce((n, l) => n + l.split(ch).length - 1, 0);
  return tally(';') > tally(',') ? ';' : ',';
}

const pad = (n: number) => String(n).padStart(2, '0');

function validDate(year: number, month: number, day: number): string | null {
  if (month < 1 || month > 12 || day < 1 || day > 31) return null;
  const date = new Date(Date.UTC(year, month - 1, day));
  if (date.getUTCMonth() !== month - 1) return null; // 31 April and the like
  return `${year}-${pad(month)}-${pad(day)}`;
}

function fullYear(text: string, today: string): number {
  const n = Number(text);
  if (text.length > 2) return n;
  const thisYear = Number(today.slice(2, 4));
  return n <= thisYear ? 2000 + n : 1900 + n;
}

const NUMERIC_DATE = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{2}|\d{4})$/;
const ISO_DATE = /^(\d{4})[/.-](\d{1,2})[/.-](\d{1,2})$/;
const DAY_MONTH_NAME = /^(?:[a-z]+,?\s+)?(\d{1,2})(?:st|nd|rd|th)?[\s-]+([a-z]{3,9})\.?,?[\s-]+(\d{2}|\d{4})$/i;
const MONTH_NAME_DAY = /^(?:[a-z]+,?\s+)?([a-z]{3,9})\.?\s+(\d{1,2})(?:st|nd|rd|th)?,?\s+(\d{2}|\d{4})$/i;

/** A date cell as YYYY-MM-DD, or null. */
export function parseDate(text: string, order: DateOrder, today: string): string | null {
  const t = text.trim();
  let m = ISO_DATE.exec(t);
  if (m) return validDate(Number(m[1]), Number(m[2]), Number(m[3]));
  m = NUMERIC_DATE.exec(t);
  if (m) {
    const [a, b] = [Number(m[1]), Number(m[2])];
    const year = fullYear(m[3]!, today);
    return order === 'day-first' ? validDate(year, b, a) : validDate(year, a, b);
  }
  m = DAY_MONTH_NAME.exec(t);
  if (m) {
    const month = MONTHS[m[2]!.toLowerCase().slice(0, 3)];
    return month ? validDate(fullYear(m[3]!, today), month, Number(m[1])) : null;
  }
  m = MONTH_NAME_DAY.exec(t);
  if (m) {
    const month = MONTHS[m[1]!.toLowerCase().slice(0, 3)];
    return month ? validDate(fullYear(m[3]!, today), month, Number(m[2])) : null;
  }
  return null;
}

/** Day first or month first, from the numeric dates: null if none settles it. */
function dateOrderOf(cells: readonly string[]): DateOrder | null {
  for (const cell of cells) {
    const m = NUMERIC_DATE.exec(cell.trim());
    if (!m) continue;
    if (Number(m[1]) > 12) return 'day-first';
    if (Number(m[2]) > 12) return 'month-first';
  }
  return null;
}

/** "2-1", "2–1", "2:1", "2 - 1 (aet)": home first. */
export function parseScore(text: string): [number, number] | null {
  const m = /(\d{1,2})\s*[-–:]\s*(\d{1,2})/.exec(text);
  return m ? [Number(m[1]), Number(m[2])] : null;
}

/** "Arsenal v Spurs", "Arsenal vs. Spurs", "Arsenal - Spurs". */
export function splitFixture(text: string): [string, string] | null {
  const m = /^(.+?)\s+(?:v|vs\.?|-|–)\s+(.+)$/i.exec(text.trim());
  return m ? [m[1]!.trim(), m[2]!.trim()] : null;
}

function headerColumns(cells: readonly string[]): Column[] | null {
  const columns = cells.map((cell) => HEADER_WORDS.find(([, pattern]) => pattern.test(cell))?.[0] ?? null);
  const found = new Set(columns.filter((c): c is Column => c !== null));
  const usable = found.has('date') && (found.has('match') || (found.has('home') && found.has('away')));
  return usable ? (columns as Column[]) : null;
}

const POSITIONAL: Column[] = ['date', 'home', 'away', 'score', 'competition'];

export function parseSheet(text: string, options: { today: string; dateOrder?: DateOrder }): ParsedSheet {
  const lines = text
    .split(/\r?\n/)
    .map((raw, i) => ({ raw, line: i + 1 }))
    .filter((l) => l.raw.trim() !== '');
  const delimiter = pickDelimiter(lines.map((l) => l.raw));
  const split = lines.map((l) => ({ ...l, cells: splitLine(l.raw, delimiter) }));

  let columns = POSITIONAL;
  let body = split;
  const header = split[0] ? headerColumns(split[0].cells) : null;
  if (header && !parseDate(split[0]!.cells[header.indexOf('date')] ?? '', 'day-first', options.today)) {
    columns = header;
    body = split.slice(1);
  }

  const cellOf = (cells: readonly string[], column: Column) => {
    const i = columns.indexOf(column);
    return i >= 0 ? (cells[i] ?? '').trim() : '';
  };
  const detected = dateOrderOf(body.map((r) => cellOf(r.cells, 'date')));
  const dateOrder = options.dateOrder ?? detected ?? 'day-first';

  const rows: SheetRow[] = [];
  const problems: SheetProblem[] = [];
  for (const { raw, line, cells } of body) {
    const problem = (reason: string) => problems.push({ line, text: raw.trim(), reason });
    if (rows.length >= SHEET_ROWS_MAX) {
      problem(`Over the ${SHEET_ROWS_MAX}-row limit; paste the rest separately`);
      continue;
    }
    const dateText = cellOf(cells, 'date');
    const localDate = parseDate(dateText, dateOrder, options.today);
    if (!localDate) {
      problem(dateText ? `“${dateText}” isn’t a date this can read` : 'No date');
      continue;
    }
    if (localDate > options.today) {
      problem('The date is in the future');
      continue;
    }

    let homeName = cellOf(cells, 'home');
    let awayName = cellOf(cells, 'away');
    const fixture = splitFixture(cellOf(cells, 'match') || (!awayName ? homeName : ''));
    if (fixture && (!homeName || !awayName || columns.includes('match'))) [homeName, awayName] = fixture;
    if (!homeName || !awayName) {
      problem('Needs a home team and an away team');
      continue;
    }

    const scoreText = cellOf(cells, 'score');
    const score = scoreText ? parseScore(scoreText) : null;
    if (scoreText && !score) {
      problem(`“${scoreText}” isn’t a score this can read`);
      continue;
    }
    rows.push({ line, localDate, homeName, awayName, score, competition: cellOf(cells, 'competition') || null });
  }
  const anyNumeric = body.some((r) => NUMERIC_DATE.test(cellOf(r.cells, 'date')));
  return { rows, problems, dateOrder, dateOrderGuessed: !options.dateOrder && detected === null && anyNumeric };
}
