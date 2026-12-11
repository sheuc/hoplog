'use client';

// Enter a match by hand: date, teams, ground (suggested from the home team's
// ground on that date), competition, status and score. Also the edit form.

import { useEffect, useState } from 'react';
import type { CatalogHit } from '@/lib/catalog-search';
import type { CatalogJsonCompetition } from '@/lib/catalog-json';
import { STATUS_LABELS } from '@/lib/format';
import {
  ATTENDANCE_STATUSES,
  SCORED_STATUSES,
  type AttendanceInput,
  type AttendanceStatus,
  type DatePrecision,
  type GroundSource,
  type Issue,
  type Score,
} from '@/lib/types';
import type { AttendanceStore } from '@/stores/attendance-store';
import { CheckInToggle, useCheckIn } from './CheckIn';
import { EntityPicker } from './EntityPicker';
import { RatingInput } from './RatingInput';

/** What the form produces; the caller adds `source` (and confirmation). */
export type ManualEntry = Omit<AttendanceInput, 'source' | 'sourceMatchId' | 'kickoffUtc' | 'confirmNearDuplicate'>;

export type ManualEntryInitial = {
  localDate: string;
  datePrecision?: DatePrecision;
  home?: CatalogHit | null;
  away?: CatalogHit | null;
  ground?: CatalogHit | null;
  groundSource?: GroundSource;
  competitionId?: string | null;
  status?: AttendanceStatus;
  score?: Score | null;
  stageLabel?: string | null;
  notes?: string | null;
  rating?: number | null;
};

type Props = {
  store: AttendanceStore;
  initial: ManualEntryInitial;
  submitLabel: string;
  busy: boolean;
  /** Problems from the server, shown next to their fields. */
  issues: Issue[];
  onSubmit: (entry: ManualEntry) => void;
  /** Offer check-in (new matches only, not the edit form). */
  allowCheckIn?: boolean;
};

type Pair = [string, string];
const pairOf = (p?: [number, number]): Pair => (p ? [String(p[0]), String(p[1])] : ['', '']);

/** Stored dates for approximate precision start on the 1st (of January). */
function startOfPrecision(date: string, precision: DatePrecision): string {
  if (precision === 'month') return `${date.slice(0, 7)}-01`;
  if (precision === 'year') return `${date.slice(0, 4)}-01-01`;
  return date;
}

const field = 'rounded-md border border-stone-300 bg-white px-3 py-2';

