// The service worker (Serwist), built into public/sw.js by `next build
// --webpack`; there is none in development. See "Offline behaviour" in
// docs/designs/match-attendance-tracker.md.
//
// Cached in advance: /log, the build's /_next/static files and /catalog.json
// (the list comes from next.config.ts). They are served from the cache and
// replaced when a new build's worker installs.

import { ExpirationPlugin, NetworkFirst, NetworkOnly, Serwist, type PrecacheEntry } from 'serwist';

// Only the build-time manifest is read from the worker's global scope;
// Serwist adds the event listeners itself.
declare const self: { __SW_MANIFEST: (PrecacheEntry | string)[] | undefined };

const serwist = new Serwist({
  precacheEntries: self.__SW_MANIFEST,
  skipWaiting: true,
  clientsClaim: true,
  navigationPreload: true,
  runtimeCaching: [
    // Signed-in data and lookups: always the network, never a stale copy.
    { matcher: ({ url, sameOrigin }) => sameOrigin && url.pathname.startsWith('/api/'), handler: new NetworkOnly() },
    // Map tiles and anything else from another site.
    { matcher: ({ sameOrigin }) => !sameOrigin, handler: new NetworkOnly() },
    // Pages: the network first, the last copy when it can't be reached.
    {
      matcher: ({ request }) => request.mode === 'navigate',
      handler: new NetworkFirst({
        cacheName: 'pages',
        networkTimeoutSeconds: 5,
        plugins: [new ExpirationPlugin({ maxEntries: 32 })],
      }),
    },
  ],
});

serwist.addEventListeners();
