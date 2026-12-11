// Before the end-to-end run: reseed the catalog and empty the test user's
// log, own teams and grounds (which also undoes any team linking), so runs
// don't depend on each other.

import { execSync } from 'node:child_process';

export default function globalSetup() {
  execSync('pnpm db:seed:test', { stdio: 'inherit' });
}
