// Release criterion 1: at the ground, a match is logged in 3 taps: open the
// site, tap the match, tap "Log". The browser clock is fixed to the sample
// date in tests/fixtures/football-data (served by the mock provider).

import { expect, test, type Locator } from '@playwright/test';
import { signIn } from './sign-in-helper';

// Desktop and mobile run at once as the same user, so each logs its own match.
const MATCHES: Record<string, { provider: RegExp; saved: string; finalScore: string }> = {
  desktop: {
    provider: /Tottenham Hotspur FC v Manchester United FC/,
    saved: 'Saved Tottenham Hotspur v Manchester United.',
    finalScore: '3–1',
  },
  mobile: {
    provider: /Liverpool FC v Manchester City FC/,
    saved: 'Saved Liverpool v Manchester City.',
    finalScore: '2–2',
  },
};

test('log a looked-up match in three taps; its result arrives later', async ({ page }, testInfo) => {
  const match = MATCHES[testInfo.project.name];
  test.skip(!match, 'desktop and mobile only');
  await signIn(page);
  await page.clock.setFixedTime(new Date('2025-03-15T16:00:00'));

  let taps = 0;
  const tap = async (target: Locator) => {
    taps += 1;
    await target.click();
  };

  taps += 1; // opening the site
  await page.goto('/log');
  await expect(page.getByLabel('Match date')).toHaveValue('2025-03-15');
  await tap(page.getByRole('button', { name: match!.provider }));
  await expect(page.getByRole('region', { name: 'Confirm match' }).getByText('The home team’s ground on this date')).toBeVisible();
  await tap(page.getByRole('button', { name: 'Log', exact: true }));
  await expect(page.getByRole('status')).toContainText(match!.saved);
  expect(taps).toBe(3);

  // Logged before the end, so it's pending; a later visit fetches the result.
  // (The other project, signed in as the same user, may fetch it first, so
  // allow a reload.)
  await page.goto('/matches');
  const item = page.getByRole('listitem').filter({ hasText: match!.saved.slice(6, -1) });
  let attempt = 0;
  await expect(async () => {
    if (attempt++ > 0) await page.reload();
    await expect(item).toContainText(match!.finalScore, { timeout: 2_000 });
  }).toPass({ timeout: 15_000 });
});

test('a team the catalog doesn’t know can be linked, then logged', async ({ page }, testInfo) => {
  // Linking changes shared data, so only one project runs this.
  test.skip(testInfo.project.name !== 'desktop', 'desktop only');
  await signIn(page);
  await page.clock.setFixedTime(new Date('2025-03-15T16:00:00'));
  await page.goto('/log');

  await page.getByRole('button', { name: /Watford FC v Northfield Town FC/ }).click();
  const confirm = page.getByRole('region', { name: 'Confirm match' });
  await expect(confirm.getByRole('button', { name: 'Log', exact: true })).toBeDisabled();
  await confirm.getByLabel('Link Northfield Town FC', { exact: true }).fill('Northfield Town');
  await confirm.getByRole('button', { name: /^Add “Northfield Town”/ }).click();
  await confirm.getByLabel('Country code').fill('GB-ENG');
  await confirm.getByRole('button', { name: 'Add team' }).click();
  await expect(confirm.getByText('isn’t linked to a team yet')).toHaveCount(0);

  await confirm.getByRole('button', { name: 'Log', exact: true }).click();
  await expect(page.getByRole('status')).toContainText('Saved Watford v Northfield Town.');

  // The link is remembered: a new lookup finds the team.
  await page.reload();
  await page.getByRole('button', { name: /Watford FC v Northfield Town FC/ }).click();
  await expect(page.getByRole('region', { name: 'Confirm match' }).getByText('isn’t linked to a team yet')).toHaveCount(0);
});
