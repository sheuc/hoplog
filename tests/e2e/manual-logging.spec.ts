// Step 5: log a match by hand, see it in the list, edit, hide and delete it.
// Desktop and mobile run at the same time as the same user, so each project
// uses its own date and never counts the whole list.

import { expect, test, type Page } from '@playwright/test';
import { signIn } from './sign-in-helper';

// Next keeps the previous page in the DOM, hidden, so label lookups must skip
// hidden fields. (Role lookups skip them already.) A <select>'s name also
// holds its chosen option, so selects are matched loosely.
const field = (page: Page, label: string, exact = true) => page.getByLabel(label, { exact }).filter({ visible: true });

const DATES: Record<string, string> = { desktop: '2024-03-02', mobile: '2024-03-09' };

async function pickTeam(page: Page, label: 'Home team' | 'Away team', query: string, name: RegExp) {
  await field(page, label).fill(query);
  await page.getByRole('list', { name: `${label} results` }).getByRole('button', { name }).click();
}

test('signed-out visitors are sent to sign in, and the API refuses them', async ({ page }) => {
  await page.goto('/matches');
  await page.waitForURL('**/signin');
  await page.goto('/log');
  await page.waitForURL('**/signin');
  const response = await page.request.get('/api/attendances');
  expect(response.status()).toBe(401);
  expect(await response.json()).toEqual({ code: 'unauthenticated' });
});

test('log a catalog match by hand, then edit, hide and delete it', async ({ page }, testInfo) => {
  const date = DATES[testInfo.project.name] ?? '2024-03-16';
  await signIn(page);
  await page.getByRole('button', { name: 'Add a match by hand' }).click();

  await field(page, 'Date').fill(date);
  await pickTeam(page, 'Home team', 'arsenal', /^Arsenal/);
  // The ground is suggested from Arsenal's home ground on that date.
  await expect(page.getByText('The home team’s ground on this date')).toBeVisible();
  await expect(page.getByText('Emirates Stadium')).toBeVisible();
  await pickTeam(page, 'Away team', 'spurs', /^Tottenham Hotspur/);
  await field(page, 'Competition', false).selectOption({ label: 'Premier League (GB-ENG)' });
  await field(page, 'Score, home').fill('2');
  await field(page, 'Score, away').fill('2');
  await page.getByRole('button', { name: 'Save match' }).click();
  await expect(page.getByRole('status')).toContainText('Saved Arsenal v Tottenham Hotspur.');

  await page.getByRole('status').getByRole('link', { name: 'View it' }).click();
  await expect(page.getByRole('heading', { name: 'Arsenal v Tottenham Hotspur' })).toBeVisible();
  await expect(page.getByText('2–2 · Emirates Stadium')).toBeVisible();

  // Edit the private notes.
  await field(page, 'Private notes (never shown publicly)').fill('North London derby');
  await page.getByRole('button', { name: 'Save changes' }).click();
  await expect(page.getByRole('status')).toHaveText('Saved.');

  await page.getByRole('button', { name: 'Hide from public profile' }).click();
  await expect(page.getByRole('status')).toHaveText('Hidden from your public profile.');
  await expect(page.getByRole('button', { name: 'Show on public profile' })).toBeVisible();

  await page.goto('/matches');
  const item = page.getByRole('listitem').filter({ hasText: 'Arsenal v Tottenham Hotspur' }).filter({ hasText: 'hidden' });
  await expect(item).toHaveCount(1);
  await item.getByRole('link').click();

  await page.getByRole('button', { name: 'Delete', exact: true }).click();
  await page.getByRole('button', { name: 'Yes, delete' }).click();
  await page.waitForURL('**/matches');
  await expect(page.getByRole('listitem').filter({ hasText: 'Arsenal v Tottenham Hotspur' }).filter({ hasText: 'hidden' })).toHaveCount(0);
});

test('add a new team and ground while logging', async ({ page }, testInfo) => {
  const suffix = `${testInfo.project.name} ${Date.now()}`;
  await signIn(page);
  await page.getByRole('button', { name: 'Add a match by hand' }).click();

  await field(page, 'Date').fill('2023-10-07');
  await field(page, 'Home team').fill(`Sunday XI ${suffix}`);
  await page.getByRole('button', { name: /^Add “Sunday XI/ }).click();
  await field(page, 'Country code').fill('gb-eng');
  await page.getByRole('button', { name: 'Add team' }).click();
  await expect(page.getByRole('button', { name: 'Change home team' })).toBeVisible();

  await pickTeam(page, 'Away team', 'arsenal', /^Arsenal/);

  await field(page, 'Ground').fill(`Marsh Pitch ${suffix}`);
  await page.getByRole('button', { name: /^Add “Marsh Pitch/ }).click();
  await field(page, 'City').fill('London');
  await field(page, 'Country code').fill('GB-ENG');
  await field(page, 'Latitude').fill('51.5586');
  await field(page, 'Longitude').fill('-0.0275');
  await page.getByRole('button', { name: 'Add ground' }).click();
  await expect(page.getByRole('button', { name: 'Change ground' })).toBeVisible();

  await field(page, 'Status', false).selectOption('postponed');
  await page.getByRole('button', { name: 'Save match' }).click();
  await expect(page.getByRole('status')).toContainText(`Saved Sunday XI ${suffix} v Arsenal.`);

  await page.goto('/matches');
  await expect(page.getByRole('listitem').filter({ hasText: `Sunday XI ${suffix}` })).toContainText('postponed');
});
