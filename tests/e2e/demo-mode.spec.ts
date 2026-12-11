// CUJ 5 and release criterion 4: a visitor tries demo mode. They log one
// sample match and one by hand; stats and the map update; everything stays
// in their browser, and no request reaches /api/*.

import { expect, test, type Page } from '@playwright/test';

const field = (page: Page, label: string, exact = true) => page.getByLabel(label, { exact }).filter({ visible: true });

function stat(page: Page, label: RegExp) {
  return page.getByRole('region', { name: 'Stats' }).locator('div').filter({ has: page.getByText(label) }).locator('dd');
}

test('log a sample match and one by hand, all in the browser', async ({ page }) => {
  const apiRequests: string[] = [];
  page.on('request', (request) => {
    if (new URL(request.url()).pathname.startsWith('/api/')) apiRequests.push(request.url());
  });

  await page.goto('/');
  await page.getByRole('link', { name: 'Try it' }).click();
  await page.waitForURL('**/demo');
  await expect(page.getByRole('note')).toContainText('the fixtures and results are made up');
  await expect(field(page, 'Match date')).toHaveValue('2025-03-15');
  await expect(stat(page, /^matches$/)).toHaveText('0');

  // A sample match: tap it, check the ground, log.
  await page.getByRole('button', { name: /Arsenal FC v Chelsea FC/ }).click();
  const confirm = page.getByRole('region', { name: 'Confirm match' });
  await expect(confirm.getByText('Emirates Stadium')).toBeVisible();
  await confirm.getByRole('button', { name: 'Log', exact: true }).click();
  await expect(page.getByRole('status')).toContainText('Saved Arsenal v Chelsea.');
  await expect(page.getByRole('status').getByRole('link')).toHaveCount(0);
  await expect(stat(page, /^match$/)).toHaveText('1');
  await expect(stat(page, /^ground$/)).toHaveText('1');

  // Logging it again is caught by the same uniqueness rule as the server's.
  await page.getByRole('button', { name: /Arsenal FC v Chelsea FC/ }).click();
  await confirm.getByRole('button', { name: 'Log', exact: true }).click();
  await expect(page.getByRole('status')).toContainText('You’ve already logged this match.');

  // Another sample date, then a match by hand.
  await page.getByRole('button', { name: '2025-03-16' }).click();
  await expect(page.getByRole('button', { name: /SSC Napoli v AS Roma/ })).toBeVisible();
  await page.getByRole('button', { name: 'Add a match by hand' }).click();
  await field(page, 'Home team').fill('everton');
  await page.getByRole('list', { name: 'Home team results' }).getByRole('button', { name: /^Everton/ }).click();
  await field(page, 'Away team').fill('fulham');
  await page.getByRole('list', { name: 'Away team results' }).getByRole('button', { name: /^Fulham/ }).click();
  await field(page, 'Score, home').fill('1');
  await field(page, 'Score, away').fill('0');
  await page.getByRole('button', { name: 'Save match' }).click();
  await expect(page.getByRole('status')).toContainText('Saved Everton v Fulham.');

  await expect(stat(page, /^matches$/)).toHaveText('2');
  await expect(stat(page, /^grounds$/)).toHaveText('2');
  const matches = page.getByRole('region', { name: 'Matches' });
  await expect(matches.getByText('Everton v Fulham')).toBeVisible();
  await expect(matches.getByText('Arsenal v Chelsea')).toBeVisible();
  await expect(page.getByRole('region', { name: 'Grounds' }).getByText('Emirates Stadium')).toBeVisible();

  // Stored in this browser: still there after a reload.
  await page.reload();
  await expect(stat(page, /^matches$/)).toHaveText('2');

  // Reset clears it.
  await page.getByRole('button', { name: 'Reset demo' }).click();
  await expect(stat(page, /^matches$/)).toHaveText('0');

  expect(apiRequests).toEqual([]);
});