export function ManualEntryForm({ store, initial, submitLabel, busy, issues, onSubmit, allowCheckIn = false }: Props) {
  const [localDate, setLocalDate] = useState(initial.localDate);
  const [precision, setPrecision] = useState<DatePrecision>(initial.datePrecision ?? 'day');
  const [home, setHome] = useState<CatalogHit | null>(initial.home ?? null);
  const [away, setAway] = useState<CatalogHit | null>(initial.away ?? null);
  const [ground, setGround] = useState<CatalogHit | null>(initial.ground ?? null);
  const [groundSource, setGroundSource] = useState<GroundSource>(initial.groundSource ?? 'user');
  const [competitionId, setCompetitionId] = useState(initial.competitionId ?? '');
  const [status, setStatus] = useState<AttendanceStatus>(initial.status ?? 'played');
  const [rt, setRt] = useState<Pair>(pairOf(initial.score?.rt));
  const [et, setEt] = useState<Pair>(pairOf(initial.score?.et));
  const [pen, setPen] = useState<Pair>(pairOf(initial.score?.pen));
  const [stageLabel, setStageLabel] = useState(initial.stageLabel ?? '');
  const [notes, setNotes] = useState(initial.notes ?? '');
  const [rating, setRating] = useState<number | null>(initial.rating ?? null);
  const [locating, setLocating] = useState(false);
  const checkIn = useCheckIn(store, precision === 'day' ? localDate : '');
  const [competitions, setCompetitions] = useState<CatalogJsonCompetition[]>([]);
  const [localError, setLocalError] = useState<string | null>(null);

  useEffect(() => {
    store.competitions().then(setCompetitions, () => setCompetitions([]));
  }, [store]);

  const errorFor = (name: string) =>
    issues
      .filter((i) => i.path[0] === name)
      .map((i) => i.message)
      .join('. ') || undefined;
  const otherIssues = issues.filter(
    (i) => !['homeTeamId', 'awayTeamId', 'groundId', 'localDate', 'score'].includes(String(i.path[0])),
  );

  /** Suggests the home team's ground on the date, unless the user picked one. */
  async function suggestGround(team: CatalogHit | null, date: string, userPicked: boolean) {
    if (!team || userPicked) return;
    const groundId = await store.suggestHomeGround(team.id, date).catch(() => null);
    const hit = groundId ? await store.catalogEntry(groundId, 'ground') : null;
    if (hit) {
      setGround(hit);
      setGroundSource('home_ground_history');
    }
  }

  const userPickedGround = ground !== null && groundSource === 'user';

  function changeHome(hit: CatalogHit | null) {
    setHome(hit);
    void suggestGround(hit, localDate, userPickedGround);
  }

  function changeDate(date: string) {
    setLocalDate(date);
    if (date) void suggestGround(home, date, userPickedGround);
  }

  function changeGround(hit: CatalogHit | null) {
    setGround(hit);
    setGroundSource('user');
  }

  function readPair(pair: Pair, label: string): [number, number] | undefined | 'error' {
    const [h, a] = pair.map((s) => s.trim());
    if (!h && !a) return undefined;
    if (!h || !a || !/^\d+$/.test(h) || !/^\d+$/.test(a)) {
      setLocalError(`Enter both ${label} numbers, or neither.`);
      return 'error';
    }
    return [Number(h), Number(a)];
  }

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setLocalError(null);
    if (!home || !away || !ground) {
      setLocalError('Choose both teams and the ground.');
      return;
    }
    let score: Score | null = null;
    if (SCORED_STATUSES.has(status)) {
      const r = readPair(rt, 'score');
      const e = readPair(et, 'extra-time');
      const p = readPair(pen, 'penalty');
      if (r === 'error' || e === 'error' || p === 'error') return;
      if (r) score = { rt: r, ...(e && { et: e }), ...(p && { pen: p }) };
      else if (e || p) {
        setLocalError('Extra time and penalties need the score after 90 minutes.');
        return;
      }
    }
    let checkedIn = false;
    if (allowCheckIn) {
      setLocating(checkIn.available && checkIn.enabled);
      const check = await checkIn.verify(ground.id);
      setLocating(false);
      if ('error' in check) {
        setLocalError(check.error);
        return;
      }
      checkedIn = check.checkedIn;
    }
    onSubmit({
      localDate: startOfPrecision(localDate, precision),
      datePrecision: precision,
      homeTeamId: home.id,
      awayTeamId: away.id,
      groundId: ground.id,
      groundSource,
      competitionId: competitionId || null,
      stageLabel: stageLabel.trim() || null,
      status,
      score,
      notes: notes.trim() || null,
      rating,
      // A checked-in match needs an exact date, so a change of precision clears it.
      ...(checkedIn ? { checkedIn: true } : precision !== 'day' && { checkedIn: false }),
    });
  }

  const scored = SCORED_STATUSES.has(status);

  return (
    <form onSubmit={submit} aria-label="Match details" className="flex flex-col gap-4">
      <div className="flex gap-2">
        <label className="flex flex-1 flex-col gap-1">
          <span className="text-sm font-medium text-stone-700">Date</span>
          <input type="date" required className={field} value={localDate} onChange={(e) => changeDate(e.target.value)} />
        </label>
        <label className="flex flex-col gap-1">
          <span className="text-sm font-medium text-stone-700">Exact?</span>
          <select className={field} value={precision} onChange={(e) => setPrecision(e.target.value as DatePrecision)}>
            <option value="day">Exact day</option>
            <option value="month">Month only</option>
            <option value="year">Year only</option>
          </select>
        </label>
      </div>
      {errorFor('localDate') && <p className="text-sm text-red-700">{errorFor('localDate')}</p>}

      <EntityPicker label="Home team" kind="team" store={store} value={home} onChange={changeHome} error={errorFor('homeTeamId')} />
      <EntityPicker label="Away team" kind="team" store={store} value={away} onChange={setAway} error={errorFor('awayTeamId')} />
      <EntityPicker
        label="Ground"
        kind="ground"
        store={store}
        value={ground}
        onChange={changeGround}
        note={groundSource === 'home_ground_history' ? 'The home team’s ground on this date' : undefined}
        error={errorFor('groundId')}
      />

      <label className="flex flex-col gap-1">
        <span className="text-sm font-medium text-stone-700">Competition</span>
        <select className={field} value={competitionId} onChange={(e) => setCompetitionId(e.target.value)}>
          <option value="">None or other</option>
          {competitions.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name} ({c.countryCode})
            </option>
          ))}
        </select>
      </label>

      <label className="flex flex-col gap-1">
        <span className="text-sm font-medium text-stone-700">Status</span>
        <select className={field} value={status} onChange={(e) => setStatus(e.target.value as AttendanceStatus)}>
          {ATTENDANCE_STATUSES.map((s) => (
            <option key={s} value={s}>
              {STATUS_LABELS[s]}
            </option>
          ))}
        </select>
      </label>

      {scored && (
        <fieldset className="flex flex-col gap-2">
          <legend className="text-sm font-medium text-stone-700">Score after 90 minutes (leave empty if unknown)</legend>
          <ScorePair label="Score" value={rt} onChange={setRt} />
          <details className="text-sm" open={!!(initial.score?.et || initial.score?.pen)}>
            <summary className="cursor-pointer text-stone-600">Extra time and penalties</summary>
            <div className="mt-2 flex flex-col gap-2">
              <ScorePair label="Goals in extra time" value={et} onChange={setEt} />
              <ScorePair label="Penalty shootout" value={pen} onChange={setPen} />
            </div>
          </details>
          {errorFor('score') && <p className="text-sm text-red-700">{errorFor('score')}</p>}
        </fieldset>
      )}

      <label className="flex flex-col gap-1">
        <span className="text-sm font-medium text-stone-700">Stage (optional)</span>
        <input className={field} value={stageLabel} placeholder="e.g. Play-off final" onChange={(e) => setStageLabel(e.target.value)} />
      </label>
      <RatingInput value={rating} onChange={setRating} />
      <label className="flex flex-col gap-1">
        <span className="text-sm font-medium text-stone-700">Private notes (never shown publicly)</span>
        <textarea className={field} rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} />
      </label>
      {allowCheckIn && <CheckInToggle checkIn={checkIn} />}

      {(localError || otherIssues.length > 0) && (
        <p role="alert" className="text-sm text-red-700">
          {localError ?? otherIssues.map((i) => i.message).join('. ')}
        </p>
      )}
      <button type="submit" disabled={busy || locating} className="rounded-md bg-brand-700 px-4 py-3 font-medium text-white disabled:opacity-60">
        {locating ? 'Checking location…' : busy ? 'Saving…' : submitLabel}
      </button>
    </form>
  );
}

function ScorePair({ label, value, onChange }: { label: string; value: Pair; onChange: (p: Pair) => void }) {
  return (
    <div className="flex items-center gap-2">
      <span className="w-40 text-sm text-stone-600">{label}</span>
      <input
        aria-label={`${label}, home`}
        inputMode="numeric"
        className={`${field} w-16 text-center`}
        value={value[0]}
        onChange={(e) => onChange([e.target.value, value[1]])}
      />
      <span aria-hidden>–</span>
      <input
        aria-label={`${label}, away`}
        inputMode="numeric"
        className={`${field} w-16 text-center`}
        value={value[1]}
        onChange={(e) => onChange([value[0], e.target.value])}
      />
    </div>
  );
}
