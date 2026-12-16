'use client';

// The grounds map. OpenFreeMap tiles by default; a local outline style (Natural
// Earth land, no tiles) when NEXT_PUBLIC_MAP_MODE=outline, when the tiles
// fail before the first load, or when nothing has loaded in 8 s. Loaded only
// in the browser, through GroundMapLazy.
//
// The map is made once. Later changes to the data (a filter, the timeline
// playing) only replace the sources' data, so the view doesn't jump or reload.

import { LngLatBounds, Map as MapLibre, NavigationControl, Popup, setWorkerUrl, type GeoJSONSource, type StyleSpecification } from 'maplibre-gl';
import 'maplibre-gl/dist/maplibre-gl.css';
import { useEffect, useRef, useState } from 'react';
import type { MapMode } from '@/config/app';
import type { MapLine } from '@/lib/map-lines';

// MapLibre finds its worker next to its own file (import.meta.url), which
// bundling moves. Without this the worker never loads and nothing is drawn:
// the bundler copies the worker file and gives its address here.
setWorkerUrl(new URL('maplibre-gl/dist/maplibre-gl-worker.mjs', import.meta.url).href);

export type GroundPoint = {
  id: string;
  name: string;
  latitude: number;
  longitude: number;
  visits: number;
  /** Extra popup lines, one per "\n", such as the city and first visit. */
  detail?: string;
};

export const TILES_STYLE = 'https://tiles.openfreemap.org/styles/liberty';
const FALLBACK_AFTER_MS = 8_000;
const NO_POINTS: readonly GroundPoint[] = [];
const NO_LINES: readonly MapLine[] = [];
const NO_CODES: readonly string[] = [];

/** Where the lines start, such as the private home location: a small dark dot. */
export type MapOrigin = { latitude: number; longitude: number; label: string };

/** One ground marked on its own, never clustered, such as the farthest from home. */
export type MapHighlight = GroundPoint & { label: string };

export const MAP_COLOURS = {
  ground: '#2846d6', // brand-600
  cluster: '#2137ae', // brand-700
  line: '#3d63ef', // brand-500
  home: '#131b42', // brand-950
  wishlist: '#f59e0b', // amber-500
  highlight: '#e11d48', // rose-600
  country: '#3d63ef',
} as const;

type Shown = 'loading' | 'tiles' | 'outline' | 'unavailable';

type FeatureCollection = { type: 'FeatureCollection'; features: object[] };
const EMPTY: FeatureCollection = { type: 'FeatureCollection', features: [] };

async function outlineStyle(): Promise<StyleSpecification> {
  const style = (await (await fetch('/maps/fallback-style.json')).json()) as StyleSpecification;
  const land = style.sources.land as { type: 'geojson'; data: string };
  land.data = new URL(land.data, window.location.href).href; // MapLibre needs an absolute URL
  return style;
}

// Country shapes for shading, fetched once and only when first needed.
let countryShapes: Promise<FeatureCollection> | null = null;
function loadCountryShapes(): Promise<FeatureCollection> {
  countryShapes ??= fetch('/maps/countries-110m.geojson')
    .then((r) => {
      if (!r.ok) throw new Error(`countries: ${r.status}`);
      return r.json() as Promise<FeatureCollection>;
    })
    .catch((error: unknown) => {
      countryShapes = null; // try again next time
      throw error;
    });
  return countryShapes;
}

function points(grounds: readonly GroundPoint[]): FeatureCollection {
  return {
    type: 'FeatureCollection',
    features: grounds.map((g) => ({
      type: 'Feature',
      properties: { name: g.name, visits: g.visits, detail: g.detail ?? '' },
      geometry: { type: 'Point', coordinates: [g.longitude, g.latitude] },
    })),
  };
}

function lineFeatures(lines: readonly MapLine[]): FeatureCollection {
  return {
    type: 'FeatureCollection',
    features: lines.map((l) => ({
      type: 'Feature',
      properties: { label: l.label, weight: l.weight },
      geometry: { type: 'LineString', coordinates: l.path },
    })),
  };
}

