'use client';

// The grounds map. OpenFreeMap tiles by default; a local outline style (Natural
// Earth land, no tiles) when NEXT_PUBLIC_MAP_MODE=outline, when the tiles
// fail before the first load, or when nothing has loaded in 8 s. Loaded only
// in the browser, through GroundMapLazy.

import { LngLatBounds, Map as MapLibre, NavigationControl, Popup, setWorkerUrl, type GeoJSONSource, type StyleSpecification } from 'maplibre-gl';
import 'maplibre-gl/dist/maplibre-gl.css';
import { useEffect, useRef, useState } from 'react';
import type { MapMode } from '@/config/app';
import type { MapLine } from '@/lib/map-lines';

export type GroundPoint = { id: string; name: string; latitude: number; longitude: number; visits: number };

// MapLibre finds its worker next to its own file (import.meta.url), which
// bundling moves. Without this the worker never loads and nothing is drawn:
// the bundler copies the worker file and gives its address here.
setWorkerUrl(new URL('maplibre-gl/dist/maplibre-gl-worker.mjs', import.meta.url).href);

export const TILES_STYLE = 'https://tiles.openfreemap.org/styles/liberty';
const FALLBACK_AFTER_MS = 8_000;
const NO_POINTS: readonly GroundPoint[] = [];
const NO_LINES: readonly MapLine[] = [];

/** Where the lines start, such as the private home location: a small dark dot. */
export type MapOrigin = { latitude: number; longitude: number; label: string };

type Shown = 'loading' | 'tiles' | 'outline' | 'unavailable';

async function outlineStyle(): Promise<StyleSpecification> {
  const style = (await (await fetch('/maps/fallback-style.json')).json()) as StyleSpecification;
  const land = style.sources.land as { type: 'geojson'; data: string };
  land.data = new URL(land.data, window.location.href).href; // MapLibre needs an absolute URL
  return style;
}

type GroundFeatures = {
  type: 'FeatureCollection';
  features: {
    type: 'Feature';
    properties: { name: string; visits: number };
    geometry: { type: 'Point'; coordinates: [number, number] };
  }[];
};

function toGeoJson(grounds: readonly GroundPoint[]): GroundFeatures {
  return {
    type: 'FeatureCollection',
    features: grounds.map((g) => ({
      type: 'Feature',
      properties: { name: g.name, visits: g.visits },
      geometry: { type: 'Point', coordinates: [g.longitude, g.latitude] },
    })),
  };
}

/** Wishlist grounds: amber, never clustered with visited ones. */
function addWishlist(map: MapLibre, wishlist: readonly GroundPoint[]) {
  if (wishlist.length === 0) return;
  if (map.getSource('wishlist')) {
    (map.getSource('wishlist') as GeoJSONSource).setData(toGeoJson(wishlist));
    return;
  }
  map.addSource('wishlist', { type: 'geojson', data: toGeoJson(wishlist) });
  map.addLayer({
    id: 'wishlist',
    type: 'circle',
    source: 'wishlist',
    paint: {
      'circle-color': '#f59e0b',
      'circle-radius': 6,
      'circle-stroke-color': '#ffffff',
      'circle-stroke-width': 2,
    },
  });
}

/** Lines under the dots: thicker for more matches. Hidden until `visible`. */
function addLines(map: MapLibre, lines: readonly MapLine[], origin: MapOrigin | undefined, visible: boolean) {
  if (lines.length === 0) return;
  const visibility = visible ? 'visible' : 'none';
  map.addSource('lines', {
    type: 'geojson',
    data: {
      type: 'FeatureCollection',
      features: lines.map((l) => ({
        type: 'Feature',
        properties: { label: l.label, weight: l.weight },
        geometry: { type: 'LineString', coordinates: l.path },
      })),
    },
  });
  map.addLayer({
    id: 'lines',
    type: 'line',
    source: 'lines',
    layout: { 'line-cap': 'round', 'line-join': 'round', visibility },
    paint: {
      'line-color': '#3d63ef',
      'line-opacity': 0.55,
      'line-width': ['interpolate', ['linear'], ['get', 'weight'], 1, 1.5, 5, 4, 20, 8],
    },
  });
  if (origin) {
    map.addSource('origin', {
      type: 'geojson',
      data: { type: 'Feature', properties: { label: origin.label }, geometry: { type: 'Point', coordinates: [origin.longitude, origin.latitude] } },
    });
    map.addLayer({
      id: 'origin',
      type: 'circle',
      source: 'origin',
      layout: { visibility },
      paint: { 'circle-color': '#131b42', 'circle-radius': 6, 'circle-stroke-color': '#ffffff', 'circle-stroke-width': 2 },
    });
  }
}

