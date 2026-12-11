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