function originFeatures(origin: MapOrigin | undefined, lines: readonly MapLine[]): FeatureCollection {
  if (!origin || lines.length === 0) return EMPTY;
  return {
    type: 'FeatureCollection',
    features: [{ type: 'Feature', properties: { label: origin.label }, geometry: { type: 'Point', coordinates: [origin.longitude, origin.latitude] } }],
  };
}

type MapData = {
  grounds: readonly GroundPoint[];
  wishlist: readonly GroundPoint[];
  lines: readonly MapLine[];
  origin: MapOrigin | undefined;
  highlight: MapHighlight | undefined;
  countries: readonly string[];
  showLines: boolean;
};

/** Every source and layer, bottom to top, empty at first. Run on each new style. */
function addLayers(map: MapLibre) {
  const firstSymbol = map.getStyle().layers.find((l) => l.type === 'symbol')?.id;
  map.addSource('countries', { type: 'geojson', data: EMPTY });
  // Under the base map's labels, so place names stay readable.
  map.addLayer(
    {
      id: 'countries',
      type: 'fill',
      source: 'countries',
      filter: ['in', ['get', 'iso'], ['literal', []]],
      paint: { 'fill-color': MAP_COLOURS.country, 'fill-opacity': 0.16, 'fill-outline-color': MAP_COLOURS.country },
    },
    firstSymbol,
  );

  map.addSource('lines', { type: 'geojson', data: EMPTY });
  map.addLayer({
    id: 'lines',
    type: 'line',
    source: 'lines',
    layout: { 'line-cap': 'round', 'line-join': 'round' },
    paint: {
      'line-color': MAP_COLOURS.line,
      'line-opacity': 0.55,
      'line-width': ['interpolate', ['linear'], ['get', 'weight'], 1, 1.5, 5, 4, 20, 8],
    },
  });
  map.addSource('origin', { type: 'geojson', data: EMPTY });
  map.addLayer({
    id: 'origin',
    type: 'circle',
    source: 'origin',
    paint: { 'circle-color': MAP_COLOURS.home, 'circle-radius': 6, 'circle-stroke-color': '#ffffff', 'circle-stroke-width': 2 },
  });

  map.addSource('wishlist', { type: 'geojson', data: EMPTY });
  map.addLayer({
    id: 'wishlist',
    type: 'circle',
    source: 'wishlist',
    paint: { 'circle-color': MAP_COLOURS.wishlist, 'circle-radius': 6, 'circle-stroke-color': '#ffffff', 'circle-stroke-width': 2 },
  });

  map.addSource('grounds', { type: 'geojson', data: EMPTY, cluster: true, clusterRadius: 40 });
  map.addLayer({
    id: 'clusters',
    type: 'circle',
    source: 'grounds',
    filter: ['has', 'point_count'],
    paint: {
      'circle-color': MAP_COLOURS.cluster,
      'circle-opacity': 0.85,
      'circle-radius': ['step', ['get', 'point_count'], 12, 10, 16, 50, 22],
      'circle-stroke-color': '#ffffff',
      'circle-stroke-width': 2,
    },
  });
  // Numbers need glyphs, which only the tiles style has.
  if (map.getStyle().glyphs) {
    map.addLayer({
      id: 'cluster-count',
      type: 'symbol',
      source: 'grounds',
      filter: ['has', 'point_count'],
      layout: { 'text-field': ['get', 'point_count_abbreviated'], 'text-size': 12, 'text-font': ['Noto Sans Regular'] },
      paint: { 'text-color': '#ffffff' },
    });
  }
  map.addLayer({
    id: 'ground',
    type: 'circle',
    source: 'grounds',
    filter: ['!', ['has', 'point_count']],
    paint: {
      'circle-color': MAP_COLOURS.ground,
      'circle-radius': ['interpolate', ['linear'], ['get', 'visits'], 1, 6, 10, 9],
      'circle-stroke-color': '#ffffff',
      'circle-stroke-width': 2,
    },
  });

  map.addSource('highlight', { type: 'geojson', data: EMPTY });
  map.addLayer({
    id: 'highlight',
    type: 'circle',
    source: 'highlight',
    paint: { 'circle-color': MAP_COLOURS.highlight, 'circle-radius': 8, 'circle-stroke-color': '#ffffff', 'circle-stroke-width': 2.5 },
  });
}

