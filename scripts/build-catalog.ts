// Writes public/catalog.json from data/seed. Runs before every `next build`.
// Fails if the gzipped file would exceed the 300 KB budget in the design.

import { mkdirSync, writeFileSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import { CatalogError, loadCatalog } from '@/db/seed/catalog';
import { todayUtc } from '@/lib/timezone';
import { buildCatalogJson } from './catalog/catalog-json';

const BUDGET_BYTES = 300 * 1024;

try {
  const json = JSON.stringify(buildCatalogJson(loadCatalog('data/seed'), todayUtc()));
  const gzipped = gzipSync(json).length;
  if (gzipped > BUDGET_BYTES) {
    console.error(`catalog.json is ${Math.round(gzipped / 1024)} KB gzipped; the budget is 300 KB.`);
    process.exit(1);
  }
  mkdirSync('public', { recursive: true });
  writeFileSync('public/catalog.json', json);
  console.log(`Wrote public/catalog.json (${Math.round(json.length / 1024)} KB, ${Math.round(gzipped / 1024)} KB gzipped).`);
} catch (error) {
  console.error(error instanceof CatalogError ? error.message : error);
  process.exit(1);
}
