import Link from 'next/link';
import { formatMatchDate, formatResult } from '@/lib/format';
import type { Attendance } from '@/lib/types';
import { MatchMarks } from './MatchMarks';

type Props = {
  attendances: Attendance[];
  competitionNames: ReadonlyMap<string, string>;
  /** Link each match to its edit page (signed-in list only). */
  linkToEdit?: boolean;
};

export function MatchList({ attendances, competitionNames, linkToEdit = false }: Props) {
  if (attendances.length === 0) return <p className="text-stone-500">No matches yet.</p>;
  return (
    <ol aria-label="Matches" className="flex flex-col divide-y divide-stone-200 rounded-xl border border-stone-200 bg-white shadow-sm">
      {attendances.map((a) => {
        const title = `${a.homeTeamName} v ${a.awayTeamName}`;
        return (
          <li key={a.id} className="flex flex-col gap-0.5 px-4 py-3">
            <span className="text-xs text-stone-500">
              {formatMatchDate(a.localDate, a.datePrecision)}
              {a.competitionId && ` · ${competitionNames.get(a.competitionId) ?? a.competitionId}`}
              {a.stageLabel && ` · ${a.stageLabel}`}
              {a.hidden && <span className="ml-2 rounded bg-stone-200 px-1">hidden</span>}
            </span>
            <span className="font-medium">
              {linkToEdit ? (
                <Link href={`/matches/${a.id}`} className="hover:underline">
                  {title}
                </Link>
              ) : (
                title
              )}{' '}
              <span className="font-normal text-stone-700">{formatResult(a.status, a.score)}</span>
            </span>
            <span className="text-sm text-stone-500">{a.groundName}</span>
            <MatchMarks rating={a.rating} checkedIn={a.checkedIn} />
          </li>
        );
      })}
    </ol>
  );
}
