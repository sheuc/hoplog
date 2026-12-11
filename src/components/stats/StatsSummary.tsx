import type { Stats } from '@/lib/stats';

/** The stats row: matches, grounds, goals, and what's still unknown. */
export function StatsSummary({ stats }: { stats: Stats }) {
  const items = [
    { label: stats.matches === 1 ? 'match' : 'matches', value: stats.matches },
    { label: stats.grounds === 1 ? 'ground' : 'grounds', value: stats.grounds },
    { label: stats.goals === 1 ? 'goal' : 'goals', value: stats.goals },
  ];
  return (
    <section aria-label="Stats" className="flex flex-col gap-1">
      <dl className="grid grid-cols-3 gap-2">
        {items.map((item) => (
          <div key={item.label} className="rounded-xl border border-stone-200 bg-white p-4 shadow-sm">
            <dt className="text-xs font-semibold uppercase tracking-wide text-stone-500">{item.label}</dt>
            <dd className="text-3xl font-bold tracking-tight text-brand-900">{item.value}</dd>
          </div>
        ))}
      </dl>
      {(stats.pending > 0 || stats.unknownScore > 0) && (
        <p className="text-xs text-stone-500">
          {[
            stats.pending > 0 && `${stats.pending} with the result pending`,
            stats.unknownScore > 0 && `${stats.unknownScore} with the score unknown`,
          ]
            .filter(Boolean)
            .join(', ')}
          .
        </p>
      )}
    </section>
  );
}
