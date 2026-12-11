'use client';

import { useSyncExternalStore } from 'react';

const noSubscription = () => () => {};

/**
 * False in the server HTML and until React takes over the page, then true.
 * Buttons whose work needs JavaScript stay disabled until then, so an early
 * tap isn't lost as a plain form submit.
 */
export function useHydrated(): boolean {
  return useSyncExternalStore(
    noSubscription,
    () => true,
    () => false,
  );
}
