// Date helpers. Dates are ISO strings (YYYY-MM-DD) throughout the app.

const formatters = new Map<string, Intl.DateTimeFormat>();

/** The calendar date of a UTC instant in an IANA time zone. */
export function localDateOf(utcIso: string, timeZone: string): string {
  let formatter = formatters.get(timeZone);
  if (!formatter) {
    // en-CA formats as YYYY-MM-DD.
    formatter = new Intl.DateTimeFormat('en-CA', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' });
    formatters.set(timeZone, formatter);
  }
  return formatter.format(new Date(utcIso));
}

/** Adds whole days to an ISO date. */
export function addDays(isoDate: string, days: number): string {
  const [y, m, d] = isoDate.split('-').map(Number) as [number, number, number];
  return new Date(Date.UTC(y, m - 1, d + days)).toISOString().slice(0, 10);
}

/** Today's date in UTC. */
export function todayUtc(now: Date = new Date()): string {
  return now.toISOString().slice(0, 10);
}

/**
 * The provider request window for a local date D: UTC days D−1, D and D+1.
 * `dateTo` is exclusive on football-data.org's /v4/matches (Step 0 finding),
 * so it is D+2.
 */
export function dateWindow(localDate: string): { dateFrom: string; dateTo: string } {
  return { dateFrom: addDays(localDate, -1), dateTo: addDays(localDate, 2) };
}

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

/** True for a real calendar date in YYYY-MM-DD form. */
export function isIsoDate(value: string): boolean {
  if (!ISO_DATE.test(value)) return false;
  const parsed = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().startsWith(value);
}
