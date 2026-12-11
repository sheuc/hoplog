// Step 10: download an export from settings, then import part of it again.
// Other specs change the shared user's log at the same time, so the test
// re-imports only the match it logged itself: importing the whole file could
// bring back a match another spec has just deleted. Desktop only.

import { readFile, writeFile } from 'node:fs/promises';
import { expect, test } from '@playwright/test';
import { signIn } from './sign-in-helper';

const DATE = '2022-08-13';
// Teams no other spec uses, so counts elsewhere aren't affected.
const PALACE = 'wd-Q19467';
const WOLVES = 'wd-Q19500';

type ExportFile = { format: string; attendances: { localDate: string; home: { catalogId?: string } }[] };

test('export the log, then import a match already in it', async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== 'desktop', 'desktop only');
  await signIn(page);
  const home = await page.request.get(`/api/teams/${PALACE}/home-ground?date=${DATE}`);
  const { groundId } = (await home.json()) as { groundId: string };
  const logged = await page.request.post('/api/attendances', {
    data: {
      localDate: DATE,
      homeTeamId: PALACE,
      awayTeamId: WOLVES,
      groundId,
      groundSource: 'home_ground_history',
      status: 'played',
      score: { rt: [0, 1] },
      source: 'manual',
      confirmNearDuplicate: true,
    },
  });
  expect(logged.status()).toBe(201);

  await page.goto('/settings');
  const backup = page.getByRole('region', { name: 'Backup' });
  const download = page.waitForEvent('download');
  await backup.getByRole('button', { name: 'Download export' }).click();
  const file = await download;
  expect(file.suggestedFilename()).toMatch(/^hoplog-export-\d{4}-\d{2}-\d{2}\.json$/);
  const exported = JSON.parse(await readFile(await file.path(), 'utf8')) as ExportFile;
  expect(exported.format).toBe('match-tracker-export');
  await expect(backup).toContainText('Last export today.');

  const ours = exported.attendances.filter((a) => a.localDate === DATE && a.home.catalogId === PALACE);
  expect(ours).toHaveLength(1);
  const partial = testInfo.outputPath('partial-export.json');
  await writeFile(partial, JSON.stringify({ ...exported, attendances: ours }));

  await backup.getByLabel('Import an export file').setInputFiles(partial);
  await backup.getByRole('button', { name: 'Import', exact: true }).click();
  await expect(backup).toContainText('Imported 0, skipped 1 already in your log, 0 failed.');
});
