'use client';

// The confirm step: check the suggested ground (or pick one), link any team
// the catalog doesn't know yet, then "Log". With check-in on, "Log" first
// compares the browser's position with the ground's.

import { useState } from 'react';
import type { CatalogHit } from '@/lib/catalog-search';
import { formatResult } from '@/lib/format';
import type { AttendanceInput, Candidate, CandidateTeam } from '@/lib/types';
import { StoreError, type AttendanceStore } from '@/stores/attendance-store';
import { CheckInToggle, useCheckIn } from './CheckIn';
import { EntityPicker } from './EntityPicker';

type Props = {
  store: AttendanceStore;
  candidate: Candidate;
  busy: boolean;
  onLog: (input: AttendanceInput) => void;
  onBack: () => void;
};

export function ConfirmMatch({ store, candidate, busy, onLog, onBack }: Props) {
  const [home, setHome] = useState<CandidateTeam>(candidate.home);
  const [away, setAway] = useState<CandidateTeam>(candidate.away);
  const suggested = candidate.suggestedGround;
  const [ground, setGround] = useState<CatalogHit | null>(
    suggested ? { kind: 'ground', id: suggested.groundId, name: suggested.groundName, detail: '' } : null,
  );
  const [groundSource, setGroundSource] = useState(suggested ? suggested.groundSource : 'user');
  const [error, setError] = useState<string | null>(null);
  const [locating, setLocating] = useState(false);
  const checkIn = useCheckIn(store, candidate.localDate);

  async function link(side: 'home' | 'away', team: CandidateTeam, hit: CatalogHit | null) {
    if (!hit) return;
    setError(null);
    try {
      await store.linkProviderTeam(team.footballDataTeamId, hit.id);
      const linked = { ...team, teamId: hit.id };
      if (side === 'away') {
        setAway(linked);
        return;
      }
      setHome(linked);
      if (!ground) {
        const groundId = await store.suggestHomeGround(hit.id, candidate.localDate);
        const groundHit = groundId ? await store.catalogEntry(groundId, 'ground') : null;
        if (groundHit) {
          setGround(groundHit);
          setGroundSource('home_ground_history');
        }
      }
    } catch (e) {
      setError(e instanceof StoreError ? e.message : 'Linking failed.');
    }
  }

  async function log() {
    if (!home.teamId || !away.teamId || !ground) return;
    setError(null);
    setLocating(checkIn.available && checkIn.enabled);
    const check = await checkIn.verify(ground.id);
    setLocating(false);
    if ('error' in check) {
      setError(check.error);
      return;
    }
    onLog({
      localDate: candidate.localDate,
      datePrecision: 'day',
      kickoffUtc: candidate.kickoffUtc,
      homeTeamId: home.teamId,
      awayTeamId: away.teamId,
      groundId: ground.id,
      groundSource,
      competitionId: candidate.competitionId,
      status: candidate.status,
      score: candidate.score,
      source: 'lookup',
      sourceMatchId: candidate.providerMatchId,
      ...(check.checkedIn && { checkedIn: true }),
    });
  }

  const ready = !!(home.teamId && away.teamId && ground);

  return (
    <section aria-label="Confirm match" className="flex flex-col gap-4 rounded-xl border border-stone-200 bg-white p-4 shadow-sm">
      <header>
        <h2 className="text-lg font-semibold">
          {home.providerName} v {away.providerName}
        </h2>
        <p className="text-sm text-stone-600">{formatResult(candidate.status, candidate.score)}</p>
      </header>

      {[
        ['home', home] as const,
        ['away', away] as const,
      ].map(([side, team]) =>
        team.teamId ? null : (
          <div key={side} className="flex flex-col gap-1 rounded-md bg-amber-50 p-3">
            <p className="text-sm text-amber-900">
              “{team.providerName}” isn’t linked to a team yet. Link it once and future lookups find it.
            </p>
            <EntityPicker
              label={`Link ${team.providerName}`}
              kind="team"
              store={store}
              value={null}
              onChange={(hit) => link(side, team, hit)}
            />
          </div>
        ),
      )}

      <EntityPicker
        label="Ground"
        kind="ground"
        store={store}
        value={ground}
        onChange={(hit) => {
          setGround(hit);
          setGroundSource('user');
        }}
        note={groundSource === 'home_ground_history' ? 'The home team’s ground on this date' : undefined}
      />

      <CheckInToggle checkIn={checkIn} />

      {error && (
        <p role="alert" className="text-sm text-red-700">
          {error}
        </p>
      )}
      <div className="flex gap-2">
        <button
          type="button"
          disabled={!ready || busy || locating}
          onClick={log}
          className="flex-1 rounded-md bg-brand-700 px-4 py-3 font-medium text-white disabled:opacity-60"
        >
          {locating ? 'Checking location…' : busy ? 'Saving…' : 'Log'}
        </button>
        <button type="button" onClick={onBack} className="px-4 py-3">
          Back
        </button>
      </div>
    </section>
  );
}
