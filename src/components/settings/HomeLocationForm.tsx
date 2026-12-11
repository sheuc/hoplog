'use client';

// The private home location, for "distance travelled" on the stats page.
// Stored to 2 decimal places (about 1 km) and never shown publicly.

import { useRouter } from 'next/navigation';
import { useState } from 'react';

type ActionResult = { ok: true } | { error: string };

type Props = {
  initial: { latitude: number; longitude: number } | null;
  setHomeLocation: (latitude: number | null, longitude: number | null) => Promise<ActionResult>;
};

const field = 'w-32 rounded-md border border-stone-300 bg-white px-3 py-2';
const button = 'rounded-md bg-brand-700 px-3 py-2 text-sm text-white disabled:opacity-60';

export function HomeLocationForm({ initial, setHomeLocation }: Props) {
  const router = useRouter();
  const [latitude, setLatitude] = useState(initial ? String(initial.latitude) : '');
  const [longitude, setLongitude] = useState(initial ? String(initial.longitude) : '');
  const [message, setMessage] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function save(lat: number | null, lon: number | null, done: string) {
    setBusy(true);
    setMessage(null);
    const result = await setHomeLocation(lat, lon).catch(() => ({ error: 'That didn’t work. Try again.' }));
    setBusy(false);
    setMessage('error' in result ? result.error : done);
    if ('ok' in result) router.refresh();
  }

  function locateMe() {
    if (!('geolocation' in navigator)) {
      setMessage('This browser can’t share a location. Enter the numbers instead.');
      return;
    }
    setBusy(true);
    setMessage('Finding your location…');
    navigator.geolocation.getCurrentPosition(
      (position) => {
        const lat = Math.round(position.coords.latitude * 100) / 100;
        const lon = Math.round(position.coords.longitude * 100) / 100;
        setLatitude(String(lat));
        setLongitude(String(lon));
        void save(lat, lon, 'Home location saved.');
      },
      () => {
        setBusy(false);
        setMessage('Your location couldn’t be found. Enter the numbers instead.');
      },
      { timeout: 15_000, maximumAge: 600_000 },
    );
  }

  return (
    <section aria-label="Home location" className="flex flex-col gap-2">
      <h2 className="text-sm font-medium">Home location</h2>
      <p className="text-sm text-stone-600">
        For “distance travelled” on your stats page. Saved to about 1 km and never shown on your public profile.
      </p>
      {/* Polite, but not role="status": the page's main status line is SettingsForm's. */}
      <p aria-live="polite" className="min-h-5 text-sm text-brand-800">
        {message}
      </p>
      <form
        className="flex flex-wrap items-end gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          const lat = Number(latitude);
          const lon = Number(longitude);
          if (latitude.trim() === '' || longitude.trim() === '' || Number.isNaN(lat) || Number.isNaN(lon)) {
            setMessage('Enter both numbers, such as 51.51 and -0.13.');
            return;
          }
          void save(lat, lon, 'Home location saved.');
        }}
      >
        <label className="flex flex-col gap-1 text-sm">
          Latitude
          <input className={field} inputMode="decimal" value={latitude} onChange={(e) => setLatitude(e.target.value)} />
        </label>
        <label className="flex flex-col gap-1 text-sm">
          Longitude
          <input className={field} inputMode="decimal" value={longitude} onChange={(e) => setLongitude(e.target.value)} />
        </label>
        <button type="submit" className={button} disabled={busy}>
          Save
        </button>
      </form>
      <div className="flex flex-wrap gap-3 text-sm">
        <button type="button" className="text-brand-700 underline disabled:opacity-60" disabled={busy} onClick={locateMe}>
          Use my current location
        </button>
        {initial && (
          <button
            type="button"
            className="text-stone-600 underline disabled:opacity-60"
            disabled={busy}
            onClick={() => {
              setLatitude('');
              setLongitude('');
              void save(null, null, 'Home location removed.');
            }}
          >
            Remove
          </button>
        )}
      </div>
    </section>
  );
}
