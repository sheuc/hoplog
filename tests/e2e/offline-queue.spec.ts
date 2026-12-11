// Step 9 (the offline project, the only one with the service worker): /log
// opens with no connection, a match entered by hand waits in the outbox, and
// it is saved exactly once when the connection returns.

import { expect, test, type Page } from '@playwright/test';
import { signIn } from './sign-in-helper';

const field = (page: Page, label: string, exact = true) => page.getByLabel(label, { exact }).filter({ visible: true });
const DATE = '2024-04-20';

async function pickTeam(page: Page, label: 'Home team' | 'Away team', query: string, name: RegExp) {
  await field(page, label).fill(query);
  await page.getByRole('list', { name: `${label} results` }).getByRole('button', { name }).click();
}

test('log a match with no connection; it is sent once when back online', async ({ page, context }) => {
  await signIn(page);

  // Wait until the service worker controls the page and has cached /log.
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready;
  });
  await page.reload();
  await expect.poll(() => page.evaluate(() => navigator.serviceWorker.controller !== null)).toBe(true);
  await expect(page.getByRole('heading', { name: 'Log a match' })).toBeVisible();

  await context.setOffline(true);
  await page.reload();
  await expect(page.getByRole('heading', { name: 'Log a match' })).toBeVisible();
  await expect(page.getByRole('alert').filter({ hasText: 'No connection' })).toHaveText('No connection, enter by hand');

  await field(page, 'Date').fill(DATE);
  await pickTeam(page, 'Home team', 'everton', /^Everton/);
  // Offline, the ground comes from the catalog's current home ground.
  await expect(page.getByText('The home team’s ground on this date')).toBeVisible();
  await pickTeam(page, 'Away team', 'fulham', /^Fulham/);
  await field(page, 'Score, home').fill('1');
  await field(page, 'Score, away').fill('1');
  await page.getByRole('button', { name: 'Save match' }).click();
  await expect(page.getByRole('status')).toContainText('No connection: saved on this device');
  const outbox = page.getByRole('region', { name: 'Waiting to send' });
  await expect(outbox).toContainText('1 waiting to send');

  // Back online: the "online" event sends it.
  await context.setOffline(false);
  await expect(outbox).toContainText('Saved 1 waiting match.');
  await expect(outbox).not.toContainText('waiting to send');

  await page.goto('/matches');
  const saved = page.getByRole('listitem').filter({ hasText: 'Everton v Fulham' });
  await expect(saved).toHaveCount(1);

  // Nothing left to send on the next visit.
  await page.goto('/log');
  await expect(page.getByRole('heading', { name: 'Log a match' })).toBeVisible();
  await expect(page.getByRole('region', { name: 'Waiting to send' })).toHaveCount(0);
});
