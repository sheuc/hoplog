'use client';

// Import matches pasted from a spreadsheet: paste, check the teams it found,
// import, and undo if it went wrong. Team names are matched in the browser
// with the same catalog search as the log screen; anything unsure is left
// for the user to pick. Grounds come from the home team's ground on the date.

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { EntityPicker } from '@/components/logging/EntityPicker';
import type { CatalogHit } from '@/lib/catalog-search';
import { formatMatchDate } from '@/lib/format';
import { normalizeName } from '@/lib/normalize';
import { parseSheet, SHEET_ROWS_MAX, type DateOrder, type ParsedSheet } from '@/lib/sheet-import';
import { todayUtc } from '@/lib/timezone';
import { ServerStore } from '@/stores/server-store';
import { useHydrated } from '../useHydrated';

type RowOutcome =
  | { line: number; outcome: 'created'; id: string }
  | { line: number; outcome: 'already-logged' | 'possible-duplicate' | 'no-ground' | 'invalid'; reason: string };

type ImportRow = {
  line: number;
  localDate: string;
  homeTeamId: string;
  awayTeamId: string;
  score: [number, number] | null;
  competition: string | null;
};

type Props = {
  importSheet: (rows: ImportRow[]) => Promise<{ ok: true; outcomes: RowOutcome[] } | { error: string }>;
  undoSheetImport: (ids: string[]) => Promise<{ ok: true } | { error: string }>;
};

/** A team per distinct name: chosen (by match or by the user) or not yet. */
type Teams = Map<string, { name: string; hit: CatalogHit | null; unsure: boolean }>;

const button = 'rounded-xl bg-brand-700 px-4 py-2 text-sm font-semibold text-white disabled:opacity-60';
const EXAMPLE = 'Date\tHome\tAway\tScore\n12/02/2023\tNewcastle United\tSunderland\t3-0\n9 Mar 2024\tArsenal\tTottenham Hotspur\t2-2';
const PREVIEW_ROWS = 100;

/** The catalog's team for a name when it's clear: an exact name, or the only hit. */
function pickTeam(name: string, hits: readonly CatalogHit[]): { hit: CatalogHit | null; unsure: boolean } {
  const exact = hits.filter((h) => normalizeName(h.name) === normalizeName(name));
  if (exact.length === 1) return { hit: exact[0]!, unsure: false };
  if (hits.length === 1) return { hit: hits[0]!, unsure: false };
  return { hit: null, unsure: hits.length > 1 };
}

