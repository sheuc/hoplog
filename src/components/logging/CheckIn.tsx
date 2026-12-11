'use client';

// Checking in: the browser's position is compared with the ground's
// coordinates when "Log" is tapped. The position never leaves the browser;
// only "checked in: yes" is saved. Off until the user turns it on, and the
// choice is remembered on this device, so it adds no taps when it's on.

import { useSyncExternalStore } from 'react';
import { CHECK_IN_RADIUS_KM, closeEnoughToCheckIn, kmBetween } from '@/lib/geo';
import { addDays, todayUtc } from '@/lib/timezone';
import type { AttendanceStore } from '@/stores/attendance-store';

const STORAGE_KEY = 'hoplog:check-in';
const POSITION_TIMEOUT_MS = 15_000;

export type CheckInResult = { checkedIn: boolean } | { error: string };

export type CheckIn = {
  /** The date is today (give or take a day for time zones) and the browser has geolocation. */
  available: boolean;
  enabled: boolean;
  setEnabled: (value: boolean) => void;
  /** Resolves to whether to save the match as checked in, or a problem to show. */
  verify: (groundId: string) => Promise<CheckInResult>;
};

function currentPosition(): Promise<GeolocationPosition> {
  return new Promise((resolve, reject) =>
    navigator.geolocation.getCurrentPosition(resolve, reject, {
      enableHighAccuracy: true,
      timeout: POSITION_TIMEOUT_MS,
      maximumAge: 60_000,
    }),
  );
}

const UNTICK = 'Untick “Check in” to log without it.';

// The on/off choice lives in localStorage; these let React read it during
// render (false while prerendering) and re-render when it changes.
const listeners = new Set<() => void>();
function subscribe(listener: () => void) {
  listeners.add(listener);
  window.addEventListener('storage', listener);
  return () => {
    listeners.delete(listener);
    window.removeEventListener('storage', listener);
  };
}
const readEnabled = () => window.localStorage.getItem(STORAGE_KEY) === 'on';
const hasGeolocation = () => 'geolocation' in navigator;
const onServer = () => false;
const noSubscription = () => () => undefined;

export function useCheckIn(store: AttendanceStore, localDate: string): CheckIn {
  const supported = useSyncExternalStore(noSubscription, hasGeolocation, onServer);
  const enabled = useSyncExternalStore(subscribe, readEnabled, onServer);

  const today = todayUtc();
  const available = supported && localDate >= addDays(today, -1) && localDate <= addDays(today, 1);

  function setEnabled(value: boolean) {
    window.localStorage.setItem(STORAGE_KEY, value ? 'on' : 'off');
    for (const listener of listeners) listener();
  }

  async function verify(groundId: string): Promise<CheckInResult> {
    if (!available || !enabled) return { checkedIn: false };
    const ground = await store.groundLocation(groundId).catch(() => null);
    if (!ground) return { error: `This ground has no location to check in against. ${UNTICK}` };
    let position: GeolocationPosition;
    try {
      position = await currentPosition();
    } catch (error) {
      const denied = (error as GeolocationPositionError | undefined)?.code === 1;
      return { error: denied ? `Location access is off for this site. ${UNTICK}` : `Your location couldn’t be found. ${UNTICK}` };
    }
    const here = { latitude: position.coords.latitude, longitude: position.coords.longitude, accuracyMetres: position.coords.accuracy };
    if (closeEnoughToCheckIn(here, ground)) return { checkedIn: true };
    const km = kmBetween(here, ground);
    return { error: `You’re about ${km < 10 ? km.toFixed(1) : Math.round(km)} km from the ground; check-in needs ${CHECK_IN_RADIUS_KM} km. ${UNTICK}` };
  }

  return { available, enabled, setEnabled, verify };
}

export function CheckInToggle({ checkIn }: { checkIn: CheckIn }) {
  if (!checkIn.available) return null;
  return (
    <label className="flex items-start gap-2 text-sm">
      <input
        type="checkbox"
        className="mt-1"
        checked={checkIn.enabled}
        onChange={(e) => checkIn.setEnabled(e.target.checked)}
      />
      <span>
        <span className="font-medium">Check in with my location</span>
        <span className="block text-xs text-stone-500">
          Marks the match as checked in if you’re within {CHECK_IN_RADIUS_KM} km of the ground. Your location isn’t saved.
        </span>
      </span>
    </label>
  );
}
