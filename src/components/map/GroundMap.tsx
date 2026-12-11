'use client';

// The grounds map. OpenFreeMap tiles by default; a local outline style (Natural
// Earth land, no tiles) when NEXT_PUBLIC_MAP_MODE=outline, when the tiles
// fail before the first load, or when nothing has loaded in 8 s. Loaded only
// in the browser, through GroundMapLazy.

import { LngLatBounds, Map as MapLibre, NavigationControl, Popup, type GeoJSONSource, type StyleSpecification } from 'maplibre-gl';
import 'maplibre-gl/dist/maplibre-gl.css';
import { useEffect, useRef, useState } from 'react';
import type { MapMode } from '@/config/app';

export type GroundPoint = { id: string; name: string; latitude: number; longitude: number; visits: number };

export const TILES_STYLE = 'https://tiles.openfreemap.org/styles/liberty';
const FALLBACK_AFTER_MS = 8_000;
const NO_POINTS: readonly GroundPoint[] = [];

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
};

export default function GroundMap({ grounds, mode, wishlist = NO_POINTS }: MapProps) {
  const container = useRef<HTMLDivElement>(null);
  const [shown, setShown] = useState<Shown>('loading');

  useEffect(() => {
    if (!container.current) return;
    let cancelled = false;
    let map: MapLibre | undefined;
    let loaded = false;
    let usingOutline = mode === 'outline';

    const fitGrounds = () => {
      const all = [...grounds, ...wishlist];
      if (!map || all.length === 0) return;
      if (all.length === 1) {
        map.jumpTo({ center: [all[0]!.longitude, all[0]!.latitude], zoom: 10 });
        return;
      }
      const bounds = new LngLatBounds();
      for (const g of all) bounds.extend([g.longitude, g.latitude]);
      map.fitBounds(bounds, { padding: 40, maxZoom: 10, duration: 0 });
    };

    const switchToOutline = async () => {
      if (usingOutline || !map) return;
      usingOutline = true;
      const style = await outlineStyle();
      if (cancelled) return;
      map.once('style.load', () => {
        addGrounds(map!, grounds, wishlist);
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
        addGrounds(map!, grounds, wishlist);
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
      map?.remove();
    };
  }, [grounds, wishlist, mode]);

  if (shown === 'unavailable') {
    return <p className="rounded-md bg-stone-100 p-4 text-sm text-stone-600">Map unavailable on this device.</p>;
  }
  return (
    <div
      ref={container}
      data-map-style={shown}
      role="region"
      aria-label="Map of grounds"
      className="h-80 w-full overflow-hidden rounded-md bg-stone-100"
    />
  );
}
