'use client';

// The grounds page's map explorer: journey facts, filters by year and country,
// a timeline that plays the log back year by year, and switches for the
// journey lines and the visited countries. Everything is worked out in the
// browser from the counted matches the page sends.

import Link from 'next/link';
import { useEffect, useMemo, useState } from 'react';
import type { MapMode } from '@/config/app';
import { countryName, formatKm, formatMatchDate } from '@/lib/format';
import type { LatLng } from '@/lib/geo';
import { explore, explorerOptions, type ExplorerGround, type ExplorerVisit } from '@/lib/map-explorer';
import { journeyLines } from '@/lib/map-lines';
import { useHydrated } from '../useHydrated';
import type { GroundPoint, MapHighlight } from './GroundMap';
import { GroundMapLazy } from './GroundMapLazy';

const STEP_MS = 900;
const card = 'rounded-2xl border border-stone-200 bg-white shadow-sm';
const control = 'w-full rounded-lg border border-stone-300 bg-white px-3 py-2 text-sm disabled:opacity-60';
const heading = 'text-xs font-semibold uppercase tracking-wide text-stone-500';

type Props = {
  visits: readonly ExplorerVisit[];
  home: LatLng | null;
  wishlist: readonly GroundPoint[];
  mode: MapMode;
};

function toPoint(g: ExplorerGround): GroundPoint {
  const place = [g.city, countryName(g.countryCode)].filter(Boolean).join(', ');
  const first = formatMatchDate(g.firstVisit, g.firstVisitPrecision);
  const rows = [place, g.visits > 1 ? `First ${first}, last ${formatMatchDate(g.lastVisit, g.lastVisitPrecision)}` : first];
  if (g.km !== null) rows.push(`${formatKm(g.km)} from home`);
  return { id: g.id, name: g.name, latitude: g.latitude, longitude: g.longitude, visits: g.visits, detail: rows.join('\n') };
}

