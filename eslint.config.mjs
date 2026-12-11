import { defineConfig, globalIgnores } from 'eslint/config';
import nextVitals from 'eslint-config-next/core-web-vitals';
import nextTs from 'eslint-config-next/typescript';

// Code that can run in the browser must never import server-only modules.
const serverOnlyImports = {
  group: ['@/server', '@/server/**', '@/db', '@/db/**', 'server-only'],
  message: 'Browser-side code must not import src/server or src/db.',
};

export default defineConfig([
  ...nextVitals,
  ...nextTs,
  {
    files: ['src/components/**', 'src/stores/**', 'src/demo/**', 'src/lib/**'],
    rules: {
      'no-restricted-imports': ['error', { patterns: [serverOnlyImports] }],
    },
  },
  globalIgnores([
    '.next/**',
    'out/**',
    'coverage/**',
    'playwright-report/**',
    'test-results/**',
    'drizzle/**',
    'next-env.d.ts',
    'public/sw.js',
  ]),
]);
