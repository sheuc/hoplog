// Distances on the globe. Pure, so the server, the check-in on the logging
// screen and demo mode agree.

export type LatLng = { latitude: number; longitude: number };

const EARTH_RADIUS_METRES = 6_371_000;

/** Distance in metres between two points (haversine). */
export function metresBetween(a: LatLng, b: LatLng): number {
  const rad = (d: number) => (d * Math.PI) / 180;
  const dLat = rad(b.latitude - a.latitude);
  const dLon = rad(b.longitude - a.longitude);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.latitude)) * Math.cos(rad(b.latitude)) * Math.sin(dLon / 2) ** 2;
  return 2 * EARTH_RADIUS_METRES * Math.asin(Math.min(1, Math.sqrt(h)));
}

export const kmBetween = (a: LatLng, b: LatLng): number => metresBetween(a, b) / 1000;

/** How close the browser's position must be to a ground's coordinates to check in. */
export const CHECK_IN_RADIUS_KM = 1.5;

/** A position is accurate to roughly its reported accuracy; allow for it, up to 1 km. */
export function closeEnoughToCheckIn(position: LatLng & { accuracyMetres?: number }, ground: LatLng): boolean {
  const slackKm = Math.min(position.accuracyMetres ?? 0, 1000) / 1000;
  return kmBetween(position, ground) <= CHECK_IN_RADIUS_KM + slackKm;
}

/** Home locations are stored to 2 decimal places (about 1 km), never more precisely. */
export const roundHome = (value: number): number => Math.round(value * 100) / 100;

/**
 * Points along the great circle from `a` to `b`, as [longitude, latitude]
 * for a map line. Longitudes are unwrapped (they may pass ±180) so a route
 * across the date line is drawn the short way, not across the whole map.
 */
export function greatCircle(a: LatLng, b: LatLng, segments = 32): [number, number][] {
  const rad = (d: number) => (d * Math.PI) / 180;
  const deg = (r: number) => (r * 180) / Math.PI;
  const toVector = (p: LatLng) => {
    const lat = rad(p.latitude);
    const lon = rad(p.longitude);
    return [Math.cos(lat) * Math.cos(lon), Math.cos(lat) * Math.sin(lon), Math.sin(lat)] as const;
  };
  const va = toVector(a);
  const vb = toVector(b);
  const dot = Math.min(1, Math.max(-1, va[0] * vb[0] + va[1] * vb[1] + va[2] * vb[2]));
  const angle = Math.acos(dot);
  if (angle < 1e-7 || Math.PI - angle < 1e-7) {
    // The same point, or exactly opposite (no single great circle): a straight line.
    return [
      [a.longitude, a.latitude],
      [b.longitude, b.latitude],
    ];
  }
  const points: [number, number][] = [];
  for (let i = 0; i <= segments; i++) {
    const t = i / segments;
    const wa = Math.sin((1 - t) * angle) / Math.sin(angle);
    const wb = Math.sin(t * angle) / Math.sin(angle);
    const x = wa * va[0] + wb * vb[0];
    const y = wa * va[1] + wb * vb[1];
    const z = wa * va[2] + wb * vb[2];
    let lon = deg(Math.atan2(y, x));
    const lat = deg(Math.atan2(z, Math.hypot(x, y)));
    const previous = points.at(-1);
    if (previous) {
      while (lon - previous[0] > 180) lon -= 360;
      while (lon - previous[0] < -180) lon += 360;
    }
    points.push([lon, lat]);
  }
  return points;
}