function addGrounds(map: MapLibre, grounds: readonly GroundPoint[], wishlist: readonly GroundPoint[] = []) {
  addWishlist(map, wishlist);
  if (map.getSource('grounds')) {
    (map.getSource('grounds') as GeoJSONSource).setData(toGeoJson(grounds));
    return;
  }
  map.addSource('grounds', { type: 'geojson', data: toGeoJson(grounds), cluster: true, clusterRadius: 40 });
  map.addLayer({
    id: 'clusters',
    type: 'circle',
    source: 'grounds',
    filter: ['has', 'point_count'],
    paint: {
      'circle-color': '#2137ae',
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
      'circle-color': '#2846d6',
      'circle-radius': 7,
      'circle-stroke-color': '#ffffff',
      'circle-stroke-width': 2,
    },
  });
}

type MapProps = {
  grounds: readonly GroundPoint[];
  mode: MapMode;
  /** Grounds still to visit (the signed-in grounds page). */
  wishlist?: readonly GroundPoint[];
  /** Routes to draw, with a checkbox to show or hide them. */
  lines?: readonly MapLine[];
  /** Where the lines start, if they share one point. */
  origin?: MapOrigin;
  /** The checkbox's label, such as "Lines from home". */
  linesLabel?: string;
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
  label = 'Map of grounds',
}: MapProps) {
  const container = useRef<HTMLDivElement>(null);
  const mapRef = useRef<MapLibre | null>(null);
  const [shown, setShown] = useState<Shown>('loading');
  const [showLines, setShowLines] = useState(true);
  // Read when layers are (re)added, so a style switch keeps the checkbox's choice.
  const showLinesRef = useRef(showLines);

  useEffect(() => {
    showLinesRef.current = showLines;
    const map = mapRef.current;
    if (!map) return;
    for (const id of ['lines', 'origin']) {
      if (map.getLayer(id)) map.setLayoutProperty(id, 'visibility', showLines ? 'visible' : 'none');
    }
  }, [showLines]);

  useEffect(() => {
    if (!container.current) return;
    let cancelled = false;
    let map: MapLibre | undefined;
    let loaded = false;
    let usingOutline = mode === 'outline';

    const addLayers = () => {
      addLines(map!, lines, origin, showLinesRef.current);
      addGrounds(map!, grounds, wishlist);
    };

    const fitGrounds = () => {
      // Both ends of every line count too, so lines from far away stay in view.
      const ends = lines.flatMap((l) => (l.path.length > 0 ? [l.path[0]!, l.path[l.path.length - 1]!] : []));
      const all: [number, number][] = [
        ...[...grounds, ...wishlist, ...(origin && lines.length > 0 ? [origin] : [])].map(
          (g): [number, number] => [g.longitude, g.latitude],
        ),
        ...ends,
      ];
      if (!map || all.length === 0) return;
      if (all.length === 1) {
        map.jumpTo({ center: all[0]!, zoom: 10 });
        return;
      }
      const bounds = new LngLatBounds();
      for (const point of all) bounds.extend(point);
      map.fitBounds(bounds, { padding: 40, maxZoom: 10, duration: 0 });
    };

    const switchToOutline = async () => {
      if (usingOutline || !map) return;
      usingOutline = true;
      const style = await outlineStyle();
      if (cancelled) return;
      map.once('style.load', () => {
        addLayers();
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
        addLayers();
        fitGrounds();
        setShown(usingOutline ? 'outline' : 'tiles');
      });
      map.on('click', 'ground', (event) => {
        const feature = event.features?.[0];
        if (!feature || feature.geometry.type !== 'Point') return;
        const { name, visits } = feature.properties as { name: string; visits: number };
        new Popup({ closeButton: false })
          .setLngLat(feature.geometry.coordinates as [number, number])
          .setText(`${name} · ${visits} ${visits === 1 ? 'visit' : 'visits'}`)
          .addTo(map!);
      });
      map.on('click', 'lines', (event) => {
        const feature = event.features?.[0];
        if (!feature) return;
        new Popup({ closeButton: false })
          .setLngLat(event.lngLat)
          .setText((feature.properties as { label: string }).label)
          .addTo(map!);
      });
      map.on('click', 'wishlist', (event) => {
        const feature = event.features?.[0];
        if (!feature || feature.geometry.type !== 'Point') return;
        new Popup({ closeButton: false })
          .setLngLat(feature.geometry.coordinates as [number, number])
          .setText(`${(feature.properties as { name: string }).name} · on your wishlist`)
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
      map?.remove();
    };
  }, [grounds, wishlist, lines, origin, mode]);

  if (shown === 'unavailable') {
    return <p className="rounded-md bg-stone-100 p-4 text-sm text-stone-600">Map unavailable on this device.</p>;
  }
  const map = (
    <div
      ref={container}
      data-map-style={shown}
      role="region"
      aria-label={label}
      className="h-80 w-full overflow-hidden rounded-md bg-stone-100"
    />
  );
  if (lines.length === 0) return map;
  return (
    <div className="flex flex-col gap-2">
      <label className="flex items-center gap-2 self-start text-sm text-stone-700">
        <input type="checkbox" checked={showLines} onChange={(e) => setShowLines(e.target.checked)} className="accent-brand-600" />
        {linesLabel}
      </label>
      {map}
    </div>
  );
}