function setData(map: MapLibre, id: string, data: FeatureCollection) {
  (map.getSource(id) as GeoJSONSource | undefined)?.setData(data);
}

/** Put the current data on the map. Cheap enough to run on every timeline step. */
function syncData(map: MapLibre, data: MapData) {
  const highlightId = data.highlight?.id;
  // The highlighted ground is drawn on its own, so it is never hidden in a cluster.
  setData(map, 'grounds', points(highlightId ? data.grounds.filter((g) => g.id !== highlightId) : data.grounds));
  setData(map, 'highlight', data.highlight ? points([data.highlight]) : EMPTY);
  setData(map, 'wishlist', points(data.wishlist));
  setData(map, 'lines', lineFeatures(data.lines));
  setData(map, 'origin', originFeatures(data.origin, data.lines));
  const visibility = data.showLines ? 'visible' : 'none';
  for (const id of ['lines', 'origin']) if (map.getLayer(id)) map.setLayoutProperty(id, 'visibility', visibility);
  if (map.getLayer('countries')) map.setFilter('countries', ['in', ['get', 'iso'], ['literal', [...data.countries]]]);
}

function fitTo(map: MapLibre, data: MapData, animate: boolean) {
  // Both ends of every line count too, so lines from far away stay in view.
  const ends = data.showLines ? data.lines.flatMap((l) => (l.path.length > 0 ? [l.path[0]!, l.path[l.path.length - 1]!] : [])) : [];
  const all: [number, number][] = [
    ...[...data.grounds, ...data.wishlist, ...(data.highlight ? [data.highlight] : [])].map(
      (g): [number, number] => [g.longitude, g.latitude],
    ),
    ...ends,
  ];
  if (all.length === 0) return;
  const duration = animate ? 600 : 0;
  if (all.length === 1) {
    map.easeTo({ center: all[0]!, zoom: 10, duration });
    return;
  }
  const bounds = new LngLatBounds();
  for (const point of all) bounds.extend(point);
  map.fitBounds(bounds, { padding: 48, maxZoom: 10, duration });
}

function popupContent(title: string, lines: readonly string[]): HTMLElement {
  const root = document.createElement('div');
  root.className = 'text-sm';
  const heading = document.createElement('strong');
  heading.textContent = title;
  root.append(heading);
  for (const line of lines) {
    if (!line) continue;
    const row = document.createElement('div');
    row.className = 'text-stone-600';
    row.textContent = line;
    root.append(row);
  }
  return root;
}

const visitsText = (visits: number) => `${visits} ${visits === 1 ? 'visit' : 'visits'}`;

export type MapProps = {
  grounds: readonly GroundPoint[];
  mode: MapMode;
  /** Grounds still to visit (the signed-in grounds page). */
  wishlist?: readonly GroundPoint[];
  /** Routes to draw. */
  lines?: readonly MapLine[];
  /** Where the lines start, if they share one point. */
  origin?: MapOrigin;
  /** The lines checkbox's label, such as "Lines from home". */
  linesLabel?: string;
  /** Whether to draw the lines, when a control outside the map decides. Omit for the map's own checkbox. */
  showLines?: boolean;
  /** Countries to shade, as ISO 3166-1 alpha-2 codes. */
  countries?: readonly string[];
  /** One ground marked on its own, such as the farthest from home. */
  highlight?: MapHighlight;
  /** Change it to fit the view to the data again, such as after a filter. The first load always fits. */
  fitKey?: string;
  /** Taller, for the map explorer. */
  tall?: boolean;
  /** Show a key to the colours. */
  legend?: boolean;
  /** The map region's accessible name. */
  label?: string;
};

