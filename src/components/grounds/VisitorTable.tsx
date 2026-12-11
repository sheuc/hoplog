import { formatMatchDate } from '@/lib/format';
import type { Visitor } from '@/lib/map-lines';

/** The clubs seen at the user's home club, with the home club's record against each. */
export function VisitorTable({ visitors }: { visitors: readonly Visitor[] }) {
  return (
    <div className="overflow-x-auto rounded-xl border border-stone-200 bg-white shadow-sm">
      <table className="w-full text-sm">
        <thead className="text-left text-xs uppercase tracking-wide text-stone-500">
          <tr>
            <th scope="col" className="px-4 py-2 font-semibold">
              Visiting club
            </th>
            <th scope="col" className="px-2 py-2 text-right font-semibold">
              Seen
            </th>
            <th scope="col" className="px-2 py-2 text-right font-semibold" title="Won, from your club's side">
              W
            </th>
            <th scope="col" className="px-2 py-2 text-right font-semibold" title="Drawn">
              D
            </th>
            <th scope="col" className="px-2 py-2 text-right font-semibold" title="Lost, from your club's side">
              L
            </th>
            <th scope="col" className="px-4 py-2 text-right font-semibold">
              Last
            </th>
          </tr>
        </thead>
        <tbody className="divide-y divide-stone-100">
          {visitors.map((v) => (
            <tr key={v.teamId}>
              <th scope="row" className="px-4 py-2 text-left font-medium">
                {v.name}
              </th>
              <td className="px-2 py-2 text-right tabular-nums">{v.matches}</td>
              <td className="px-2 py-2 text-right tabular-nums">{v.won}</td>
              <td className="px-2 py-2 text-right tabular-nums">{v.drawn}</td>
              <td className="px-2 py-2 text-right tabular-nums">{v.lost}</td>
              <td className="px-4 py-2 text-right text-stone-500">{formatMatchDate(v.lastSeen, v.lastSeenPrecision)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