export function SheetImporter({ importSheet, undoSheetImport }: Props) {
  const router = useRouter();
  const [store] = useState(() => new ServerStore());
  const [text, setText] = useState('');
  const [dateOrder, setDateOrder] = useState<DateOrder | undefined>(undefined);
  const [sheet, setSheet] = useState<ParsedSheet | null>(null);
  const [teams, setTeams] = useState<Teams>(new Map());
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [outcomes, setOutcomes] = useState<RowOutcome[] | null>(null);
  const [undone, setUndone] = useState(false);
  const hydrated = useHydrated();

  async function read(order = dateOrder) {
    setBusy(true);
    setMessage(null);
    const parsed = parseSheet(text, { today: todayUtc(), dateOrder: order });
    const names = [...new Set(parsed.rows.flatMap((r) => [r.homeName, r.awayName]))];
    const next: Teams = new Map();
    try {
      for (const name of names) {
        const key = normalizeName(name);
        const known = teams.get(key);
        if (known) next.set(key, known);
        else next.set(key, { name, ...pickTeam(name, await store.searchCatalog(name, 'team')) });
      }
    } catch {
      setBusy(false);
      setMessage('The team list couldn’t be loaded. Check your connection and try again.');
      return;
    }
    setTeams(next);
    setSheet(parsed);
    setBusy(false);
    if (parsed.rows.length === 0) setMessage('No matches found in that. Check it has a date and two teams on each line.');
  }

  function choose(key: string, hit: CatalogHit | null) {
    setTeams((current) => new Map(current).set(key, { ...current.get(key)!, hit, unsure: false }));
  }

  const teamOf = (name: string) => teams.get(normalizeName(name))?.hit ?? null;
  const ready = (sheet?.rows ?? []).filter((r) => teamOf(r.homeName) && teamOf(r.awayName));
  const missing = [...teams.entries()].filter(([, t]) => !t.hit);

  async function runImport() {
    setBusy(true);
    setMessage(null);
    const rows: ImportRow[] = ready.map((r) => ({
      line: r.line,
      localDate: r.localDate,
      homeTeamId: teamOf(r.homeName)!.id,
      awayTeamId: teamOf(r.awayName)!.id,
      score: r.score,
      competition: r.competition,
    }));
    const result = await importSheet(rows).catch(() => ({ error: 'The import didn’t finish. Check your matches, then try again.' }));
    setBusy(false);
    if ('error' in result) return setMessage(result.error);
    setOutcomes(result.outcomes);
    router.refresh();
  }

  const created = (outcomes ?? []).filter((o) => o.outcome === 'created');
  const skipped = (outcomes ?? []).filter((o): o is Extract<RowOutcome, { reason: string }> => o.outcome !== 'created');

  async function undo() {
    setBusy(true);
    const result = await undoSheetImport(created.map((o) => (o as { id: string }).id)).catch(() => ({ error: 'Undo didn’t work. Try again.' }));
    setBusy(false);
    if ('error' in result) return setMessage(result.error);
    setUndone(true);
    setMessage(`Undone: ${created.length} ${created.length === 1 ? 'match' : 'matches'} removed.`);
    router.refresh();
  }

  if (outcomes) {
    return (
      <div className="flex flex-col gap-4">
        <p role="status" className="text-brand-800">
          {message ?? `Imported ${created.length} ${created.length === 1 ? 'match' : 'matches'}.`}
        </p>
        {skipped.length > 0 && !undone && (
          <section aria-label="Not imported" className="flex flex-col gap-2">
            <h2 className="font-semibold">Not imported ({skipped.length})</h2>
            <ul className="flex flex-col gap-1 text-sm text-stone-600">
              {skipped.map((o) => (
                <li key={o.line}>
                  Line {o.line}: {o.reason}
                </li>
              ))}
            </ul>
          </section>
        )}
        <div className="flex flex-wrap gap-3">
          {created.length > 0 && !undone && (
            <button type="button" onClick={undo} disabled={busy} className="rounded-xl border border-stone-300 bg-white px-4 py-2 text-sm font-semibold text-stone-700">
              Undo import
            </button>
          )}
          <Link href="/matches" className={button}>
            See your matches
          </Link>
          <button
            type="button"
            className="text-sm text-brand-700 underline"
            onClick={() => {
              setOutcomes(null);
              setSheet(null);
              setText('');
              setUndone(false);
              setMessage(null);
            }}
          >
            Import more
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-6">
      <form
        aria-label="Paste matches"
        className="flex flex-col gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          void read();
        }}
      >
        <label className="flex flex-col gap-1">
          <span className="text-sm font-medium">Rows from your spreadsheet</span>
          <span className="text-xs text-stone-500">
            Copy the cells (with or without a header row) and paste them here. Columns: date, home team, away team, then score and
            competition if you have them. Up to {SHEET_ROWS_MAX} matches at a time.
          </span>
          <textarea
            value={text}
            onChange={(e) => setText(e.target.value)}
            rows={8}
            placeholder={EXAMPLE}
            className="rounded-md border border-stone-300 bg-white px-3 py-2 font-mono text-sm"
          />
        </label>
        <button type="submit" className={`${button} self-start`} disabled={busy || !hydrated || !text.trim()}>
          Read rows
        </button>
      </form>

      <p aria-live="polite" className="min-h-5 text-sm text-brand-800">
        {busy ? 'Working…' : message}
      </p>

      {sheet && sheet.rows.length > 0 && (
        <>
          <p className="text-sm text-stone-700">
            Read {sheet.rows.length} {sheet.rows.length === 1 ? 'match' : 'matches'}
            {sheet.problems.length > 0 && `; ${sheet.problems.length} ${sheet.problems.length === 1 ? 'line' : 'lines'} skipped`}.
          </p>

          {sheet.dateOrderGuessed && (
            <fieldset className="flex flex-col gap-1 rounded-md bg-amber-50 p-3 text-sm">
              <legend className="font-medium">Which comes first in your dates?</legend>
              {(
                [
                  ['day-first', 'Day, then month (9/3 is 9 March)'],
                  ['month-first', 'Month, then day (3/9 is 9 March)'],
                ] as const
              ).map(([value, label]) => (
                <label key={value} className="flex items-center gap-2">
                  <input
                    type="radio"
                    name="date-order"
                    checked={sheet.dateOrder === value}
                    onChange={() => {
                      setDateOrder(value);
                      void read(value);
                    }}
                  />
                  {label}
                </label>
              ))}
            </fieldset>
          )}

          {sheet.problems.length > 0 && (
            <details className="text-sm">
              <summary className="cursor-pointer text-stone-700">Skipped lines</summary>
              <ul className="mt-2 flex flex-col gap-1 text-stone-600">
                {sheet.problems.map((p) => (
                  <li key={p.line}>
                    Line {p.line}: {p.reason}
                  </li>
                ))}
              </ul>
            </details>
          )}

          <section aria-label="Teams" className="flex flex-col gap-3">
            <h2 className="font-semibold">Teams</h2>
            <p className="text-sm text-stone-600">
              {missing.length === 0
                ? 'Every team name matched a team.'
                : `${missing.length} ${missing.length === 1 ? 'name needs' : 'names need'} a team. Rows without both teams are left out.`}
            </p>
            <ul className="flex flex-col gap-3">
              {[...teams.entries()]
                .sort(([, a], [, b]) => Number(!!a.hit) - Number(!!b.hit))
                .map(([key, team]) => (
                  <li key={key} className="flex flex-col gap-1">
                    <EntityPicker
                      label={`Team for “${team.name}”`}
                      kind="team"
                      store={store}
                      value={team.hit}
                      onChange={(hit) => choose(key, hit)}
                      note={team.unsure && !team.hit ? 'Several teams match this name. Search to pick one.' : undefined}
                    />
                  </li>
                ))}
            </ul>
          </section>

          <section aria-label="Preview" className="flex flex-col gap-2">
            <h2 className="font-semibold">Preview</h2>
            <div className="overflow-x-auto rounded-xl border border-stone-200 bg-white shadow-sm">
              <table className="w-full text-sm">
                <thead className="text-left text-xs uppercase tracking-wide text-stone-500">
                  <tr>
                    <th scope="col" className="px-3 py-2">Date</th>
                    <th scope="col" className="px-3 py-2">Match</th>
                    <th scope="col" className="px-3 py-2">Score</th>
                    <th scope="col" className="px-3 py-2">Competition</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-stone-100">
                  {sheet.rows.slice(0, PREVIEW_ROWS).map((r) => {
                    const home = teamOf(r.homeName);
                    const away = teamOf(r.awayName);
                    return (
                      <tr key={r.line} className={home && away ? '' : 'text-stone-400'}>
                        <td className="whitespace-nowrap px-3 py-1.5">{formatMatchDate(r.localDate, 'day')}</td>
                        <td className="px-3 py-1.5">
                          {home?.name ?? r.homeName} v {away?.name ?? r.awayName}
                          {!(home && away) && <span className="ml-1 text-xs">(needs a team)</span>}
                        </td>
                        <td className="px-3 py-1.5 tabular-nums">{r.score ? `${r.score[0]}–${r.score[1]}` : ''}</td>
                        <td className="px-3 py-1.5">{r.competition ?? ''}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            {sheet.rows.length > PREVIEW_ROWS && (
              <p className="text-xs text-stone-500">And {sheet.rows.length - PREVIEW_ROWS} more.</p>
            )}
          </section>

          <div className="flex flex-col gap-1">
            <button type="button" className={`${button} self-start`} disabled={busy || ready.length === 0} onClick={runImport}>
              Import {ready.length} {ready.length === 1 ? 'match' : 'matches'}
            </button>
            <p className="text-xs text-stone-500">
              Each match is placed at the home team’s ground on that date. Matches already in your log are left out. You can undo
              the whole import straight after.
            </p>
          </div>
        </>
      )}
    </div>
  );
}