export default function GroundMap({
  grounds,
  mode,
  wishlist = NO_POINTS,
  lines = NO_LINES,
  origin,
  linesLabel = 'Show lines',
  showLines: showLinesProp,
  countries = NO_CODES,
  highlight,
  fitKey,
  tall = false,
  legend = false,
  label = 'Map of grounds',
}: MapProps) {
  const container = useRef<HTMLDivElement>(null);
  const mapRef = useRef<MapLibre | null>(null);
  const [shown, setShown] = useState<Shown>('loading');
  const [ownShowLines, setOwnShowLines] = useState(true);
  // This component only runs in the browser (GroundMapLazy loads it without SSR).
  const [keyOpen, setKeyOpen] = useState(() => window.matchMedia('(min-width: 1024px)').matches);
  const showLines = showLinesProp ?? ownShowLines;

  const data: MapData = { grounds, wishlist, lines, origin, highlight, countries, showLines };
  // The newest data, for the map to read when it (re)loads a style.
  const dataRef = useRef(data);
  const countriesLoaded = useRef(false);

  // Country shapes come from a file: fetch it the first time a country is shaded.
  const needCountries = countries.length > 0;

  useEffect(() => {
    dataRef.current = { grounds, wishlist, lines, origin, highlight, countries, showLines };
    const map = mapRef.current;
    if (map) syncData(map, dataRef.current);
  }, [grounds, wishlist, lines, origin, highlight, countries, showLines]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !needCountries || countriesLoaded.current) return;
    let current = true;
    loadCountryShapes()
      .then((shapes) => {
        if (!current || mapRef.current !== map) return;
        setData(map, 'countries', shapes);
        countriesLoaded.current = true;
      })
      .catch(() => {
        // No shading; the grounds still show.
      });
    return () => {
      current = false;
    };
  }, [needCountries, shown]);

  const fitKeyRef = useRef(fitKey);
  useEffect(() => {
    if (fitKeyRef.current === fitKey) return;
    fitKeyRef.current = fitKey;
    const map = mapRef.current;
    if (map) fitTo(map, dataRef.current, true);
  }, [fitKey]);

  useEffect(() => {
    if (!container.current) return;
    let cancelled = false;
    let map: MapLibre | undefined;
    let loaded = false;
    let usingOutline = mode === 'outline';

    const onStyle = () => {
      addLayers(map!);
      countriesLoaded.current = false;
      syncData(map!, dataRef.current);
    };

    const switchToOutline = async () => {
      if (usingOutline || !map) return;
      usingOutline = true;
      const style = await outlineStyle();
      if (cancelled) return;
      map.once('style.load', () => {
        onStyle();
        setShown('outline');
      });
      map.setStyle(style);
    };

    (async () => {
      const style = usingOutline ? await outlineStyle() : TILES_STYLE;
      if (cancelled || !container.current) return;
      try {
        map = new MapLibre({ container: container.current, style, center: [0, 30], zoom: 1, attributionControl: { compact: true } });
      } catch {
        setShown('unavailable'); // no WebGL
        return;
      }
      map.addControl(new NavigationControl({ showCompass: false }));
      const timer = setTimeout(() => {
        if (!loaded) void switchToOutline();
      }, FALLBACK_AFTER_MS);
      map.on('error', () => {
        if (!loaded) void switchToOutline();
      });
      map.once('load', () => {
        loaded = true;
        clearTimeout(timer);
        mapRef.current = map!;
        onStyle();
        fitTo(map!, dataRef.current, false);
        setShown(usingOutline ? 'outline' : 'tiles');
      });

      const pointPopup = (layer: string, text: (p: { name: string; visits: number; detail: string }) => [string, string[]]) => {
        map!.on('click', layer, (event) => {
          const feature = event.features?.[0];
          if (!feature || feature.geometry.type !== 'Point') return;
          const [title, rows] = text(feature.properties as { name: string; visits: number; detail: string });
          new Popup({ closeButton: false, maxWidth: '260px' })
            .setLngLat(feature.geometry.coordinates as [number, number])
            .setDOMContent(popupContent(title, rows))
            .addTo(map!);
        });
        map!.on('mouseenter', layer, () => (map!.getCanvas().style.cursor = 'pointer'));
        map!.on('mouseleave', layer, () => (map!.getCanvas().style.cursor = ''));
      };
      pointPopup('ground', (p) => [p.name, [visitsText(p.visits), ...p.detail.split('\n')]]);
      pointPopup('highlight', (p) => [p.name, [dataRef.current.highlight?.label ?? '', visitsText(p.visits), ...p.detail.split('\n')]]);
      pointPopup('wishlist', (p) => [p.name, ['On your wishlist']]);
      map.on('click', 'lines', (event) => {
        const feature = event.features?.[0];
        if (!feature) return;
        new Popup({ closeButton: false })
          .setLngLat(event.lngLat)
          .setText((feature.properties as { label: string }).label)
          .addTo(map!);
      });
      map.on('click', 'clusters', async (event) => {
        const feature = event.features?.[0];
        if (!feature || feature.geometry.type !== 'Point') return;
        const source = map!.getSource('grounds') as GeoJSONSource;
        const zoom = await source.getClusterExpansionZoom(feature.properties.cluster_id as number);
        map!.easeTo({ center: feature.geometry.coordinates as [number, number], zoom });
      });
    })();

    return () => {
      cancelled = true;
      mapRef.current = null;
      countriesLoaded.current = false;
      map?.remove();
    };
  }, [mode]);

  if (shown === 'unavailable') {
    return <p className="rounded-md bg-stone-100 p-4 text-sm text-stone-600">Map unavailable on this device.</p>;
  }

  const key = legend ? (
    // Open on wide screens; on a phone it would cover much of the map, so it starts closed.
    <details
      open={keyOpen}
      onToggle={(e) => setKeyOpen(e.currentTarget.open)}
      className="absolute top-2 left-2 max-w-[70%] rounded-lg bg-white/90 px-3 py-2 text-xs text-stone-700 shadow-sm"
    >
      <summary className="cursor-pointer font-semibold">Map key</summary>
      <ul aria-label="Map key" className="mt-1 flex flex-col gap-1">
      {grounds.length > 0 && <KeyItem colour={MAP_COLOURS.ground} text="Ground visited" />}
      {grounds.length > 1 && <KeyItem colour={MAP_COLOURS.cluster} text="Grounds close together: click to zoom" big />}
      {highlight && <KeyItem colour={MAP_COLOURS.highlight} text={highlight.label} />}
      {showLines && origin && lines.length > 0 && <KeyItem colour={MAP_COLOURS.home} text={origin.label} />}
      {showLines && lines.length > 0 && <KeyItem colour={MAP_COLOURS.line} text="Journey" line />}
      {wishlist.length > 0 && <KeyItem colour={MAP_COLOURS.wishlist} text="On your wishlist" />}
      {countries.length > 0 && <KeyItem colour={MAP_COLOURS.country} text="Country visited" area />}
      </ul>
    </details>
  ) : null;

  const map = (
    <div className="relative">
      <div
        ref={container}
        data-map-style={shown}
        role="region"
        aria-label={label}
        className={`${tall ? 'h-[28rem] lg:h-[34rem]' : 'h-80'} w-full overflow-hidden rounded-md bg-stone-100`}
      />
      {key}
    </div>
  );
  if (lines.length === 0 || showLinesProp !== undefined) return map;
  return (
    <div className="flex flex-col gap-2">
      <label className="flex items-center gap-2 self-start text-sm text-stone-700">
        <input type="checkbox" checked={ownShowLines} onChange={(e) => setOwnShowLines(e.target.checked)} className="accent-brand-600" />
        {linesLabel}
      </label>
      {map}
    </div>
  );
}

function KeyItem({ colour, text, big, line, area }: { colour: string; text: string; big?: boolean; line?: boolean; area?: boolean }) {
  const swatch = line ? (
    <span className="inline-block h-0.5 w-4 rounded" style={{ backgroundColor: colour }} />
  ) : area ? (
    <span className="inline-block h-3 w-4 rounded-sm border" style={{ backgroundColor: `${colour}29`, borderColor: colour }} />
  ) : (
    <span
      className={`inline-block rounded-full border-2 border-white shadow-sm ${big ? 'h-4 w-4' : 'h-3 w-3'}`}
      style={{ backgroundColor: colour }}
    />
  );
  return (
    <li className="flex items-center gap-2">
      <span aria-hidden="true" className="flex w-4 justify-center">
        {swatch}
      </span>
      {text}
    </li>
  );
}
