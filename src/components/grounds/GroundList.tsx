import { countryName, formatMatchDate } from '@/lib/format';
import type { ProfileGround } from '@/lib/profile';

/** Visited grounds, most visited first. Used by the profile, demo mode and the grounds page. */
export function GroundList({ grounds }: { grounds: readonly ProfileGround[] }) {
  if (grounds.length === 0) return <p className="text-sm text-stone-500">No grounds yet.</p>;
  return (
    <ol className="flex flex-col divide-y divide-stone-200 rounded-xl border border-stone-200 bg-white shadow-sm">
      {grounds.map((g) => (
        <li key={g.id} className="flex items-baseline justify-between gap-2 px-4 py-2">
          <span>
            <span className="font-medium">{g.name}</span>{' '}
            <span className="text-sm text-stone-500" title={countryName(g.countryCode)}>
              {g.city ? `${g.city}, ` : ''}
              {g.countryCode}
            </span>
          </span>
          <span className="text-right text-xs text-stone-500">
            {g.visits} {g.visits === 1 ? 'visit' : 'visits'} · first {formatMatchDate(g.firstVisit, g.firstVisitPrecision)}
          </span>
        </li>
      ))}
    </ol>
  );
}