export function MapExplorer({ visits, home, wishlist, mode }: Props) {
  const hydrated = useHydrated();
  const options = useMemo(() => explorerOptions(visits), [visits]);
  const firstYear = options.years[0];
  const lastYear = options.years.at(-1);

  const [year, setYear] = useState<number | null>(null);
  const [country, setCountry] = useState<string | null>(null);
  const [upToYear, setUpToYear] = useState<number | null>(null);
  const [playing, setPlaying] = useState(false);
  const [showLines, setShowLines] = useState(true);
  const [showCountries, setShowCountries] = useState(true);

  // The timeline replays the log one year per step, then stops at the end.
  useEffect(() => {
    if (!playing || firstYear === undefined || lastYear === undefined) return;
    const timer = setInterval(() => {
      setUpToYear((current) => {
        const next = (current ?? lastYear) + 1;
        if (next >= lastYear) {
          setPlaying(false);
          return null;
        }
        return next;
      });
    }, STEP_MS);
    return () => clearInterval(timer);
  }, [playing, firstYear, lastYear]);

  const view = useMemo(() => explore(visits, { year, country, upToYear }, home), [visits, year, country, upToYear, home]);
  const grounds = useMemo(() => view.grounds.map(toPoint), [view]);
  const farthest = view.facts.farthest;
  const highlight = useMemo<MapHighlight | undefined>(() => {
    const point = farthest && grounds.find((g) => g.id === farthest.groundId);
    return point ? { ...point, label: 'Farthest from home' } : undefined;
  }, [farthest, grounds]);
  const lines = useMemo(() => (home ? journeyLines(home, grounds) : []), [home, grounds]);
  const origin = useMemo(() => (home ? { ...home, label: 'Home' } : undefined), [home]);

  const timeline = year === null && firstYear !== undefined && lastYear !== undefined && firstYear < lastYear;
  const shownYear = upToYear ?? lastYear;
  const filtered = year !== null || country !== null || upToYear !== null;

  function play() {
    if (playing) {
      setPlaying(false);
      return;
    }
    setUpToYear(firstYear ?? null); // start from the beginning
    setPlaying(true);
  }

  function reset() {
    setPlaying(false);
    setYear(null);
    setCountry(null);
    setUpToYear(null);
  }

  const period = [
    year !== null ? `In ${year}` : upToYear !== null ? `Up to ${upToYear}` : 'All years',
    country ? countryName(country) : 'all countries',
  ].join(' · ');

  return (
    <section aria-label="Map explorer" className="flex flex-col gap-4">
      <div className={`${card} flex flex-col gap-3 p-4 sm:p-5`}>
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="text-lg font-semibold">Journey facts</h2>
          <p className="text-sm text-stone-500" aria-live="polite">
            {period}
          </p>
        </div>
        <dl aria-label="Journey facts" className="grid grid-cols-2 gap-x-4 gap-y-3 sm:grid-cols-3 lg:grid-cols-6">
          <Fact label="Grounds" value={String(view.facts.grounds)} />
          <Fact label="Matches" value={String(view.facts.matches)} />
          <Fact label={view.facts.countries === 1 ? 'Country' : 'Countries'} value={String(view.facts.countries)} />
          {/* Without a year or the timeline, every ground is "new": nothing to tell. */}
          {(year !== null || upToYear !== null) && <Fact label="New grounds" value={String(view.facts.newGrounds)} />}
          {home ? (
            <>
              <Fact label="Farthest from home" value={farthest ? formatKm(farthest.km) : '–'} note={farthest?.name} />
              <Fact label="Travelled, there and back" value={view.facts.roundTripKm !== null ? formatKm(view.facts.roundTripKm) : '–'} />
            </>
          ) : (
            <div className="col-span-2 text-sm text-stone-600">
              <Link href="/settings" className="text-brand-700 underline">
                Set a home location
              </Link>{' '}
              to see your farthest trip, distances and lines from home.
            </div>
          )}
        </dl>
      </div>

      <div className="grid gap-4 lg:grid-cols-[15rem_minmax(0,1fr)]">
        <fieldset disabled={!hydrated} className={`${card} flex min-w-0 flex-col gap-5 p-4`}>
          <legend className="sr-only">Map controls</legend>

          <div className="flex flex-col gap-2">
            <h3 className={heading}>Filters</h3>
            <label className="flex flex-col gap-1 text-sm">
              Year
              <select
                className={control}
                value={year ?? ''}
                onChange={(e) => {
                  setPlaying(false);
                  setUpToYear(null);
                  setYear(e.target.value ? Number(e.target.value) : null);
                }}
              >
                <option value="">All years</option>
                {[...options.years].reverse().map((y) => (
                  <option key={y} value={y}>
                    {y}
                  </option>
                ))}
              </select>
            </label>
            <label className="flex flex-col gap-1 text-sm">
              Country
              <select className={control} value={country ?? ''} onChange={(e) => setCountry(e.target.value || null)}>
                <option value="">All countries</option>
                {options.countries.map((c) => (
                  <option key={c} value={c}>
                    {countryName(c)}
                  </option>
                ))}
              </select>
            </label>
            <button
              type="button"
              onClick={reset}
              disabled={!filtered && !playing}
              className="rounded-lg border border-stone-300 px-3 py-1.5 text-sm font-medium text-stone-700 hover:bg-stone-50 disabled:opacity-50"
            >
              Reset filters
            </button>
          </div>

          {timeline && (
            <div className="flex flex-col gap-2">
              <h3 className={heading}>Timeline</h3>
              <label className="flex flex-col gap-1 text-sm">
                <span>
                  Grounds up to <strong>{shownYear}</strong>
                </span>
                <input
                  type="range"
                  min={firstYear}
                  max={lastYear}
                  step={1}
                  value={shownYear}
                  onChange={(e) => {
                    setPlaying(false);
                    const value = Number(e.target.value);
                    setUpToYear(value >= lastYear ? null : value);
                  }}
                  className="accent-brand-600"
                />
              </label>
              <div className="flex justify-between text-xs text-stone-500" aria-hidden="true">
                <span>{firstYear}</span>
                <span>{lastYear}</span>
              </div>
              <button
                type="button"
                onClick={play}
                className="rounded-lg bg-brand-700 px-3 py-1.5 text-sm font-semibold text-white hover:bg-brand-800 disabled:opacity-60"
              >
                {playing ? 'Pause' : `Play ${firstYear} to ${lastYear}`}
              </button>
            </div>
          )}

          <div className="flex flex-col gap-2">
            <h3 className={heading}>Show</h3>
            {home && (
              <label className="flex items-center gap-2 text-sm text-stone-700">
                <input type="checkbox" checked={showLines} onChange={(e) => setShowLines(e.target.checked)} className="accent-brand-600" />
                Lines from home
              </label>
            )}
            <label className="flex items-center gap-2 text-sm text-stone-700">
              <input
                type="checkbox"
                checked={showCountries}
                onChange={(e) => setShowCountries(e.target.checked)}
                className="accent-brand-600"
              />
              Visited countries
            </label>
          </div>
        </fieldset>

        <div className="flex min-w-0 flex-col gap-2">
          <GroundMapLazy
            mode={mode}
            grounds={grounds}
            wishlist={wishlist}
            lines={lines}
            origin={origin}
            showLines={showLines}
            highlight={highlight}
            countries={showCountries ? view.shadedCountries : []}
            fitKey={`${year ?? ''}|${country ?? ''}`}
            tall
            legend
            showWhenEmpty
          />
          {view.grounds.length === 0 && <p className="text-sm text-stone-600">No matches for these filters.</p>}
        </div>
      </div>
    </section>
  );
}

function Fact({ label, value, note }: { label: string; value: string; note?: string }) {
  return (
    <div className="flex min-w-0 flex-col">
      <dt className="text-xs font-semibold uppercase tracking-wide text-stone-500">{label}</dt>
      <dd className="text-xl font-bold text-brand-900">{value}</dd>
      {note && <dd className="truncate text-xs text-stone-500">{note}</dd>}
    </div>
  );
}
