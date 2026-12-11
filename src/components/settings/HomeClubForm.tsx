'use client';

// The home club and home city on the overview page. Chosen here, never
// worked out from the log.

import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { EntityPicker } from '@/components/logging/EntityPicker';
import { countryName } from '@/lib/format';
import type { CatalogHit } from '@/lib/catalog-search';
import { ServerStore } from '@/stores/server-store';

type ActionResult = { ok: true } | { error: string };

type Props = {
  initial: { team: { id: string; name: string; countryCode: string } | null; city: string | null };
  setHomeClub: (teamId: string | null, city: string) => Promise<ActionResult>;
};

const field = 'rounded-md border border-stone-300 bg-white px-3 py-2';
const button = 'rounded-md bg-brand-700 px-3 py-2 text-sm text-white disabled:opacity-60';

export function HomeClubForm({ initial, setHomeClub }: Props) {
  const router = useRouter();
  const [store] = useState(() => new ServerStore());
  const [team, setTeam] = useState<CatalogHit | null>(
    initial.team ? { kind: 'team', id: initial.team.id, name: initial.team.name, detail: countryName(initial.team.countryCode) } : null,
  );
  const [city, setCity] = useState(initial.city ?? '');
  const [message, setMessage] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function save() {
    setBusy(true);
    setMessage(null);
    const result = await setHomeClub(team?.id ?? null, city).catch(() => ({ error: 'That didn’t work. Try again.' }));
    setBusy(false);
    setMessage('error' in result ? result.error : 'Home club and city saved.');
    if ('ok' in result) router.refresh();
  }

  return (
    <section aria-label="Home club and city" className="flex flex-col gap-2">
      <h2 className="text-sm font-medium">Home club and city</h2>
      <p className="text-sm text-stone-600">Shown on your overview. Leave either empty to show nothing.</p>
      {/* Polite, but not role="status": the page's main status line is SettingsForm's. */}
      <p aria-live="polite" className="min-h-5 text-sm text-brand-800">
        {message}
      </p>
      <form
        className="flex flex-col gap-3"
        onSubmit={(e) => {
          e.preventDefault();
          void save();
        }}
      >
        <EntityPicker label="Home club" kind="team" store={store} value={team} onChange={setTeam} />
        <label className="flex flex-col gap-1">
          <span className="text-sm font-medium text-stone-700">Home city</span>
          <input className={field} value={city} onChange={(e) => setCity(e.target.value)} maxLength={60} autoComplete="address-level2" />
        </label>
        <button type="submit" className={`${button} self-start`} disabled={busy}>
          Save home club and city
        </button>
      </form>
    </section>
  );
}
