// How dates, scores and statuses read on screen. Pure, so the server pages,
// the logging screen, the public profile and demo mode all agree.

import type { AttendanceStatus, DatePrecision, Score } from './types';

const DAY = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });
const MONTH = new Intl.DateTimeFormat('en-GB', { month: 'short', year: 'numeric', timeZone: 'UTC' });

/** "14 Apr 2018", "Apr 2018" or "2018". */
export function formatMatchDate(localDate: string, precision: DatePrecision): string {
  if (precision === 'year') return localDate.slice(0, 4);
  const date = new Date(`${localDate}T00:00:00Z`);
  return (precision === 'month' ? MONTH : DAY).format(date);
}

const DASH = '–';

/**
 * "1–3"; after extra time the total, "2–1 aet"; with a shootout,
 * "1–1 aet, 4–3 pens". Without a score, what's known instead.
 */
export function formatResult(status: AttendanceStatus, score: Score | null): string {
  if (status === 'pending') return 'result pending';
  if (status !== 'played' && status !== 'abandoned') return status;
  if (!score?.rt) return status === 'played' ? 'score unknown' : 'abandoned';
  const [h, a] = score.rt;
  const et = score.et;
  let text = et ? `${h + et[0]}${DASH}${a + et[1]} aet` : `${h}${DASH}${a}`;
  if (score.pen) text += `, ${score.pen[0]}${DASH}${score.pen[1]} pens`;
  if (status === 'abandoned') text += ' (abandoned)';
  return text;
}

export const STATUS_LABELS: Record<AttendanceStatus, string> = {
  played: 'Played',
  pending: 'Result pending',
  abandoned: 'Abandoned',
  postponed: 'Postponed',
  cancelled: 'Cancelled',
  awarded: 'Awarded (not played)',
};
