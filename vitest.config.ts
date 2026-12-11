import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';

const fromRoot = (path: string) => fileURLToPath(new URL(path, import.meta.url));

export default defineConfig({
  resolve: {
    alias: {
      '@': fromRoot('./src'),
      // `server-only` throws outside a React Server environment; tests import
      // server modules directly, so it becomes an empty module here.
      'server-only': fromRoot('./tests/stubs/server-only.ts'),
    },
  },
  test: {
    passWithNoTests: true,
    projects: [
      {
        extends: true,
        test: { name: 'unit', include: ['tests/unit/**/*.test.ts'], environment: 'node' },
      },
      {
        extends: true,
        // Each file clones its own database from template_test, which
        // globalSetup migrates and seeds once. Needs Postgres (compose.yaml).
        test: {
          name: 'db',
          include: ['tests/db/**/*.test.ts'],
          fileParallelism: false,
          globalSetup: ['tests/setup/db-global.ts'],
          testTimeout: 15_000,
        },
      },
    ],
    coverage: {
      provider: 'v8',
      include: ['src/lib/**', 'src/server/**'],
      thresholds: {
        lines: 80,
        'src/lib/stats.ts': { lines: 100, branches: 100, functions: 100, statements: 100 },
      },
    },
  },
});
