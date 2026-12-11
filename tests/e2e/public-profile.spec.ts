// CUJ 4 and 6: the public profile shows stats, grounds and matches, never
// notes or hidden matches; hiding a match is visible on the next load; a
// private profile looks like an unknown handle. Desktop only: it switches the
// shared test user between public and private.

import { expect, test, type Page } from '@playwright/test';
import { signIn } from './sign-in-helper';

test.skip(({ isMobile }) => isMobile, 'desktop only');
// Both tests switch the same profile between public and private.
test.describe.configure({ mode: 'serial' });

const PROFILE = '/u/e2e-user';

async function logMatch(page: Page, localDate: string, homeTeamId: string, awayTeamId: string, notes?: string) {
  const home = await page.request.get(`/api/teams/${homeTeamId}/home-ground?date=${localDate}`);
  const { groundId } = (await home.json()) as { groundId: string };
  const response = await page.request.post('/api/attendances', {
    data: {
      localDate,
      homeTeamId,
      awayTeamId,
      groundId,
      groundSource: 'home_ground_history',
      status: 'played',
      score: { rt: [1, 0] },
      source: 'manual',
      notes,
      confirmNearDuplicate: true,
    },
  });
  expect(response.status()).toBe(201);
  return ((await response.json()) as { attendance: { id: string } }).attendance.id;
}

async function setPublic(page: Page, value: boolean) {
  await page.goto('/settings');
  await page.getByRole('button', { name: value ? 'Make profile public' : 'Make profile private' }).click();
  await expect(page.getByRole('status')).toHaveText(value ? 'Your profile is now public.' : 'Your profile is now private.');
}

/**
 * The global setup resets the database directly, which can't clear Next's
 * page cache, so start from private through the app (which does).
 */
async function startPrivate(page: Page) {
  await page.goto('/settings');
  await expect(page.getByRole('button', { name: /^Make profile (public|private)$/ })).toBeVisible();
  if (await page.getByRole('button', { name: 'Make profile public' }).isVisible()) await setPublic(page, true);
  await setPublic(page, false);
}

test('the public profile: private is not found, hidden and notes never show', async ({ page }) => {
  await signIn(page);
  await startPrivate(page);

  // Streamed after the static shell, so the status is 200; Next marks the
  // page noindex instead.
  await page.goto(PROFILE);
  await expect(page.getByRole('heading', { name: 'Not found' })).toBeVisible();
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /noindex/);

  // Chelsea v Arsenal with a private note, and Brentford v Brighton to hide
  // later. (No other spec uses these teams.)
  await logMatch(page, '2022-11-06', 'wd-Q9616', 'wd-Q9617', 'e2e private note');
  const toHide = await logMatch(page, '2022-10-01', 'wd-Q19571', 'wd-Q19453');

  await setPublic(page, true);
  await page.goto(PROFILE);
  await expect(page.getByRole('heading', { name: 'E2E User' })).toBeVisible();
  const matches = page.getByRole('region', { name: 'Matches' });
  await expect(matches.getByText('Chelsea v Arsenal')).toBeVisible();
  await expect(matches.getByText('Brentford v Brighton & Hove Albion')).toBeVisible();
  await expect(page.getByRole('region', { name: 'Grounds' }).getByText('Stamford Bridge')).toBeVisible();
  await expect(page.locator('body')).not.toContainText('e2e private note');
  await expect(page.getByText('Football data provided by the Football-Data.org API.')).toBeVisible();

  // CUJ 6: hidden, and gone on the very next load.
  await page.goto(`/matches/${toHide}`);
  await page.getByRole('button', { name: 'Hide from public profile' }).click();
  await expect(page.getByRole('status')).toHaveText('Hidden from your public profile.');
  await page.goto(PROFILE);
  await expect(matches.getByText('Chelsea v Arsenal')).toBeVisible();
  await expect(matches.getByText('Brentford v Brighton & Hove Albion')).toHaveCount(0);

  await setPublic(page, false);
  await page.goto(PROFILE);
  await expect(page.getByRole('heading', { name: 'Not found' })).toBeVisible();
});

test('with OpenFreeMap blocked, the map falls back to the outline style', async ({ page }) => {
  await signIn(page);
  await logMatch(page, '2022-12-26', 'wd-Q1130849', 'wd-Q9616'); // Liverpool v Chelsea
  await setPublic(page, true);
  try {
    await page.route(/tiles\.openfreemap\.org/, (route) => route.abort());
    await page.goto(PROFILE);
    const map = page.getByRole('region', { name: 'Map of grounds' });
    await map.scrollIntoViewIfNeeded();
    await expect(map).toHaveAttribute('data-map-style', 'outline', { timeout: 15_000 });
  } finally {
    await setPublic(page, false);
  }
});
