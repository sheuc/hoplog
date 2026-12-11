import { createHash, randomUUID } from 'node:crypto';
import { existsSync, readFileSync, statSync } from 'node:fs';
import withSerwistInit from '@serwist/next';
import type { NextConfig } from 'next';
import { PHASE_PRODUCTION_BUILD } from 'next/constants';

// The test-only email/password sign-in must never reach a Vercel build.
// See "Sign-in and security" in docs/designs/match-attendance-tracker.md.
if (process.env.VERCEL && process.env.E2E_TEST_AUTH === '1') {
  throw new Error('E2E_TEST_AUTH=1 is not allowed on Vercel builds.');
}

const isDev = process.env.NODE_ENV === 'development';

// A fixed header, not per-request nonces: nonces would force every page to
// render on each request and rule out the pages built ahead of time.
const contentSecurityPolicy = [
  "default-src 'self'",
  // React needs eval() in development for its debugging features.
  `script-src 'self' 'unsafe-inline'${isDev ? " 'unsafe-eval'" : ''}`,
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob:",
  "worker-src 'self' blob:",
  // Development also needs the hot-reload websocket.
  `connect-src 'self' https://tiles.openfreemap.org${isDev ? ' ws:' : ''}`,
  "font-src 'self'",
  "object-src 'none'",
  "base-uri 'self'",
  "frame-ancestors 'none'",
  "form-action 'self' https://github.com",
].join('; ');

const nextConfig: NextConfig = {
  cacheComponents: true,
  partialPrefetching: true,
  poweredByHeader: false,
  // Stop `next dev` and `next build` from writing an AGENTS.md into the repo.
  agentRules: false,
  experimental: { agentUpgrade: false },
  async headers() {
    return [
      {
        source: '/:path*',
        headers: [
          { key: 'Content-Security-Policy', value: contentSecurityPolicy },
          { key: 'X-Content-Type-Options', value: 'nosniff' },
          { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
        ],
      },
      {
        // Browsers must always check for a new worker.
        source: '/sw.js',
        headers: [{ key: 'Cache-Control', value: 'no-cache' }],
      },
    ];
  },
};

/**
 * The precache entry for catalog.json, which `pnpm catalog:build` writes just
 * before `next build`. Worked out while webpack compiles, not when the config
 * loads: `next typegen` also loads the config in the build phase, and in a
 * fresh checkout the file doesn't exist yet.
 */
function catalogEntry() {
  const path = 'public/catalog.json';
  if (!existsSync(path)) throw new Error('public/catalog.json is missing: run `pnpm catalog:build` first.');
  const revision = createHash('sha256').update(readFileSync(path)).digest('hex').slice(0, 16);
  return { url: '/catalog.json', revision, size: statSync(path).size };
}

// The service worker is built only by the production build (webpack). Dev
// and `next start` get the plain config, so Turbopack never sees a webpack hook.
export default function config(phase: string): NextConfig {
  if (phase !== PHASE_PRODUCTION_BUILD) return nextConfig;
  return withSerwistInit({
    swSrc: 'src/app/sw.ts',
    swDest: 'public/sw.js',
    // The outbox sends when the browser comes back online; a reload would cut it off.
    reloadOnOnline: false,
    // /log is the same for every user and every visit of a build.
    additionalPrecacheEntries: [{ url: '/log', revision: randomUUID() }],
    manifestTransforms: [(entries) => ({ manifest: [...entries, catalogEntry()], warnings: [] })],
  })(nextConfig);
}
