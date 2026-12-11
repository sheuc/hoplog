import type { NextConfig } from 'next';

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
    ];
  },
};

export default nextConfig;
