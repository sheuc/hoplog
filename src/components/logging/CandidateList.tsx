'use client';

import { formatResult } from '@/lib/format';
import type { Candidate } from '@/lib/types';

type Props = {
  candidates: Candidate[];
  competitionNames: ReadonlyMap<string, string>;
  /** Provider match IDs already logged in this session. */
  logged: ReadonlySet<number>;
  onPick: (candidate: Candidate) => void;
};

const time = new Intl.DateTimeFormat(undefined, { hour: '2-digit', minute: '2-digit' });

/** The lookup's matches, grouped by competition. One tap opens the confirm step. */
export function CandidateList({ candidates, competitionNames, logged, onPick }: Props) {
  const groups = new Map<string, Candidate[]>();
  for (const c of candidates) groups.set(c.competitionId, [...(groups.get(c.competitionId) ?? []), c]);
  return (
    <div className="flex flex-col gap-4">
      {[...groups].map(([competitionId, matches]) => (
        <section key={competitionId} aria-label={competitionNames.get(competitionId) ?? competitionId}>
          <h2 className="mb-1 text-sm font-semibold text-stone-600">{competitionNames.get(competitionId) ?? competitionId}</h2>
          <ul className="flex flex-col divide-y divide-stone-200 rounded-xl border border-stone-200 bg-white shadow-sm">
            {matches.map((c) => (
              <li key={c.providerMatchId}>
                <button
                  type="button"
                  className="flex w-full items-center justify-between gap-2 px-4 py-3 text-left hover:bg-stone-50"
                  onClick={() => onPick(c)}
                >
                  <span>
                    <span className="font-medium">
                      {c.home.providerName} v {c.away.providerName}
                    </span>
                    <span className="block text-xs text-stone-500">
                      {time.format(new Date(c.kickoffUtc))} · {formatResult(c.status, c.score)}
                    </span>
                  </span>
                  {logged.has(c.providerMatchId) && <span className="text-xs text-brand-700">Logged</span>}
                </button>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}
