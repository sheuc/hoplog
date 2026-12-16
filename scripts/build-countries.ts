// Builds public/maps/countries-110m.geojson, the country shapes the grounds map
// shades when "Visited countries" is on. Natural Earth (public domain):
//
//   curl -L -o <dir>/ne_110m_admin_0_countries.geojson \
//     https://raw.githubusercontent.com/nvkelso/natural-earth-vector/master/geojson/ne_110m_admin_0_countries.geojson
//   pnpm maps:countries <dir>/ne_110m_admin_0_countries.geojson
//
// Keeps one property, `iso` (ISO 3166-1 alpha-2, from ISO_A2_EH, which fills in
// France and Norway where ISO_A2 is -99), and rounds coordinates to 2 decimal
// places (about 1 km, finer than the 1:110m outlines themselves).

import { readFileSync, writeFileSync } from 'node:fs';

type Position = number[];
type Geometry = { type: 'Polygon'; coordinates: Position[][] } | { type: 'MultiPolygon'; coordinates: Position[][][] };
type Feature = { type: 'Feature'; properties: Record<string, unknown>; geometry: Geometry | null };

const input = process.argv[2];
if (!input) {
  console.error('Usage: pnpm maps:countries <path to ne_110m_admin_0_countries.geojson>');
  process.exit(1);
}

const round = (n: number) => Math.round(n * 100) / 100;
const ring = (r: Position[]) => r.map(([x, y]) => [round(x!), round(y!)]);

const source = JSON.parse(readFileSync(input, 'utf8')) as { features: Feature[] };
const features = source.features
  .map((f) => {
    const iso = String(f.properties.ISO_A2_EH ?? f.properties.ISO_A2 ?? '');
    if (!/^[A-Z]{2}$/.test(iso) || !f.geometry) return null;
    const geometry: Geometry =
      f.geometry.type === 'Polygon'
        ? { type: 'Polygon', coordinates: f.geometry.coordinates.map(ring) }
        : { type: 'MultiPolygon', coordinates: f.geometry.coordinates.map((p) => p.map(ring)) };
    return { type: 'Feature', properties: { iso }, geometry };
  })
  .filter((f) => f !== null);

const out = 'public/maps/countries-110m.geojson';
writeFileSync(out, JSON.stringify({ type: 'FeatureCollection', features }) + '\n');
console.log(`Wrote ${features.length} countries to ${out}.`);
