'use client';

// Demo mode: the real logging screen and profile view over BrowserStore.
// Everything is kept in this browser's IndexedDB; nothing is sent to /api/*.

import { useCallback, useEffect, useState } from 'react';
import { LogScreen } from '@/components/logging/LogScreen';
import { ProfileView } from '@/components/profile/ProfileView';
import { MAP_MODE } from '@/config/app';
import { summarizeProfile, type ProfileSummary } from '@/lib/profile';
import { BrowserStore, type DemoCandidates } from '@/stores/browser-store';
import candidates from './candidates.json';

// JSON imports widen tuples (score pairs) to number[]. The file is written by
// scripts/build-demo.ts from Candidate values, and CI rebuilds it to check.
const demo = candidates as unknown as DemoCandidates;
const noMatchPage = () => null;

export function DemoClient() {
  const [store] = useState(() => new BrowserStore(demo));
  const [summary, setSummary] = useState<ProfileSummary | null>(null);
  // Bumped by "Reset demo" so the logging screen starts over.
  const [generation, setGeneration] = useState(0);

  const refresh = useCallback(() => {
    Promise.all([store.profileRows(), store.checklistDefs()]).then(
      ([rows, checklists]) => setSummary(summarizeProfile(rows, 'private', { checklists })),
      () => setSummary(summarizeProfile([], 'private')),
    );
  }, [store]);

  useEffect(refresh, [refresh]);

  async function reset() {
    await store.reset();
    setGeneration((g) => g + 1);
    refresh();
  }

  return (
    <div className="flex flex-col gap-8">
      <div role="note" className="flex flex-wrap items-center justify-between gap-2 rounded-md bg-amber-100 p-3 text-sm text-amber-900">
        <p>Sample data: the fixtures and results are made up. What you log stays in this browser.</p>
        <button type="button" className="rounded-md border border-amber-800 px-3 py-1" onClick={reset}>
          Reset demo
        </button>
      </div>

      <section aria-label="Log a match" className="flex flex-col gap-3">
        <h2 className="text-xl font-semibold">Log a match</h2>
        <LogScreen
          key={generation}
          store={store}
          initialDate={demo.dates[0]!}
          presetDates={demo.dates}
          matchHref={noMatchPage}
          onSaved={refresh}
        />
      </section>

      {summary && <ProfileView title="Your demo grounds" summary={summary} mapMode={MAP_MODE} headingLevel={2} />}
    </div>
  );
}
