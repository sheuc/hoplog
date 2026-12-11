// Every lookup failure shows its message and the manual form, with the date
// kept. The mock provider answers these dates with failures.

import { expect, test } from '@playwright/test';
import { signIn } from './sign-in-helper';

const FAILURES = [
  ['2099-01-01', 'Lookup timed out, enter the match by hand'],
  ['2099-01-02', 'Too many lookups, try again in a minute or enter by hand'],
  ['2099-01-03', 'Lookup failed, enter by hand'],
  ['2099-01-05', 'Automatic lookup isn’t available for this date, enter by hand'],
] as const;

test.beforeEach(async ({ page }) => {
  await signIn(page);
  await expect(page.getByLabel('Match date')).toBeVisible(); // the session check is done
});

for (const [date, message] of FAILURES) {
  test(`${date}: “${message}” and the manual form keeps the date`, async ({ page }) => {
    await page.getByLabel('Match date').fill(date);
    await expect(page.getByRole('alert').filter({ hasText: message })).toBeVisible({ timeout: 10_000 });
    const form = page.getByRole('form', { name: 'Match details' });
    await expect(form.getByLabel('Date', { exact: true })).toHaveValue(date);
  });
}

test('an empty day is not a failure', async ({ page }) => {
  await page.getByLabel('Match date').fill('2099-01-04');
  await expect(page.getByText('No covered matches on this date.')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Add a match by hand' })).toBeVisible();
});

test('offline: “No connection” and the manual form', async ({ page, context }) => {
  await context.setOffline(true);
  await page.getByLabel('Match date').fill('2025-03-15');
  await expect(page.getByRole('alert').filter({ hasText: 'No connection, enter by hand' })).toBeVisible();
  await expect(page.getByRole('form', { name: 'Match details' }).getByLabel('Date', { exact: true })).toHaveValue('2025-03-15');
  await context.setOffline(false);
});
